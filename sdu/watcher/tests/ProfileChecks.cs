using System;
using System.Collections.Generic;
using System.IO;
public static class ProfileChecks {
 sealed class Fake:SaduAppProfiles.Backend{
  public Dictionary<string,int> values=new(){{"hdr",0},{"picture",1},{"sound",5},{"backlight",36}}; public int writes=0; public bool changeFormat=false; public bool failOnce=false; public HashSet<string> locked=new(); public Dictionary<string,int> forced=new();
  public Dictionary<string,int> Read()=>new(values);
  public bool homeLock=false;public int released=0,releasedMode=0;
  public bool ReleaseHomeLock(){if(!homeLock)return false;homeLock=false;released++;if(releasedMode>0)values["picture"]=releasedMode;return true;}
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
  if(args.Length>0&&args[0]=="native-time"){var b=new SaduAppProfiles.NativeBackend();b.Read();for(int i=0;i<5;i++){var c=System.Diagnostics.Stopwatch.StartNew();b.Read();long warm=c.ElapsedMilliseconds;b.Invalidate();c.Restart();b.Read();Console.WriteLine("cached_ms="+warm+" invalidated_ms="+c.ElapsedMilliseconds);}return;}
  if(args.Length>0&&args[0]=="native-read"){Console.WriteLine(System.Text.Json.JsonSerializer.Serialize(new SaduAppProfiles.NativeBackend().Read()));return;}
  if(args.Length>0&&args[0]=="native-roundtrip"){var b=new SaduAppProfiles.NativeBackend();var v=b.Read();Console.WriteLine("apply="+b.Apply(v));Console.WriteLine(System.Text.Json.JsonSerializer.Serialize(b.Read()));return;}
  IdleHostChecks.Run();
  MenuHostChecks.Run();
  LeftAppsChecks.Run();
  AwayChecks.Run();
  CameraChecks.Run();
  PrayerChecks.Run();
  GoalChecks.Run();
  var folder=Path.Combine(Path.GetTempPath(),"sadu-profile-test-"+Guid.NewGuid());var fake=new Fake();var profiles=new SaduAppProfiles(folder,fake){AdoptAfterMs=0,WritesPerBurst=1000};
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
   var restored=new SaduAppProfiles(folder,fake){AdoptAfterMs=0,WritesPerBurst=1000};fake.values["gamma"]=9;Check(restored.Observe(App,true)=="restored"&&fake.values["gamma"]==3);
   fake.values["gamma"]=4;restored.Observe("3TVGToDHoQ.ZeroPlayer",true);fake.changeFormat=true;
   Check(restored.Observe(App,true)=="waiting-for-format");Check(restored.Observe(App,true)=="kept");
   int writes=fake.writes;restored.Observe("org.tizen.tv-viewer",true);restored.Observe("DclHome001.Home",true);restored.Observe(App,false);Check(writes==fake.writes);
   fake.values["gamma"]=8;restored.Observe("3TVGToDHoQ.ZeroPlayer",true);fake.failOnce=true;
   Check(restored.Observe(App,true)=="held");int heldWrites=fake.writes;Check(restored.Observe(App,true)=="held"&&fake.writes==heldWrites);
   restored.Observe("DclHome001.Home",true);Check(restored.Observe(App,true)=="restored"&&fake.values["gamma"]==3);
   Console.WriteLine("PASS one shared HDR slot across raw formats, separate SDR slot, app independence, native editing, persistence, format retry, failed write held and system/HDMI protection");
   const string Yt="com.samsung.tv.cobalt-yt";string Held=folder+"-held";
   Dictionary<string,int> Profile(string key){var all=System.Text.Json.JsonSerializer.Deserialize<Dictionary<string,Dictionary<string,int>>>(File.ReadAllText(Held+"/app-profiles.json"));return all.TryGetValue(key,out var p)?p:null;}
   int Stored(string key,string name)=>Profile(key)?.GetValueOrDefault(name,-1)??-1;
   const string Sdr=Yt+"|hdr=0",Hdr=Yt+"|hdr=1";
   fake.values=new(){{"hdr",0},{"rawHdr",0},{"picture",1},{"sound",5},{"backlight",36},{"motionPlus",2},{"cleanView",4}};fake.locked.Clear();fake.forced.Clear();
   var p=new SaduAppProfiles(Held,fake){AdoptAfterMs=0,WritesPerBurst=1000};
   // (a) an edit in Samsung's quick panel, made after its last poll, is kept with no write.
   Check(p.Observe(Yt,true)=="saved"&&Stored(Sdr,"motionPlus")==-1&&Stored(Sdr,"cleanView")==-1);
   Check(p.Observe("com.samsung.tv.quicklaunch",true)=="editing");fake.values["picture"]=9;int w=fake.writes;
   Check(p.Observe(Yt,true)=="kept"&&fake.writes==w&&Stored(Sdr,"picture")==9);
   Console.WriteLine("PASS a picture mode chosen in the quick panel stays after returning to the app");
   // (b) the firmware changing the mode outside an editor is undone once and never saved.
   fake.values["picture"]=2;Check(p.Observe(Yt,true)=="restored"&&fake.writes==w+1&&fake.values["picture"]==9&&Stored(Sdr,"picture")==9);
   Console.WriteLine("PASS a mode the TV switches by itself when a video starts or stops is put back and not saved");
   // (c) the same foreign value forced back: at most three writes, then held without writes.
   for(int i=0;i<2;i++){fake.values["picture"]=2;Check(p.Observe(Yt,true)=="restored");}
   fake.values["picture"]=2;w=fake.writes;Check(p.Observe(Yt,true)=="held"&&p.Observe(Yt,true)=="held"&&fake.writes==w&&Stored(Sdr,"picture")==9);
   Console.WriteLine("PASS a value the TV keeps forcing is written at most three times, then left without a loop");
   // (d) an edit in the full menu while SDR plays goes to the SDR slot only.
   p.Observe("DclHome001.Home",true);fake.values["picture"]=9;Check(p.Observe(Yt,true)=="kept");
   p.Observe("org.tizen.menu",true);fake.values["backlight"]=40;Check(p.Observe("org.tizen.menu",true)=="editing");
   Check(p.Observe(Yt,true)=="kept"&&Stored(Sdr,"backlight")==40&&Profile(Hdr)==null);
   // (e) an HDR video gets its own slot, edited only while it plays; SDR comes back on its own profile.
   fake.values["hdr"]=1;fake.values["rawHdr"]=1;Check(p.Observe(Yt,true)=="saved");
   p.Observe("com.samsung.tv.quicksetting",true);fake.values["backlight"]=45;fake.values["picture"]=3;
   Check(p.Observe(Yt,true)=="kept"&&Stored(Hdr,"backlight")==45&&Stored(Hdr,"picture")==3&&Stored(Sdr,"backlight")==40);
   fake.values["hdr"]=0;fake.values["rawHdr"]=0;Check(p.Observe(Yt,true)=="restored"&&fake.values["backlight"]==40&&fake.values["picture"]==9);
   fake.values["hdr"]=1;fake.values["rawHdr"]=1;Check(p.Observe(Yt,true)=="restored"&&fake.values["backlight"]==45&&fake.values["picture"]==3);
   fake.values["hdr"]=0;fake.values["rawHdr"]=0;p.Observe(Yt,true);
   Console.WriteLine("PASS each app keeps one SDR profile for its menus and normal video, and a separate HDR profile");
   // (f) motion settings set in an editor are held while the firmware forces them without video, then applied.
   p.Observe("org.tizen.menu",true);fake.values["motionPlus"]=3;p.Observe("org.tizen.menu",true);Check(p.Observe(Yt,true)=="kept"&&Stored(Sdr,"motionPlus")==3);
   fake.locked.Add("motionPlus");fake.values["motionPlus"]=0;w=fake.writes;
   Check(p.Observe(Yt,true)=="held"&&p.Observe(Yt,true)=="held"&&fake.writes==w+1&&Stored(Sdr,"motionPlus")==3);
   fake.locked.Clear();fake.values["motionPlus"]=1;Check(p.Observe(Yt,true)=="restored"&&fake.values["motionPlus"]==3);
   Console.WriteLine("PASS motion settings forced without video are held with one write and applied when video starts");
   // (g) the idle screen between the app and the editor does not lose the edit; an editor opened from Home saves nothing.
   Check(p.Observe(Yt,true)=="kept"&&p.Observe("",true)=="unavailable");
   p.Observe("org.tizen.menu",true);fake.values["backlight"]=33;p.Observe("org.tizen.menu",true);Check(p.Observe(Yt,true)=="kept"&&Stored(Sdr,"backlight")==33);
   p.Observe("DclHome001.Home",true);Check(p.Observe("org.tizen.menu",true)=="native-input-or-system");fake.values["backlight"]=20;p.Observe("org.tizen.menu",true);p.Observe("DclHome001.Home",true);
   Check(Stored(Sdr,"backlight")==33);
   var reread=new SaduAppProfiles(Held,fake){AdoptAfterMs=0,WritesPerBurst=1000};Check(reread.Observe(Yt,true)=="restored"&&fake.values["backlight"]==33);
   Console.WriteLine("PASS an edit survives the idle screen, Home menus save nothing, profiles persist");
   // (h) a new picture mode in the side panel: its own values come a moment later and belong to the choice.
   Check(p.Observe(Yt,true)=="kept"&&p.Observe("com.samsung.tv.home.sidebar",true)=="editing");
   fake.values["picture"]=7;Check(p.Observe("com.samsung.tv.home.sidebar",true)=="editing");
   Check(p.Observe(Yt,true)=="kept");fake.values["backlight"]=21;w=fake.writes;
   Check(p.Observe(Yt,true)=="kept"&&fake.writes==w&&Stored(Sdr,"picture")==7&&Stored(Sdr,"backlight")==21);
   for(int i=0;i<6;i++)p.Observe(Yt,true);
   fake.values["backlight"]=48;Check(p.Observe(Yt,true)=="restored"&&fake.values["backlight"]==21&&Stored(Sdr,"backlight")==21);
   Console.WriteLine("PASS a new picture mode is saved whole, and what the TV changes by itself later is not");
   // (i) motion settings the TV refuses without video are tried again by the clock, although nothing else moves.
   long clockMs=1000000;p.Now=()=>clockMs;p.Observe("DclHome001.Home",true);
   fake.locked.Add("motionPlus");fake.values["motionPlus"]=0;Check(p.Observe(Yt,true)=="held"&&p.Observe(Yt,true)=="held");
   w=fake.writes;clockMs+=4000;Check(p.Observe(Yt,true)=="held"&&fake.writes==w);
   clockMs+=2000;Check(p.Observe(Yt,true)=="held"&&fake.writes==w+1);
   fake.locked.Clear();clockMs+=6000;Check(p.Observe(Yt,true)=="held"&&fake.writes==w+1);
   clockMs+=6000;Check(p.Observe(Yt,true)=="restored"&&fake.values["motionPlus"]==3);
   Console.WriteLine("PASS motion settings are tried again at growing intervals until a video lets them in");
   // (j) an app never seen before opens with the picture of the last one; Samsung gives it its own a second later.
   string New=folder+"-new";fake.values=new(){{"hdr",0},{"rawHdr",0},{"picture",2},{"sound",5},{"backlight",20}};fake.locked.Clear();fake.forced.Clear();
   var q=new SaduAppProfiles(New,fake){Now=()=>clockMs};w=fake.writes;
   Check(q.Observe(Yt,true)=="settling");clockMs+=1000;fake.values["picture"]=5;fake.values["backlight"]=50;Check(q.Observe(Yt,true)=="settling");
   clockMs+=2500;Check(q.Observe(Yt,true)=="settling");clockMs+=600;Check(q.Observe(Yt,true)=="saved"&&fake.writes==w);
   string first=File.ReadAllText(New+"/app-profiles.json");Check(first.Contains("\"picture\":5")&&first.Contains("\"backlight\":50"));
   // A menu open while a video turns to HDR: the TV's own values are not his edit.
   q.Observe("org.tizen.menu",true);fake.values["hdr"]=1;fake.values["rawHdr"]=1;q.Observe("org.tizen.menu",true);
   clockMs+=1000;fake.values["picture"]=9;q.Observe("org.tizen.menu",true);Check(!File.ReadAllText(New+"/app-profiles.json").Contains("hdr=1"));
   Console.WriteLine("PASS a first-seen app or HDR video is saved once its own picture has settled");
   // (k) a TV that never shows the same values twice gets a few writes, not one at every look.
   fake.values["hdr"]=0;fake.values["rawHdr"]=0;clockMs+=60000;w=fake.writes;
   for(int i=0;i<40;i++){clockMs+=500;fake.values["backlight"]=i%2==0?11:12+i;q.Observe(Yt,true);}
   Check(fake.writes-w<=12);Directory.Delete(New,true);
   Console.WriteLine("PASS a TV that keeps moving its values is not written to without end");
   Directory.Delete(Held,true);
   // A profile file cut short by a power cut: the copy kept before the last save is loaded.
   string Cut=folder+"-cut";Directory.CreateDirectory(Cut);
   File.WriteAllText(Cut+"/app-profiles.json.bak","{\""+App+"|hdr=0\":{\"hdr\":0,\"picture\":3,\"sound\":5}}");File.WriteAllText(Cut+"/app-profiles.json","{\""+App);
   var cutFake=new Fake();var cut=new SaduAppProfiles(Cut,cutFake){AdoptAfterMs=0,WritesPerBurst=1000};Check(cut.Observe(App,true)=="restored"&&cutFake.values["picture"]==3);
   cutFake.values["picture"]=4;cut.Observe("org.tizen.menu",true);cut.Observe("org.tizen.menu",true);cut.Observe(App,true);
   Check(File.ReadAllText(Cut+"/app-profiles.json").Contains("\"picture\":4")&&File.ReadAllText(Cut+"/app-profiles.json.bak").Contains("\"picture\":3"));
   Directory.Delete(Cut,true);
   Console.WriteLine("PASS a profile file cut short by a power cut is recovered from the copy kept before the last save");
   // Samsung's "Home is on screen" left behind locks the picture mode everywhere until it is taken back.
   string Lock=folder+"-lock";long lockMs=1000000;var lockFake=new Fake{values=new(){{"hdr",0},{"rawHdr",0},{"picture",2},{"sound",5},{"backlight",20}}};
   var guard=new SaduAppProfiles(Lock,lockFake){AdoptAfterMs=0,WritesPerBurst=1000,Now=()=>lockMs};
   guard.Observe(Yt,true);guard.Observe(Yt,true);Check(lockFake.released==0);
   lockFake.homeLock=true;guard.Observe("DclHome001.Home",true);guard.Observe("com.samsung.tv.coba.newhome",true);Check(lockFake.homeLock);
   guard.Observe(Yt,true);Check(!lockFake.homeLock&&lockFake.released==1);
   // Raised again and again it is taken back a few times, not at every look; the next app starts afresh.
   for(int i=0;i<60;i++){lockFake.homeLock=true;lockMs+=500;guard.Observe(Yt,true);}
   Check(lockFake.released==3);guard.Observe(App,true);Check(lockFake.released==4);
   // In an open menu the mode that comes back with it is not saved as his choice.
   guard=new SaduAppProfiles(Lock,lockFake){WritesPerBurst=1000,Now=()=>lockMs};lockFake.homeLock=false;guard.Observe(Yt,true);
   string kept=File.ReadAllText(Lock+"/app-profiles.json");
   guard.Observe("org.tizen.menu",true);lockFake.homeLock=true;lockFake.releasedMode=9;guard.Observe("org.tizen.menu",true);
   lockMs+=500;guard.Observe("org.tizen.menu",true);Check(lockFake.values["picture"]==9&&File.ReadAllText(Lock+"/app-profiles.json")==kept);
   lockMs+=4000;guard.Observe("org.tizen.menu",true);lockFake.values["picture"]=4;guard.Observe("org.tizen.menu",true);
   Check(File.ReadAllText(Lock+"/app-profiles.json").Contains("\"picture\":4"));Directory.Delete(Lock,true);
   Console.WriteLine("PASS a picture mode locked by Samsung's Home flag is released, and what comes back with it is not saved");
   // A mode Samsung changes by itself while a panel is open is not his edit: he pressed nothing in it.
   string Own=folder+"-own";long ownMs=1000000,ownKey=0;var ownFake=new Fake{values=new(){{"hdr",0},{"rawHdr",0},{"picture",2},{"sound",5},{"backlight",20}}};
   var owned=new SaduAppProfiles(Own,ownFake){AdoptAfterMs=0,WritesPerBurst=1000,Now=()=>ownMs,LastEditKey=()=>ownKey};
   owned.Observe(App,true);string mine=File.ReadAllText(Own+"/app-profiles.json");
   ownMs+=500;owned.Observe("com.samsung.tv.quicklaunch",true);ownFake.values["picture"]=1;ownMs+=500;owned.Observe("com.samsung.tv.quicklaunch",true);
   Check(File.ReadAllText(Own+"/app-profiles.json")==mine);
   ownMs+=500;ownKey=ownMs;ownFake.values["picture"]=4;owned.Observe("com.samsung.tv.quicklaunch",true);
   Check(File.ReadAllText(Own+"/app-profiles.json").Contains("\"picture\":4"));
   Console.WriteLine("PASS a picture Samsung changes by itself under an open panel is not saved, one he chose there is");
   // He closes the panel right after choosing: the new mode's own values come a moment later and are kept, not undone.
   ownMs+=500;owned.Observe(App,true);ownMs+=500;owned.Observe("com.samsung.tv.quicklaunch",true);
   ownMs+=500;ownKey=ownMs;ownFake.values["picture"]=3;ownMs+=200;owned.Observe(App,true);
   ownFake.values["backlight"]=31;ownMs+=500;owned.Observe(App,true);
   Check(ownFake.values["backlight"]==31&&File.ReadAllText(Own+"/app-profiles.json").Contains("\"backlight\":31"));Directory.Delete(Own,true);
   Console.WriteLine("PASS the values of a mode chosen just before the panel closed are kept");
   if(File.Exists("/bin/sh")){
    var clock=System.Diagnostics.Stopwatch.StartNew();Check(SaduShell.Run("sleep 10",1000)==""&&clock.ElapsedMilliseconds<4000&&SaduShell.Run("echo ok")=="ok\n");
    Console.WriteLine("PASS a stuck system command is stopped after its time limit and the watcher carries on");
   }else Console.WriteLine("SKIP system command time limit (no /bin/sh here)");
  }finally{Directory.Delete(folder,true);}
 }
}
