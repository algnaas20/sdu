using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Text.RegularExpressions;

// Records only explicitly selected native settings per app and HDR class; no viewing history.
// A profile changes only through an edit made in one of Samsung's own picture editors. Everywhere else
// the TV is put back on the stored profile: the firmware switches values on its own when a video starts
// or stops, and those switches must never become the profile.
public sealed class SaduAppProfiles {
 public interface Backend { Dictionary<string,int> Read(); bool Apply(Dictionary<string,int> values); bool ReleaseHomeLock()=>false; }
 readonly Backend backend; readonly string folder;
 readonly Dictionary<string,Dictionary<string,int>> profiles = new();
 // Windows in which the owner edits picture settings: Samsung's (full menu, quick settings, quick panels, and the side
 // panel the remote's Settings key opens over an app) and SDU's own on the same key.
 public const string OwnMenu="sdu.menu";
 public static readonly HashSet<string> Editors=new(){OwnMenu,"org.tizen.menu","com.samsung.tv.home.sidebar","com.samsung.tv.quicksetting","com.samsung.tv.coba.setting","com.samsung.tv.quicklaunch","com.samsung.tv.quickpanel"};
 // The firmware holds these at a fixed value while no video plays, so a first-seen app does not adopt them.
 static readonly HashSet<string> VideoOnly=new(){"motionPlus","cleanView"};
 const int MaxWrites=3, StablePolls=3;
 // After a new picture mode its own values arrive over the next reads; they belong to that choice.
 const int SettleReads=4;int settling=0;
 // What the TV holds back while no video plays is tried again at growing intervals, for the moment a video starts.
 const long FirstRetryMs=5000,LongestRetryMs=60000;long retryAt=0,retryWait=FirstRetryMs;
 public Func<long> Now=()=>Environment.TickCount64;
 // When the owner last pressed a key that can change a setting (arrows, OK), in the same milliseconds. Samsung changes
 // the mode by itself about a second after an app or a video starts: with a panel just opened and nothing pressed in
 // it, that is not his edit.
 public Func<long> LastEditKey=()=>long.MaxValue;long outside=long.MinValue;
 // An app (or its first HDR video) seen for the first time still carries the picture of what was on before: Samsung sets
 // its own about a second later. What it is given is taken once it has stood still this long.
 public long AdoptAfterMs=3000;string fresh="";long freshSince=0;Dictionary<string,int> freshValues;
 // After a change between SDR and HDR in an open menu the TV's own values follow; they are not his edit.
 long quietUntil=0;
 // However the TV answers, this many writes in half a minute are enough.
 public int WritesPerBurst=6;const long BurstMs=30000;long burstSince=0;int burst=0;
 // Samsung's Home tells the picture service that it is on screen, and the service then refuses every change of picture
 // mode. Closed at the wrong moment it never takes that back, and the choice stays grey in every app. A few tries per
 // app are enough: whoever keeps raising the flag has a reason.
 static readonly Regex HomeScreens=new(@"^(DclHome001|SaduIdle01)\.|^com\.samsung\.tv\.(csfs|homeupdateview|gamehome|ambient|home\.|coba\.)");
 const int MaxReleases=3;const long ReleaseEveryMs=5000;int releases=0;long releaseAt=0;string releaseApp="";
 void ReleaseHomeLock(string app,bool editor){
  if(!editor){if(HomeScreens.IsMatch(app)){releaseApp="";releases=0;return;}if(app!=releaseApp){releaseApp=app;releases=0;releaseAt=0;}}
  if(releases>=MaxReleases||Now()<releaseAt||!backend.ReleaseHomeLock())return;
  // The service may put another mode back with it; that is not his edit.
  releases++;releaseAt=Now()+ReleaseEveryMs;quietUntil=Now()+AdoptAfterMs;baseline=null;Invalidate();
 }
 bool inEditor=false;
 string observedApp="", current="", currentApp="";
 int currentRaw=-1, tries=0, stable=0;
 Dictionary<string,int> baseline, refused;
 static readonly HashSet<string> NativeApps=new(){"org.tizen.netflix-app","com.samsung.tv.cobalt-yt","org.tizen.browser"};
 public SaduAppProfiles(string folder,Backend backend){this.folder=folder;this.backend=backend;var data=Load(folder+"/app-profiles.json")??Load(folder+"/app-profiles.json.bak");if(data!=null)foreach(var pair in data)profiles[pair.Key]=pair.Value;}
 // A file cut short by a power cut does not parse; the copy kept before the last save is used instead.
 static Dictionary<string,Dictionary<string,int>> Load(string path){try{return JsonSerializer.Deserialize<Dictionary<string,Dictionary<string,int>>>(File.ReadAllText(path));}catch{return null;}}
 static bool Eligible(string app)=>NativeApps.Contains(app)||(Regex.IsMatch(app,@"^[A-Za-z0-9]{10}\.[A-Za-z0-9_-]+$")&&!Regex.IsMatch(app,@"^(DclHome001|SaduIdle01|vetrotvapp)\.|\.(service|svc|watcher)$",RegexOptions.IgnoreCase));
 static bool Same(Dictionary<string,int> a,Dictionary<string,int> b){if(a.Count!=b.Count)return false;foreach(var pair in a)if(!b.TryGetValue(pair.Key,out int value)||value!=pair.Value)return false;return true;}
 public static bool SameFormat(Dictionary<string,int> expected,Dictionary<string,int> actual)=>
  expected.GetValueOrDefault("hdr",-1)==actual.GetValueOrDefault("hdr",-2)&&
  expected.GetValueOrDefault("rawHdr",expected.GetValueOrDefault("hdr",-1))==actual.GetValueOrDefault("rawHdr",actual.GetValueOrDefault("hdr",-2));
 static bool FormatKey(string key)=>key=="hdr"||key=="rawHdr";
 // The profile's own keys that the TV reports; a key the TV does not report is not compared.
 static bool Matches(Dictionary<string,int> profile,Dictionary<string,int> live){foreach(var pair in profile)if(!FormatKey(pair.Key)&&live.TryGetValue(pair.Key,out int value)&&value!=pair.Value)return false;return true;}
 // Only motion settings differ: the TV refuses them until a video plays.
 static bool OnlyVideoMissing(Dictionary<string,int> profile,Dictionary<string,int> live){foreach(var pair in profile)if(!FormatKey(pair.Key)&&!VideoOnly.Contains(pair.Key)&&live.TryGetValue(pair.Key,out int value)&&value!=pair.Value)return false;return true;}
 static Dictionary<string,int> Adopt(Dictionary<string,int> live){var result=new Dictionary<string,int>(live);foreach(var name in VideoOnly)result.Remove(name);return result;}
 static bool Valid(Dictionary<string,int> v)=>v.ContainsKey("hdr")&&v.ContainsKey("picture")&&v.ContainsKey("sound")&&v.GetValueOrDefault("rawHdr",v["hdr"])>=0;
 void Reset(){current=currentApp="";currentRaw=-1;baseline=refused=null;tries=stable=settling=0;}
 void Invalidate(){if(backend is NativeBackend native)native.Invalidate();}
 // Values that moved since the last read while an editor was up (or on the first poll after it closed) are
 // his edit: they go onto the profile of the app that was open and the HDR class that is live.
 void CommitEdits(bool afterwards){
  if(currentApp=="")return;
  var live=backend.Read();if(!Valid(live))return;
  if(settling>0)settling--;
  if(baseline!=null&&!SameFormat(baseline,live))quietUntil=Now()+AdoptAfterMs;
  if(baseline==null||!SameFormat(baseline,live)||Now()<quietUntil){baseline=live;return;}
  var edits=new Dictionary<string,int>();
  foreach(var pair in live)if(!FormatKey(pair.Key)&&(!baseline.TryGetValue(pair.Key,out int old)||old!=pair.Value))edits[pair.Key]=pair.Value;
  // Back in the app only the values of his new mode still arrive; another mode by now is the TV's own doing.
  if(afterwards&&edits.ContainsKey("picture")){settling=0;return;}
  baseline=live;if(edits.Count==0)return;
  // Only while the panel is open: what still arrives after it closed belongs to the mode he chose in it.
  if(!afterwards&&LastEditKey()<=outside)return;
  string key=currentApp+"|hdr="+live["hdr"];
  var profile=profiles.TryGetValue(key,out var stored)?new Dictionary<string,int>(stored):Adopt(live);
  // Another picture mode is another set of values: mixed with those of the mode before, neither would be right.
  if(edits.ContainsKey("picture")){settling=SettleReads;foreach(var pair in Adopt(live))profile[pair.Key]=pair.Value;}
  foreach(var pair in edits)profile[pair.Key]=pair.Value;
  profile["hdr"]=live["hdr"];profile["rawHdr"]=live.GetValueOrDefault("rawHdr",live["hdr"]);
  profiles[key]=profile;Persist();refused=null;tries=stable=0;current=key;
 }
 public string Observe(string app,bool enabled){
  if(backend is NativeBackend eventPump)eventPump.DispatchEvents();
  if(!enabled){Reset();inEditor=false;return "disabled";}
  // Idle screen, display off or an unmapped window: keep everything, an editor session included.
  if(app=="")return "unavailable";
  bool editor=Editors.Contains(app);
  try{
   ReleaseHomeLock(app,editor);
   // The poll after an editor closes commits only when he is back in the same app (not Home or another app).
   if(editor||((inEditor||settling>0)&&app==currentApp)){Invalidate();CommitEdits(!editor&&!inEditor);}
   inEditor=editor;
   if(!editor)outside=Now();
   if(editor)return currentApp==""?"native-input-or-system":"editing";
   if(!Eligible(app)){Reset();return "native-input-or-system";}
   if(observedApp!=app){observedApp=app;Invalidate();}
   var live=backend.Read();if(!Valid(live))return "unavailable";
   int raw=live.GetValueOrDefault("rawHdr",live["hdr"]);
   string key=app+"|hdr="+live["hdr"];
   if(key!=current||raw!=currentRaw||app!=currentApp){current=key;currentApp=app;currentRaw=raw;refused=null;tries=stable=0;retryWait=FirstRetryMs;}
   baseline=live;
   if(!profiles.TryGetValue(key,out var profile)){
    if(AdoptAfterMs>0&&(fresh!=key||!Same(freshValues,live))){fresh=key;freshValues=live;freshSince=Now();return "settling";}
    if(Now()-freshSince<AdoptAfterMs)return "settling";
    fresh="";profiles[key]=Adopt(live);Persist();return "saved";
   }
   if(Matches(profile,live)){if(++stable>=StablePolls){refused=null;tries=0;}return "kept";}
   stable=0;
   // The same foreign values coming back after a write: a few more writes, then wait for the TV to move.
   if(refused!=null&&!Same(refused,live)){refused=null;tries=0;}
   if(tries>=MaxWrites){
    if(!OnlyVideoMissing(profile,live)||Now()<retryAt)return "held";
    retryWait=Math.Min(LongestRetryMs,retryWait*2);
   }
   if(Now()-burstSince>BurstMs){burstSince=Now();burst=0;}
   if(++burst>WritesPerBurst)return "held";
   var target=new Dictionary<string,int>(live);
   foreach(var pair in profile)if(!FormatKey(pair.Key))target[pair.Key]=pair.Value;
   backend.Apply(target);tries++;Invalidate();
   var after=backend.Read();baseline=after;
   if(!SameFormat(target,after)){current="";return "waiting-for-format";}
   if(Matches(profile,after)){refused=live;retryWait=FirstRetryMs;return "restored";}
   refused=after;tries=MaxWrites;retryAt=Now()+retryWait;return "held";
  }catch{return "unavailable";}
 }
 // Written to disk before the swap, and the previous good file is kept as .bak.
 void Persist(){
  Directory.CreateDirectory(folder);string path=folder+"/app-profiles.json";
  using(var stream=new FileStream(path+".tmp",FileMode.Create,FileAccess.Write)){var bytes=System.Text.Encoding.UTF8.GetBytes(JsonSerializer.Serialize(profiles));stream.Write(bytes,0,bytes.Length);stream.Flush(true);}
  if(Load(path)!=null)File.Copy(path,path+".bak",true);
  File.Move(path+".tmp",path,true);
 }
 public sealed class NativeBackend:Backend {
  SaduNativePicture advanced;
  SaduNativePicture Advanced=>advanced??=new SaduNativePicture();
  public void Invalidate()=>advanced?.Invalidate();
  public void DispatchEvents()=>advanced?.Pump();
  // The TV reported a change of picture or HDR since the last question.
  public bool Reported()=>advanced!=null&&advanced.Reported();
  [DllImport("libvconf.so.0")] static extern int vconf_get_int(string key,out int value);
  public bool ReleaseHomeLock()=>vconf_get_int("memory/avoc/home_shown",out int shown)==0&&shown==1&&Advanced.Do("SetNewHome",0);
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
