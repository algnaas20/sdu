using System;
using System.Collections.Generic;
using System.IO;
public static class ProfileChecks {
 sealed class Fake:SaduAppProfiles.Backend{
  public Dictionary<string,int> values=new(){{"hdr",0},{"picture",1},{"sound",5},{"backlight",36}}; public int writes=0; public bool changeFormat=false; public bool failOnce=false; public HashSet<string> locked=new(); public Dictionary<string,int> forced=new();
  public Dictionary<string,int> Read()=>new(values);
  public bool Apply(Dictionary<string,int> saved){writes++;if(failOnce){failOnce=false;return false;}var held=new Dictionary<string,int>();foreach(var name in locked)if(values.ContainsKey(name))held[name]=values[name];values=new(saved);foreach(var pair in held)values[pair.Key]=pair.Value;foreach(var pair in forced)values[pair.Key]=pair.Value;if(changeFormat){values["hdr"]=1;values["rawHdr"]=8;changeFormat=false;return false;}return true;}
 }
 static void Check(bool result){if(!result)throw new Exception("Profile regression");}
 public static void Main(string[] args){
  if(args.Length>0&&args[0]=="native-signal-test"){
   var backend=new SaduAppProfiles.NativeBackend();var before=backend.Read();
   void SetGamma(int v){using var process=new System.Diagnostics.Process{StartInfo=new System.Diagnostics.ProcessStartInfo("/usr/bin/gdbus"){UseShellExecute=false,RedirectStandardOutput=true,RedirectStandardError=true}};foreach(string a in new[]{"call","--system","--dest","org.tizen.tv.avoc","--object-path","/org/tizen/tv/avoc","--method","org.tizen.tv.avoc.AvOutputControl.SetGamma",v.ToString(),"1"})process.StartInfo.ArgumentList.Add(a);process.Start();process.StandardOutput.ReadToEnd();process.StandardError.ReadToEnd();process.WaitForExit();if(process.ExitCode!=0)throw new Exception("Native signal write failed");}
   try{SetGamma(before["gamma"]+1);System.Threading.Thread.Sleep(200);backend.Invalidate();Check(backend.Read()["gamma"]==before["gamma"]+1);Console.WriteLine("PASS native editor invalidation refreshes cached advanced values");}
   finally{SetGamma(before["gamma"]);System.Threading.Thread.Sleep(200);backend.Invalidate();Check(backend.Read()["gamma"]==before["gamma"]);}
   return;
  }
  if(args.Length>1&&args[0]=="native-apply-base64"){var v=System.Text.Json.JsonSerializer.Deserialize<Dictionary<string,int>>(System.Text.Encoding.UTF8.GetString(Convert.FromBase64String(args[1])));Console.WriteLine("apply="+new SaduAppProfiles.NativeBackend().Apply(v));return;}
  if(args.Length>1&&args[0]=="native-backlight"){var b=new SaduAppProfiles.NativeBackend();var v=b.Read();v["backlight"]=int.Parse(args[1]);Console.WriteLine("apply="+b.Apply(v));Console.WriteLine(System.Text.Json.JsonSerializer.Serialize(b.Read()));return;}
  if(args.Length>0&&args[0]=="native-read"){Console.WriteLine(System.Text.Json.JsonSerializer.Serialize(new SaduAppProfiles.NativeBackend().Read()));return;}
  if(args.Length>0&&args[0]=="native-roundtrip"){var b=new SaduAppProfiles.NativeBackend();var v=b.Read();Console.WriteLine("apply="+b.Apply(v));Console.WriteLine(System.Text.Json.JsonSerializer.Serialize(b.Read()));return;}
  var folder=Path.Combine(Path.GetTempPath(),"sadu-profile-test-"+Guid.NewGuid());var fake=new Fake();var profiles=new SaduAppProfiles(folder,fake);
  void Format(int raw,int gamma){fake.values["rawHdr"]=raw;fake.values["hdr"]=raw==0?0:1;fake.values["gamma"]=gamma;}
  const string App="vYmY3ACVaa.emby";
  try{
   Format(0,1);Check(profiles.Observe(App,true)=="saved");
   Format(1,2);Check(profiles.Observe(App,true)=="saved");
   Format(7,9);Check(profiles.Observe(App,true)=="restored"&&fake.values["gamma"]==2);
   fake.values["gamma"]=3;profiles.Observe("org.tizen.menu",true);
   Format(1,9);Check(profiles.Observe(App,true)=="restored"&&fake.values["gamma"]==3);
   Format(0,9);Check(profiles.Observe(App,true)=="restored"&&fake.values["gamma"]==1);
   Format(7,9);Check(profiles.Observe(App,true)=="restored"&&fake.values["gamma"]==3);
   fake.values["gamma"]=4;profiles.Observe("3TVGToDHoQ.ZeroPlayer",true);Check(profiles.Observe(App,true)=="restored"&&fake.values["gamma"]==3);
   var restored=new SaduAppProfiles(folder,fake);fake.values["gamma"]=9;Check(restored.Observe(App,true)=="restored"&&fake.values["gamma"]==3);
   fake.values["gamma"]=4;restored.Observe("3TVGToDHoQ.ZeroPlayer",true);fake.changeFormat=true;
   Check(restored.Observe(App,true)=="waiting-for-format");Check(restored.Observe(App,true)=="restored");
   int writes=fake.writes;restored.Observe("org.tizen.tv-viewer",true);restored.Observe("DclHome001.Home",true);restored.Observe(App,false);Check(writes==fake.writes);
   fake.values["gamma"]=8;restored.Observe("3TVGToDHoQ.ZeroPlayer",true);fake.failOnce=true;
   Check(restored.Observe(App,true)=="restore-failed");Check(restored.Observe(App,true)=="restore-failed");
   restored.Observe("DclHome001.Home",true);Check(restored.Observe(App,true)=="restored"&&fake.values["gamma"]==3);
   var fresh=new SaduAppProfiles(folder+"-held",fake);const string Yt="com.samsung.tv.cobalt-yt";
   fake.values["motionPlus"]=2;fake.values["cleanView"]=4;Check(fresh.Observe(Yt,true)=="saved");
   fresh.Observe("DclHome001.Home",true);fake.values["motionPlus"]=0;fake.values["cleanView"]=0;fake.values["gamma"]=6;fake.locked.Add("motionPlus");fake.locked.Add("cleanView");
   Check(fresh.Observe(Yt,true)=="restored");Check(fresh.Observe(Yt,true)=="saved");Check(fake.values["motionPlus"]==0);
   var reread=new SaduAppProfiles(folder+"-held",fake);fresh.Observe("DclHome001.Home",true);Check(reread.Observe(Yt,true)=="restored");
   fake.locked.Clear();fake.values["motionPlus"]=1;Check(reread.Observe(Yt,true)=="saved"&&fake.values["motionPlus"]==2&&fake.values["cleanView"]==4);
   reread.Observe("DclHome001.Home",true);fake.values["gamma"]=7;Check(reread.Observe(Yt,true)=="restored");int chosen=fake.values["picture"];
   fake.values["picture"]=chosen+5;Check(reread.Observe(Yt,true)=="saved"&&fake.values["picture"]==chosen);
   int Stored(string name){var all=System.Text.Json.JsonSerializer.Deserialize<Dictionary<string,Dictionary<string,int>>>(File.ReadAllText(folder+"-held/app-profiles.json"));foreach(var pair in all)if(pair.Key.StartsWith(Yt+"|"))return pair.Value[name];return -1;}
   fake.locked.Add("motionPlus");fake.locked.Add("cleanView");reread.Observe("DclHome001.Home",true);fake.values["motionPlus"]=0;fake.values["cleanView"]=0;fake.values["gamma"]=5;
   Check(reread.Observe(Yt,true)=="restored");reread.Observe("com.samsung.tv.quicksetting",true);reread.Observe("DclHome001.Home",true);
   Check(Stored("motionPlus")==2&&Stored("cleanView")==4);
   Console.WriteLine("PASS opening Samsung settings while a value is held keeps the chosen value");
   fake.locked.Clear();Check(reread.Observe(Yt,true)=="restored"&&fake.values["motionPlus"]==2);
   fake.locked.Add("motionPlus");fake.values["motionPlus"]=0;int before=fake.writes;Check(reread.Observe(Yt,true)=="saved");Check(reread.Observe(Yt,true)=="saved"&&reread.Observe(Yt,true)=="saved");
   Check(fake.writes==before+1&&Stored("motionPlus")==2);
   Console.WriteLine("PASS a held value forced again after the video stops is kept, with one write and no loop");
   fake.locked.Clear();reread.Observe("DclHome001.Home",true);fake.values["gamma"]=4;Check(reread.Observe(Yt,true)=="restored");int mode=fake.values["picture"];
   fake.forced["picture"]=mode+7;fake.values["picture"]=mode+7;Check(reread.Observe(Yt,true)=="settling");reread.Observe(Yt,true);reread.Observe(Yt,true);before=fake.writes;Check(reread.Observe(Yt,true)=="settling"&&fake.writes==before);
   System.Threading.Thread.Sleep(8300);Check(reread.Observe(Yt,true)=="restore-failed"&&Stored("picture")==mode);fake.forced.Clear();
   Console.WriteLine("PASS when Samsung keeps its own picture mode past the window the chosen profile is not overwritten");
   Directory.Delete(folder+"-held",true);
   Console.WriteLine("PASS a picture mode switched by Samsung right after the app opens is put back and not saved");
   Console.WriteLine("PASS motion and clean view held by the firmware without video keep the chosen value and apply when video starts");
   Console.WriteLine("PASS restore failure pauses only that app and HDR class, then retries after leaving it");
   Console.WriteLine("PASS one shared HDR slot across raw formats, separate SDR slot, app independence, native editing, persistence, transition retry and system/HDMI protection");
  }finally{Directory.Delete(folder,true);}
 }
}
