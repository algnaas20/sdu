using System;
using System.IO;
using System.Linq;
using System.Diagnostics;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;

// Samples remain in RAM. No image, key code, network request or viewing log is stored.
public static class SaduMotionIdle {
 const string Root="/opt/usr/share/sadu-home/";
 const string Idle="SaduIdle01.Idle";
 const string Beat="/tmp/sadu-watcher-beat";
 [DllImport("libdisplay-capture-api.so.0",EntryPoint="_Z10ppicaptureP13RequestedDataPhS1_i",CallingConvention=CallingConvention.Cdecl)] static extern int Capture(IntPtr request,IntPtr luma,IntPtr chroma,int capacity);
 [DllImport("libc.so.6",SetLastError=true)] static extern int open(string path,int flags);
 [DllImport("libc.so.6",SetLastError=true)] static extern int read(int fd,byte[] data,int size);
 [DllImport("libc.so.6")] static extern int close(int fd);
 static readonly Stopwatch Clock=Stopwatch.StartNew();
 static readonly Dictionary<string,int> Inputs=new();
 static readonly byte[] EventBuffer=new byte[16*64]; // ARM32 struct input_event
 static double activity=0,motion=0,lastReadable=0; static string captureState="";
 static string idlePid="";
 // When the idle screen came up; a key after it that the idle screen did not take still wakes it.
 static double idleSince=0;
 // Sadu idle over an HDMI source (PC, console) only when the owner turns it on; otherwise Samsung protects the panel.
 static bool idleHdmi=false;
 // Home as the idle screen over other apps, and the last key pressed (the Home key means Home, not the last app).
 static readonly SaduIdleHost home=new(Root,"/tmp",command=>Shell(command),Thread.Sleep,()=>DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
 static int lastKey=0;static string lastDevice="";static bool homeAsked=false;
 // The last arrow or OK: only these change a setting in Samsung's panels.
 static double lastEditKey=0;
 // The codes in the TV's own table (/usr/share/X11/xkb/tizen_key_layout.txt) are the ones that arrive here: XF86Home 63,
 // XF86HomePage 172. Pressed on the S90C on 2026-12-25; until then eight was taken off and no key matched.
 static bool IsHomeKey(int code)=>code==63||code==172;
 // Last time each app was seen on screen (seconds of this process); an app never seen counts from first sight.
 static readonly SaduLeftApps left=new();
 static int closeHours=12;
 // Last app seen on screen (sampled with the picture check, or once a minute when that is off).
 static string lastForeground="";static bool foregroundRead=false;
 // The old Vetro dashboard opens by itself and holds 30-60 MB; Vetro's service and root agent are never touched.
 static void CloseVetroDashboard(string running){
  if(foregroundRead&&lastForeground!="vetrotvapp.app"&&Regex.IsMatch(running,@"(?m)^\s*vetrotvapp\.app\s+\(\d+\)"))Shell("app_launcher -k vetrotvapp.app >/dev/null 2>&1");
 }
 static int ReadCloseHours(){try{var m=Regex.Match(File.ReadAllText(Root+"background-close-hours"),@"^\s*(\d{1,3})\s*$");return m.Success?int.Parse(m.Groups[1].Value):12;}catch(FileNotFoundException){return 12;}catch{return 0;}}
 // Sleep timer set in Sadu's settings: sleep-at holds the off time (epoch seconds). The TV is turned off with the
 // remote's power key; a time missed by more than 2 minutes (the TV was off, or the clock jumped) is only dropped.
 static long sleepScreenCheck=0;
 static void CheckSleepTimer(){
  try{
   string path=Root+"sleep-at";
   if(!File.Exists(path))return;
   long now=DateTimeOffset.UtcNow.ToUnixTimeSeconds();
   bool pending=long.TryParse(File.ReadAllText(path).Trim(),out long at)&&now<at;
   // Turning the TV off cancels the timer, like Samsung's own: a timer set before this boot, or a screen found
   // off (checked every 30 s while a timer runs), is dropped.
   double uptime=double.Parse(File.ReadAllText("/proc/uptime").Split(' ')[0],System.Globalization.CultureInfo.InvariantCulture);
   bool beforeBoot=File.GetLastWriteTimeUtc(path)<DateTime.UtcNow.AddSeconds(-uptime);
   if(pending&&!beforeBoot){
    if(now-sleepScreenCheck<30)return;
    sleepScreenCheck=now;
    if(Shell("enlightenment_info -topvwins").Contains("Display State: On"))return;
    at=0;
   }
   if(beforeBoot)at=0;
   File.Delete(path);
   // Only a screen that is on gets the power key: in standby the key could turn the TV on instead.
   if(at>0&&now-at<=120&&Shell("enlightenment_info -topvwins").Contains("Display State: On")){
    TurnOff();
    File.WriteAllText("/tmp/sadu-sleep-status","off "+now);
   }
  }catch{}
 }
 // The remote's own power key. A keyboard made up for it would count as a real one, and the TV would hide the one on
 // its screen from then on; where the remote is not found it is at least taken away again.
 static void TurnOff(){
  string remote=SaduRemote.Find(116);
  if(remote!="")SaduRemote.Press(remote,116);
  else Shell("enlightenment_info -init_device --type=keyboard >/dev/null 2>&1; enlightenment_info -keygen --name=XF86PowerOff >/dev/null 2>&1; sleep 1; enlightenment_info -deinit_device >/dev/null 2>&1");
 }
 // Nobody at the remote for the hours of his choice in Settings: SaduAway decides, SDU's menu process shows the notice.
 static readonly SaduAway away=new();static int awayHours=0;
 // When a source was last seen to move, and the picture it was compared with. One that cannot be read counts as moving.
 static double sourceMoved=0;static byte[] sourcePicture=null;
 static bool OnSource=>lastForeground=="org.tizen.tv-viewer"&&!home.Active;
 static void CheckAway(int tick,double now,IntPtr request,IntPtr y,IntPtr uv){
  if(!away.Counting&&tick%20!=0)return;
  if(OnSource&&(away.Counting||away.Near(now,activity,awayHours))){
   if(!away.Counting){
    bool read=Sample(request,y,uv,out var picture);
    if(!read||sourcePicture==null||Changed(sourcePicture,picture)){sourcePicture=read?picture:null;sourceMoved=now;}
   }
  }else{sourcePicture=null;sourceMoved=now;}
  var step=away.Pass(now,activity,awayHours,OnSource,now-sourceMoved);
  if(step==SaduAway.Step.None)return;
  if(step!=SaduAway.Step.Hide&&!Shell("enlightenment_info -topvwins").Contains("Display State: On")){
   // Dark already, or not to be told: nobody needs a notice, and a power key would turn the TV on.
   away.Dark(now);menu.Say("stay");return;
  }
  // Without a notice to be seen the TV is not turned off under anybody's eyes.
  if(step==SaduAway.Step.Show){if(!menu.Say("away "+SaduAway.NoticeSeconds)){away.Dark(now);return;}}else menu.Say("stay");
  if(step==SaduAway.Step.Off)TurnOff();
  File.WriteAllText("/tmp/sadu-away-status",step+" "+DateTimeOffset.UtcNow.ToUnixTimeSeconds());
 }
 static bool IdleRunning(){try{return idlePid!="" && File.ReadAllText("/proc/"+idlePid+"/comm").Trim()==Idle;}catch{return false;}}
 static string IdlePid(){var match=Regex.Match(Shell("app_launcher -S"),@"(?m)^\s*SaduIdle01\.Idle\s+\((\d+)\)");return match.Success?match.Groups[1].Value:"";}
 static bool ConsumeWake(){bool requested=false;try{foreach(string path in Directory.GetFiles("/home/owner/apps_rw/SaduIdle01/data","wake-request",SearchOption.AllDirectories)){requested=true;File.Delete(path);}}catch{}return requested;}
 static string Shell(string command)=>SaduShell.Run(command);
 static HashSet<string> Processes(){var names=new HashSet<string>();foreach(string dir in Directory.EnumerateDirectories("/proc")){if(char.IsDigit(Path.GetFileName(dir)[0])){try{names.Add(File.ReadAllText(dir+"/comm").Trim());}catch{}}}return names;}
 const int NothingYet=11; // EAGAIN
 static void ReadKeys(){
  List<string> gone=null;
  foreach(var input in Inputs){
   int count;
   while((count=read(input.Value,EventBuffer,EventBuffer.Length))>0)for(int offset=0;offset+16<=count;offset+=16){
    int value=BitConverter.ToInt32(EventBuffer,offset+12);
    if(BitConverter.ToUInt16(EventBuffer,offset+8)!=1||value==0)continue;
    ushort code=BitConverter.ToUInt16(EventBuffer,offset+10);
    activity=Clock.Elapsed.TotalSeconds;lastKey=code;lastDevice=input.Key;
    if(code==28||code==103||code==105||code==106||code==108)lastEditKey=activity;
    if(remapEnabled&&value==1)RemapKey(code);
    if(value==1&&IsHomeKey(code))homeAsked=true;
   }
   // The Bluetooth remote leaves and comes back under the same name; a handle to the one that left stays silent for good.
   if(count<0&&Marshal.GetLastWin32Error()!=NothingYet)(gone??=new()).Add(input.Key);
  }
  if(gone==null)return;
  foreach(string path in gone){close(Inputs[path]);Inputs.Remove(path);}
  OpenInputs();
 }
 // Remote app keys the owner moved in Sadu's settings (off by default): Prime Video opens Emby, Disney+ opens YouTube.
 // Codes of the TV's own table: XF86Amazon 221, XF86Disney 626. Samsung still
 // handles the key itself, so for 8 s whatever it opened for that key (the app, or the store when it is not
 // installed) is closed and the owner's app opened again.
 static bool remapEnabled=false;
 static void RemapKey(ushort code){
  string target=code==221?"vYmY3ACVaa.emby":code==626?"9Ur5IzDKqV.TizenYouTube":"";
  if(target=="")return;
  // Nothing is closed when the owner's app is not installed: the key then keeps doing what Samsung does.
  string script="T="+target+"; app_launcher -l 2>/dev/null | grep -qF \"$T\" || exit 0; app_launcher -s $T >/dev/null 2>&1; i=0; while [ $i -lt 16 ]; do sleep 0.5; i=$((i+1)); "+
   "for a in $(app_launcher -S | awk '{print $1}'); do case \"$a\" in *[Pp]rime*|*[Aa]mazon*|*[Dd]isney*|com.samsung.tv.store*) "+
   "app_launcher -k \"$a\" >/dev/null 2>&1; app_launcher -s $T >/dev/null 2>&1;; esac; done; done";
  Shell("nohup /bin/sh -c '"+script.Replace("'","'\\''")+"' >/dev/null 2>&1 </dev/null &");
 }
 static void OpenInputs(){foreach(string path in Directory.GetFiles("/dev/input","event*"))if(!Inputs.ContainsKey(path)){int fd=open(path,0x800);if(fd>=0)Inputs.Add(path,fd);}}
 static bool Sample(IntPtr req,IntPtr y,IntPtr uv,out byte[] sample){
  sample=null;Marshal.Copy(new byte[512],0,req,512);Marshal.WriteInt32(req,0,960);Marshal.WriteInt32(req,4,540);Marshal.WriteInt32(req,0x24,2);Marshal.WriteInt32(req,0x28,6);
  int result=Capture(req,y,uv,960*540);captureState="result="+result;if(result!=0)return false;
  int width=Marshal.ReadInt32(req,0),height=Marshal.ReadInt32(req,4);
  if(width<64||height<36||width*height>960*540)return false;
  IntPtr data=Marshal.ReadIntPtr(req,0x14);if(data==IntPtr.Zero)return false;
  sample=new byte[64*36];int sum=0,min=255,max=0;
  for(int row=0;row<36;row++)for(int col=0;col<64;col++) {byte value=Marshal.ReadByte(data,(row*height/36)*width+col*width/64);sample[row*64+col]=value;sum+=value;min=Math.Min(min,value);max=Math.Max(max,value);}
  // Black / unreadable protected output must never be interpreted as paused video.
  captureState+=" range="+min+":"+max+" mean="+(sum/sample.Length)+" size="+width+"x"+height;return max-min>=8 && sum/sample.Length>=8;
 }
 static bool Changed(byte[] before,byte[] after){int changed=0,total=0;for(int i=0;i<after.Length;i++){int delta=Math.Abs(after[i]-before[i]);total+=delta;if(delta>=8)changed++;}return changed>=8||total>=after.Length;}
 // A Samsung picture panel on screen, of any size: the side panel covers only part of the app under it. Hidden windows
 // of a panel kept in memory say NO in the composition column and do not count.
 static string Editor(string windows,string apps){
  foreach(string line in windows.Split('\n')){
   var fields=Regex.Split(line.Trim(),@"\s+");
   if(fields.Length<18||!int.TryParse(fields[3],out int pid)||pid<=0||!Regex.IsMatch(line,@"\b(?:DV|CL)\b"))continue;
   var match=Regex.Match(apps,@"(?m)^\s*([^\s]+)\s+\("+pid+@"\)\s*$");
   if(match.Success&&SaduAppProfiles.Editors.Contains(match.Groups[1].Value))return match.Groups[1].Value;
  }return "";
 }
 static string Foreground(string windows,string known=null){
  foreach(string line in windows.Split('\n')) {var fields=Regex.Split(line.Trim(),@"\s+");
   if(fields.Length<18||!Regex.IsMatch(fields[0],@"^\d+$")||fields[1].Length<3)continue;
   if(!int.TryParse(fields[3],out int pid)||pid<=0)continue;
   if(!Regex.IsMatch(line,@"\b1920\s+1080\b")||!Regex.IsMatch(line,@"\b(?:DV|CL)\b"))continue;
   if(line.Contains("ScreenSaver")||line.Contains("SaduIdle")||line.Contains("directvideosink"))continue;
   string apps=known??Shell("app_launcher -S");
   var match=Regex.Match(apps,@"(?m)^\s*([^\s]+)\s+\("+pid+@"\)\s*$");
   return match.Success?match.Groups[1].Value:"";
  }return "";
 }
 // SDU's own menu on the remote's Settings key and its volume bar, unless he chose Samsung's in Settings.
 static readonly SaduMenuHost menu=new(SaduMenuHost.StartOnTv,()=>Environment.TickCount64,15000,()=>Shell(SaduVolumeApp.Show));
 // What his cameras saw; words for the menu's process wait for the loop, which alone talks to it.
 static readonly SaduCameras cameras=new();static readonly SaduGoals goals=new();static readonly System.Collections.Concurrent.ConcurrentQueue<string> cameraWords=new();
 // The adhan over an app is Home's, brought to the front as for the idle screen; the app comes back when it is over.
 static readonly SaduPrayers prayers=new(Root);static string beforeAdhan="";static double adhanSince=0;
 static readonly SaduIdleHost adhan=new(Root.TrimEnd('/'),"/tmp",command=>Shell(command),Thread.Sleep,()=>DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),"prayer");
 static void CallToPrayer(double now){
  if(adhan.Active){
   string end=adhan.Poll();if(end==""&&now-adhanSince>600){adhan.End();end="wake";}
   if(end=="wake"&&Regex.IsMatch(beforeAdhan,@"^[A-Za-z0-9_.-]+$")&&OnScreen()=="DclHome001.Home")Shell("app_launcher -s "+beforeAdhan+" >/dev/null 2>&1");
   return;
  }
  if((int)now%10==0)prayers.Look();
  string app="";var due=prayers.Due(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),()=>app=OnScreen());if(due==null)return;
  if(due.Voice&&app!=""){beforeAdhan=app;adhanSince=now;if(adhan.Show())return;Shell("app_launcher -s "+app+" >/dev/null 2>&1");}
  menu.Say(SaduPrayers.Word(due));
 }
 static string OnScreen(){string windows=Shell("enlightenment_info -topvwins");return windows.Contains("Display State: On")?Foreground(windows):"off";}
 static bool Wanted(string name){try{return File.ReadAllText(Root+name).Trim()!="0";}catch{return true;}}
 static void KeepMenu(){bool settings=Wanted("settings-menu"),volume=Wanted("volume-bar");
  // Asked back once already; a command that stuck leaves the mark, and Samsung's bar must not stay away.
  if(!volume&&File.Exists(SaduVolumeApp.Mark))Shell(SaduVolumeApp.Show);
  try{awayHours=SaduAway.Hours(File.ReadAllText(Root+"away-hours"));}catch{awayHours=0;}
  // Without the menu and the bar its process is there for the notice alone, from a moment before it is needed.
  bool soon=away.Counting||away.Near(Clock.Elapsed.TotalSeconds,activity,awayHours);
  // And once more after he turned the hours off, to give Samsung's own switch-off its hours back.
  bool owes=awayHours==0&&File.Exists(AutoPowerOff.Before);
  menu.Keep(settings||volume||soon||owes||cameras.On||prayers.On||goals.On,SaduMenuHost.TvLanguage()+(settings?"":" no-menu")+(volume?"":" no-volume")+(awayHours>0?" away":""));}
 public static int Main(string[] words){
  if(words.Length>0&&words[0]=="menu")return SettingsMenu.Run(words);
  IntPtr request=Marshal.AllocHGlobal(512),y=Marshal.AllocHGlobal(960*540),uv=Marshal.AllocHGlobal(960*540);
  bool enabled=true,active=false,ownsVisual=false,reported=false;int seconds=60,tick=0;double looked=0;string previous="";byte[] baseline=null;
  var picture=new SaduAppProfiles.NativeBackend();var appProfiles=new SaduAppProfiles(Root.TrimEnd('/'),picture);
  appProfiles.LastEditKey=()=>Environment.TickCount64-(long)((Clock.Elapsed.TotalSeconds-lastEditKey)*1000);
  // When no idle screen came up: Samsung's own protection keeps the panel for a while.
  double idleFailed=double.MinValue;
  try {
   // A watcher that was ended the hard way may have left Samsung's volume bar asked away.
   if(File.Exists(SaduVolumeApp.Mark))Shell(SaduVolumeApp.Show);
   cameras.Start(OnScreen,cameraWords.Enqueue);goals.Start(OnScreen,cameraWords.Enqueue);
   OpenInputs();idlePid=IdlePid();active=IdleRunning();
   while(true){
    // One failed step never ends the watcher: the next pass starts again.
    try{
    ReadKeys();double now=Clock.Elapsed.TotalSeconds;
    while(cameraWords.TryDequeue(out string seen))menu.Say(seen);
    // The key says nothing to a Home that is on the screen already: SDU's service tells its page, which closes what lies
    // over it.
    if(homeAsked){homeAsked=false;if(!active&&lastForeground=="DclHome001.Home"&&SaduService.There)SaduService.Ask("cameras/home",1500,"{}");}
    if(tick%4==0)CallToPrayer(now);
    // Heartbeat for the start script, which restarts a watcher that stops beating.
    if(tick%20==0)try{File.WriteAllText(Beat,((long)now).ToString());}catch{}
    // The idle window hides at once on a wake key but its process takes ~3 s to end;
    // waiting for the process showed Home for those seconds, so the wake request alone returns the app.
    if(active&&home.Active){
     string end=home.Poll();
     // Media keys do not reach the page: a key seen 1 s ago that it did not take ends the idle screen all the same.
     // The Home key never reaches it either, and Home already lies in front: a Back pressed for it tells the page.
     bool toHome=IsHomeKey(lastKey);
     if(end==""&&activity>idleSince&&(toHome||now-activity>=1.0)){end=toHome?"left":"wake";home.End();if(toHome){Shell("app_launcher -s DclHome001.Home >/dev/null 2>&1");SaduRemote.Press(lastDevice,1);}}
     if(end!=""){
      if(end=="wake"&&Regex.IsMatch(previous,@"^[A-Za-z0-9_.-]+$"))Shell("app_launcher -s "+previous+" >/dev/null 2>&1");
      previous="";motion=activity=now;baseline=null;active=false;
     }
    }else if(active){
     bool woke=ConsumeWake();
     // Media keys never reach the idle screen, so it writes no wake request: a key seen here 1 s ago wakes it.
     bool keyed=!woke&&activity>idleSince&&now-activity>=1.0;
     if(woke || keyed || !IdleRunning()){
      if(keyed)Shell("app_launcher -k "+Idle+" >/dev/null 2>&1");
      if((woke || keyed || ConsumeWake()) && Regex.IsMatch(previous,@"^[A-Za-z0-9_.-]+$"))Shell("app_launcher -s "+previous+" >/dev/null 2>&1");
      previous=idlePid="";motion=activity=now;baseline=null;active=false;
     }
    }
    // Home alone on screen with no key for two minutes: nothing can change the picture settings, so look every 10 s.
    bool resting=lastForeground=="DclHome001.Home"&&now-activity>120;
    // Another app follows a key, and HDR is reported by the TV: look at once then, and every 2 s otherwise. Home itself
    // is looked at half as often, so moving over its cards stays smooth.
    int every=resting?40:now-activity<15?(lastForeground=="DclHome001.Home"?4:2):8;
    try{reported|=picture.Reported();}catch{}
    // The first report is answered at once; a TV that reports without end is looked at every 2 s, no more.
    if((reported&&tick%2==0&&now-looked>=2)||tick%every==0){
     reported=false;looked=now;
     try {
      bool profilesEnabled=File.Exists(Root+"app-profiles-enabled");
      string profileApp="";
      // With profiles off, the 12 h close and the Vetro check need the foreground only once a minute, not every 2 s.
      string editor="";
      if((profilesEnabled||tick%240==0)&&!active){string visible=Shell("enlightenment_info -topvwins");if(visible!=""&&!visible.Contains("Display State: On")){if(away.Counting)menu.Say("stay");away.Dark(now);}if(visible.Contains("Display State: On")){string apps=Shell("app_launcher -S");profileApp=Foreground(visible,apps);if(profilesEnabled)editor=menu.Open?SaduAppProfiles.OwnMenu:Editor(visible,apps);}}
      if(profileApp!="")left.Seen(profileApp,SaduLeftApps.Now());
      // A failed read (screen off, shell timeout) keeps the last app seen and allows no Vetro close this round.
      if(profilesEnabled||tick%240==0){foregroundRead=profileApp!="";if(foregroundRead)lastForeground=profileApp;}
      if(active&&previous!="")left.Seen(previous,SaduLeftApps.Now());
      string result=appProfiles.Observe(editor==""?profileApp:editor,profilesEnabled);
      File.WriteAllText("/tmp/sadu-app-profile-status",result);
     }catch{}
    }
    CheckAway(tick,now,request,y,uv);
    if(tick%20==0){
     CheckSleepTimer();
     KeepMenu();
     try{remapEnabled=File.ReadAllText(Root+"remote-remap").Trim()=="1";}catch{remapEnabled=false;}
     try{string config=File.ReadAllText(Root+"idle-config");bool nextEnabled=config.Contains("enabled=1");var duration=Regex.Match(config,@"seconds=(60|120|300|600)\b");int nextSeconds=duration.Success?int.Parse(duration.Groups[1].Value):60;
      if(nextEnabled!=enabled||nextSeconds!=seconds){motion=activity=now;baseline=null;}enabled=nextEnabled;seconds=nextSeconds;
      try{idleHdmi=File.ReadAllText(Root+"idle-hdmi").Trim()=="1";}catch{idleHdmi=false;}
     }catch{}
     try{
     var running=Processes();
     if(running.Contains("hbbtv_app") && Shell("vconftool get db/menu/system/data-service").Contains("value = 19 "))Shell("app_launcher -k org.tizen.hbbtv >/dev/null 2>&1");
     if(active){if(!enabled&&!home.Active)Shell("app_launcher -k "+Idle);}
     else if(!enabled){motion=activity=now;baseline=null;}
     else {
      bool native=running.Contains("DN_ver-launcher")||running.Contains("DN_spotlight-ss");
      byte[] frame=null;
      bool readable=!native && Sample(request,y,uv,out frame);
      File.WriteAllText("/tmp/sadu-motion-status", captureState+" readable="+readable+" motionAge="+(int)(now-motion)+" inputAge="+(int)(now-activity)+" seconds="+seconds);
      bool onHdmi=!idleHdmi&&lastForeground=="org.tizen.tv-viewer";
      if(readable&&onHdmi){
       // A still PC page on HDMI is not idle: no key reaches the TV from its keyboard or mouse.
       lastReadable=now;motion=now;baseline=null;
       if(ownsVisual){File.Delete("/tmp/sadu-motion-ready");Shell("vconftool set -t int db/menu/system/auto_protection_time 1 -f >/dev/null 2>&1");ownsVisual=false;}
      }else if(readable){
       lastReadable=now;
       if(!ownsVisual&&now-idleFailed>=600){Shell("vconftool set -t int db/menu/system/auto_protection_time 0 -f >/dev/null 2>&1");File.WriteAllText("/tmp/sadu-motion-ready","ready");ownsVisual=true;}
       if(baseline==null||Changed(baseline,frame)){baseline=frame;motion=now;}
      }else if(!native){
       baseline=null;motion=now;
       if(now-lastReadable>=20){
        string visible=Foreground(Shell("enlightenment_info -topvwins"));
        if(visible=="DclHome001.Home"){
         // Our deliberately black local idle card is valid, not a capture failure.
         if(!ownsVisual){Shell("vconftool set -t int db/menu/system/auto_protection_time 0 -f >/dev/null 2>&1");File.WriteAllText("/tmp/sadu-motion-ready","ready");ownsVisual=true;}
        }else if(ownsVisual){File.Delete("/tmp/sadu-motion-ready");Shell("vconftool set -t int db/menu/system/auto_protection_time 1 -f >/dev/null 2>&1");ownsVisual=false;}
       }
      }
      // After a failed idle screen Samsung's own protection is left alone for as long as Home is not asked again.
      if(now-idleFailed>=600 && (native || (readable && now-Math.Max(motion,activity)>=seconds))){
       string windows=Shell("enlightenment_info -topvwins");string app=Foreground(windows);
       if(!windows.Contains("Display State: On")||app==""||app=="DclHome001.Home"){
        if(app=="DclHome001.Home" && native){
         Shell("app_launcher -k com.samsung.tv.glscreensaver-launcher >/dev/null 2>&1; app_launcher -k com.samsung.tv.spotlight-ss >/dev/null 2>&1; vconftool set -t int db/menu/system/auto_protection_time 0 -f >/dev/null 2>&1");
         File.WriteAllText("/tmp/sadu-motion-ready","ready");ownsVisual=true;
        }
        motion=now;File.AppendAllText("/tmp/sadu-motion-status"," skipped="+app);
       }
       else {
        if(native)Shell("app_launcher -k com.samsung.tv.glscreensaver-launcher >/dev/null 2>&1; app_launcher -k com.samsung.tv.spotlight-ss >/dev/null 2>&1");
        ConsumeWake();previous=app;bool asked=home.Available;active=home.Show();
        if(!active){
         Shell("app_launcher -s "+Idle+" >/dev/null 2>&1");Thread.Sleep(500);
         idlePid=IdlePid();active=IdleRunning();
         // Neither came up after Home was brought to the front: the app the owner left goes back on screen.
         if(asked&&!active)Shell("app_launcher -s "+app+" >/dev/null 2>&1");
        }
        idleSince=Clock.Elapsed.TotalSeconds;
        if(active){Shell("vconftool set -t int db/menu/system/auto_protection_time 0 -f >/dev/null 2>&1");Console.WriteLine("idle");}
        else{motion=now;idleFailed=idleSince;previous="";File.Delete("/tmp/sadu-motion-ready");ownsVisual=false;Shell("vconftool set -t int db/menu/system/auto_protection_time 1 -f >/dev/null 2>&1");}
       }
      }
     }
     }catch{}
    }
    if(tick%240==0){
     // Apps left in the background longer than the owner's limit are closed to free memory.
     try{string list=Shell("app_launcher -S");if(!active)CloseVetroDashboard(list);closeHours=ReadCloseHours();if(closeHours>0){double up=SaduLeftApps.Now();var close=left.Pass(list,up,closeHours*3600.0,process=>SaduLeftApps.Age(process,up),out string status);foreach(string app in close)Shell("app_launcher -k "+app+" >/dev/null 2>&1");File.WriteAllText("/tmp/sadu-background-close-status",status);}}catch{}
    }
    if(tick%120==0)OpenInputs();
    }catch{}
    tick++;Thread.Sleep(250);
   }
  }catch(Exception error){Console.WriteLine(error.GetType().Name);return 1;}
  finally{menu.Stop();File.Delete("/tmp/sadu-motion-ready");foreach(int fd in Inputs.Values)close(fd);Marshal.FreeHGlobal(request);Marshal.FreeHGlobal(y);Marshal.FreeHGlobal(uv);Shell("vconftool set -t int db/menu/system/auto_protection_time "+(enabled?"1":"0")+" -f >/dev/null 2>&1");}
 }
}
