using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Text.RegularExpressions;

// Records only explicitly selected native settings per app and HDR class; no viewing history.
public sealed class SaduAppProfiles {
 public interface Backend { Dictionary<string,int> Read(); bool Apply(Dictionary<string,int> values); }
 readonly Backend backend; readonly string folder;
 readonly Dictionary<string,Dictionary<string,int>> profiles = new();
 bool wasNativeEditor=false;
 string observedApp="";
 int observedRawHdr=-1;
 string current=""; string failedKey="";
 // The firmware holds these at a fixed value while no video plays (Home, app menus) and ignores writes.
 static readonly HashSet<string> VideoOnly=new(){"motionPlus","cleanView"};
 readonly Dictionary<string,int> pending=new(), pendingSeen=new();
 // Samsung switches the picture mode on its own about a second after an app opens; the restored profile is held for a short window.
 const double SettleSeconds=8; const int SettleTries=3;
 readonly System.Diagnostics.Stopwatch settleClock=new();
 Dictionary<string,int> settleTarget; int settleCount;
 static readonly HashSet<string> NativeApps=new(){"org.tizen.netflix-app","com.samsung.tv.cobalt-yt","org.tizen.browser"};
 public SaduAppProfiles(string folder,Backend backend){this.folder=folder;this.backend=backend;try{var data=JsonSerializer.Deserialize<Dictionary<string,Dictionary<string,int>>>(File.ReadAllText(folder+"/app-profiles.json"));if(data!=null)foreach(var pair in data)profiles[pair.Key]=pair.Value;}catch{}}
 static bool Eligible(string app)=>NativeApps.Contains(app)||(Regex.IsMatch(app,@"^[A-Za-z0-9]{10}\.[A-Za-z0-9_-]+$")&&!Regex.IsMatch(app,@"^(DclHome001|SaduIdle01|vetrotvapp)\.|\.(service|svc|watcher)$",RegexOptions.IgnoreCase));
 static bool Same(Dictionary<string,int> a,Dictionary<string,int> b){if(a.Count!=b.Count)return false;foreach(var pair in a)if(!b.TryGetValue(pair.Key,out int value)||value!=pair.Value)return false;return true;}
 public static bool SameFormat(Dictionary<string,int> expected,Dictionary<string,int> actual)=>
  expected.GetValueOrDefault("hdr",-1)==actual.GetValueOrDefault("hdr",-2)&&
  expected.GetValueOrDefault("rawHdr",expected.GetValueOrDefault("hdr",-1))==actual.GetValueOrDefault("rawHdr",actual.GetValueOrDefault("hdr",-2));
 public string Observe(string app,bool enabled){
  if(backend is NativeBackend eventPump)eventPump.DispatchEvents();
  if(!enabled){current=observedApp="";failedKey="";return "disabled";}
  bool nativeEditor=app=="org.tizen.menu"||app=="com.samsung.tv.quicksetting"||app=="com.samsung.tv.coba.setting";
  if(nativeEditor||wasNativeEditor){
   if(backend is NativeBackend editorBackend)editorBackend.Invalidate();
   if(wasNativeEditor&&!nativeEditor&&app=="DclHome001.Home"&&current.Contains("|hdr=")){
    try{var final=backend.Read();if(current.EndsWith("|hdr="+final.GetValueOrDefault("hdr"))){profiles[current]=UserChoice(final);Persist();pending.Clear();pendingSeen.Clear();if(failedKey==current)failedKey="";}}catch{}
   }
  }
  wasNativeEditor=nativeEditor;
  if(nativeEditor&&current.Contains("|hdr="))app=current.Substring(0,current.IndexOf("|hdr="));
  if(!Eligible(app)){current=observedApp=failedKey="";return "native-input-or-system";}
  try{
   if(observedApp!=app){observedApp=app;if(backend is NativeBackend native)native.Invalidate();}
   var values=backend.Read(); if(!values.ContainsKey("hdr")||!values.ContainsKey("picture")||!values.ContainsKey("sound"))return "unavailable";
   int raw=values.GetValueOrDefault("rawHdr",values["hdr"]);if(raw<0)return "unavailable";
   if(observedRawHdr!=raw){observedRawHdr=raw;current="";}
   string key=app+"|hdr="+values["hdr"];
   // A failed restore pauses only this app and HDR class; the next app or HDR change tries again.
   if(failedKey!=""&&failedKey!=key)failedKey="";
   if(failedKey==key){current=key;return "restore-failed";}
   if(current!=key){
    current=key;pending.Clear();pendingSeen.Clear();settleTarget=null;
    if(profiles.TryGetValue(key,out var stored)){
     var saved=new Dictionary<string,int>(stored);saved["hdr"]=values["hdr"];saved["rawHdr"]=raw;
     bool different=false;foreach(var pair in saved)if(!values.TryGetValue(pair.Key,out int actual)||actual!=pair.Value)different=true;
     if(different){
      backend.Apply(saved);var check=backend.Read();
      if(!SameFormat(saved,check)){current="";return "waiting-for-format";}
      bool restored=true;
      foreach(var pair in saved)if(!check.TryGetValue(pair.Key,out int actual)||actual!=pair.Value){
       if(VideoOnly.Contains(pair.Key)&&check.ContainsKey(pair.Key)){pending[pair.Key]=pair.Value;pendingSeen[pair.Key]=actual;}else restored=false;
      }
      if(!restored){pending.Clear();pendingSeen.Clear();backend.Apply(values);failedKey=key;return "restore-failed";}
      values=Desired(check);
     }
     if(!Same(saved,values)){profiles[key]=new Dictionary<string,int>(values);Persist();}
     settleTarget=new Dictionary<string,int>(values);settleCount=0;settleClock.Restart();
     return "restored";
    }
   }
   // A setting edited in Samsung's own menu wins over a held value; one the firmware still forces does not.
   if(nativeEditor){values=UserChoice(values);settleTarget=null;}
   else{
    if(pending.Count>0)values=RetryPending(values);
    // Outside Samsung's menu a change of a held setting is the firmware (video stopped), never the user.
    bool held=false;
    if(profiles.TryGetValue(key,out var chosen))foreach(var name in VideoOnly)
     if(!pending.ContainsKey(name)&&values.TryGetValue(name,out int now)&&chosen.TryGetValue(name,out int want)&&now!=want){pending[name]=want;pendingSeen[name]=now;held=true;}
    if(held)values=RetryPending(values,true);
   }
   if(settleTarget!=null){
    if(settleClock.Elapsed.TotalSeconds>=SettleSeconds){bool lost=!Same(settleTarget,values);settleTarget=null;if(lost){failedKey=key;return "restore-failed";}}
    else if(!Same(settleTarget,values)){
     if(settleCount>=SettleTries)return "settling";
     settleCount++;backend.Apply(settleTarget);values=Desired(backend.Read());
     if(!Same(settleTarget,values))return "settling";
    }
   }
   if(!profiles.TryGetValue(key,out var previous)||!Same(previous,values)){
    profiles[key]=new Dictionary<string,int>(values);
    Persist();
   }
   return "saved";
  }catch{return "unavailable";}
 }
 // Keeps the chosen value of a held setting in the profile instead of the value the firmware forces.
 Dictionary<string,int> Desired(Dictionary<string,int> values){var result=new Dictionary<string,int>(values);foreach(var pair in pending)result[pair.Key]=pair.Value;return result;}
 // A held value the firmware still shows stays the chosen one; a value that moved is taken as the new choice.
 Dictionary<string,int> UserChoice(Dictionary<string,int> values){
  foreach(var name in new List<string>(pending.Keys))if(values.GetValueOrDefault(name,-1)!=pendingSeen[name]){pending.Remove(name);pendingSeen.Remove(name);}
  return Desired(values);
 }
 // Writes a held setting again only when the firmware changes it (video started), not on every poll.
 Dictionary<string,int> RetryPending(Dictionary<string,int> values,bool force=false){
  bool changed=force;foreach(var pair in pending)if(values.GetValueOrDefault(pair.Key,-1)!=pendingSeen[pair.Key])changed=true;
  if(changed){
   var want=Desired(values);backend.Apply(want);values=backend.Read();
   foreach(var name in new List<string>(pending.Keys)){if(values.GetValueOrDefault(name,-1)==pending[name]){pending.Remove(name);pendingSeen.Remove(name);}else pendingSeen[name]=values.GetValueOrDefault(name,-1);}
  }
  return Desired(values);
 }
 void Persist(){Directory.CreateDirectory(folder);File.WriteAllText(folder+"/app-profiles.json.tmp",JsonSerializer.Serialize(profiles));File.Move(folder+"/app-profiles.json.tmp",folder+"/app-profiles.json",true);}
 public sealed class NativeBackend:Backend {
  SaduNativePicture advanced;
  SaduNativePicture Advanced=>advanced??=new SaduNativePicture();
  public void Invalidate()=>advanced?.Invalidate();
  public void DispatchEvents()=>advanced?.Pump();
  const string Lib="libavoc.so";
  [DllImport(Lib)] static extern int avoc_get_picture_mode(int id,out int value,int defaults);
  [DllImport(Lib)] static extern int avoc_set_picture_mode(int id,int value,int defaults);
  [DllImport(Lib)] static extern int avoc_get_sound_mode(out int value,int defaults);
  [DllImport(Lib)] static extern int avoc_set_sound_mode(int value,int defaults);
  [DllImport(Lib)] static extern int avoc_get_hdr_type(out int value);
  [DllImport(Lib)] static extern int avoc_get_backlight(int id,out int value,int defaults);
  [DllImport(Lib)] static extern int avoc_set_backlight(int id,int value,int defaults);
  [DllImport(Lib)] static extern int avoc_get_contrast(int id,out int value,int defaults);
  [DllImport(Lib)] static extern int avoc_set_contrast(int id,int value,int defaults);
  [DllImport(Lib)] static extern int avoc_get_sharpness(int id,out int value,int defaults);
  [DllImport(Lib)] static extern int avoc_set_sharpness(int id,int value,int defaults);
  [DllImport(Lib)] static extern int avoc_get_color_strength(int id,out int value,int defaults);
  [DllImport(Lib)] static extern int avoc_set_color_strength(int id,int value,int defaults);
  [DllImport(Lib)] static extern int avoc_get_color_tone_mode(int id,out int value,int defaults);
  [DllImport(Lib)] static extern int avoc_set_color_tone_mode(int id,int value,int defaults);
  [DllImport(Lib)] static extern int avoc_get_dynamic_contrast(int id,out int value,int defaults);
  [DllImport(Lib)] static extern int avoc_set_dynamic_contrast(int id,int value,int defaults);
  [DllImport(Lib)] static extern int avoc_get_auto_motion_plus(int id,out int value,int defaults);
  [DllImport(Lib)] static extern int avoc_set_auto_motion_plus(int id,int value,int defaults);
  [DllImport(Lib)] static extern int avoc_get_blur_reduction(int id,out int value,int defaults);
  [DllImport(Lib)] static extern int avoc_set_blur_reduction(int id,int value,int defaults);
  [DllImport(Lib)] static extern int avoc_get_smc_judder_reduction(int id,out int value,int defaults);
  [DllImport(Lib)] static extern int avoc_set_smc_judder_reduction(int id,int value,int defaults);
  public Dictionary<string,int> Read(){
   var result=new Dictionary<string,int>();int value;
   if(avoc_get_hdr_type(out value)==0&&value>=0){result["rawHdr"]=value;result["hdr"]=value==0?0:1;}
   if(avoc_get_picture_mode(0,out value,0)==0)result["picture"]=value;
   if(avoc_get_sound_mode(out value,0)==0)result["sound"]=value;
   if(avoc_get_backlight(0,out value,0)==0)result["backlight"]=value;
   if(avoc_get_contrast(0,out value,0)==0)result["contrast"]=value;
   if(avoc_get_sharpness(0,out value,0)==0)result["sharpness"]=value;
   if(avoc_get_color_strength(0,out value,0)==0)result["color"]=value;
   if(avoc_get_color_tone_mode(0,out value,0)==0)result["colorTone"]=value;
   if(avoc_get_dynamic_contrast(0,out value,0)==0)result["dynamicContrast"]=value;
   if(avoc_get_auto_motion_plus(0,out value,0)==0)result["motionPlus"]=value;
   if(avoc_get_blur_reduction(0,out value,0)==0)result["blur"]=value;
   if(avoc_get_smc_judder_reduction(0,out value,0)==0)result["judder"]=value;
   Advanced.Merge(result);
   return result;
  }
  public bool Apply(Dictionary<string,int> values){
   var before=Read();if(!SameFormat(values,before))return false;
   if(!values.TryGetValue("picture",out int picture)||!values.TryGetValue("sound",out int sound)||picture<0||sound<0||sound>32)return false;
   foreach(var key in new[]{"backlight","contrast","sharpness","color"})if(values.TryGetValue(key,out int v)&&(v<0||v>(key=="sharpness"?20:50)))return false;
   bool ok=true;
   if(before.GetValueOrDefault("picture")!=picture)ok=avoc_set_picture_mode(0,picture,1)==0;
   if(ok&&before.GetValueOrDefault("sound")!=sound)ok=avoc_set_sound_mode(sound,1)==0;
   if(!ok)return false;
   Invalidate();before=Read();if(!SameFormat(values,before))return false;
   // Persist only changed values; firmware resets some values when the mode changes.
   if(values.TryGetValue("backlight",out int b) && before.GetValueOrDefault("backlight")!=b)ok&=avoc_set_backlight(0,b,1)==0;
   if(values.TryGetValue("contrast",out int c) && before.GetValueOrDefault("contrast")!=c)ok&=avoc_set_contrast(0,c,1)==0;
   if(values.TryGetValue("sharpness",out int s) && before.GetValueOrDefault("sharpness")!=s)ok&=avoc_set_sharpness(0,s,1)==0;
   if(values.TryGetValue("color",out int color) && before.GetValueOrDefault("color")!=color)ok&=avoc_set_color_strength(0,color,1)==0;
   if(values.TryGetValue("colorTone",out int vcolorTone) && before.GetValueOrDefault("colorTone")!=vcolorTone)ok&=avoc_set_color_tone_mode(0,vcolorTone,1)==0;
   if(values.TryGetValue("dynamicContrast",out int vdynamicContrast) && before.GetValueOrDefault("dynamicContrast")!=vdynamicContrast)ok&=avoc_set_dynamic_contrast(0,vdynamicContrast,1)==0;
   if(values.TryGetValue("motionPlus",out int vmotionPlus) && before.GetValueOrDefault("motionPlus")!=vmotionPlus)ok&=avoc_set_auto_motion_plus(0,vmotionPlus,1)==0;
   if(values.TryGetValue("blur",out int vblur) && before.GetValueOrDefault("blur")!=vblur)ok&=avoc_set_blur_reduction(0,vblur,1)==0;
   if(values.TryGetValue("judder",out int vjudder) && before.GetValueOrDefault("judder")!=vjudder)ok&=avoc_set_smc_judder_reduction(0,vjudder,1)==0;
   Invalidate();var actualAdvanced=Read();if(!SameFormat(values,actualAdvanced))return false;ok&=Advanced.Apply(values,actualAdvanced);
   return ok;
  }
 }
}
