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
 [DllImport("libc.so.6")] static extern int write(int fd,byte[] data,int size);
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
 static int lastKey=0;static string lastDevice="";
 // The last arrow or OK: only these change a setting in Samsung's panels.
 static double lastEditKey=0;
 // Evdev codes are the TV's XKB codes minus 8 (tizen_key_layout: XF86Home 63, XF86HomePage 172).
 static bool IsHomeKey(int code)=>code==55||code==164;
 // Last time each app was seen on screen (seconds of this process); an app never seen counts from first sight.
 static readonly Dictionary<string,double> lastSeen=new();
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
    // The remote's own power key. A keyboard made up for it would count as a real one, and the TV would hide the one on
    // its screen from then on; where the remote is not found it is at least taken away again.
    string remote=Remote(116);
    if(remote!="")Press(remote,116);
    else Shell("enlightenment_info -init_device --type=keyboard >/dev/null 2>&1; enlightenment_info -keygen --name=XF86PowerOff >/dev/null 2>&1; sleep 1; enlightenment_info -deinit_device >/dev/null 2>&1");
    File.WriteAllText("/tmp/sadu-sleep-status","off "+now);
   }
  }catch{}
 }
 // Only apps the owner opens are closed: never Home, the idle screen, services or Samsung's own system apps.
 static bool Closable(string app)=>app=="org.tizen.netflix-app"||app=="com.samsung.tv.cobalt-yt"||app=="org.tizen.browser"||
  (Regex.IsMatch(app,@"^[A-Za-z0-9]{10}\.[A-Za-z0-9_-]+$")&&!Regex.IsMatch(app,@"^(DclHome001|SaduIdle01|vetrotvapp)\.|\.(service|svc|watcher)$|service$",RegexOptions.IgnoreCase));
 static void CloseStaleApps(double now,double limit,string list){
  int candidates=0,closed=0;double oldest=0;var runningNow=new HashSet<string>();
  foreach(Match running in Regex.Matches(list,@"(?m)^\s*([A-Za-z0-9_.-]+)\s+\(\d+\)\s*$")){
   string app=running.Groups[1].Value;runningNow.Add(app);if(!Closable(app))continue;candidates++;
   if(!lastSeen.TryGetValue(app,out double seen)){lastSeen[app]=now;continue;}
   oldest=Math.Max(oldest,now-seen);
   // One close per limit: an app the system starts again is not closed again until the limit passes once more.
   if(now-seen>=limit){Shell("app_launcher -k "+app+" >/dev/null 2>&1");lastSeen[app]=now;closed++;}
  }
  // An app that ended starts a fresh count when it runs again, so a cold start is never closed while launching.
  foreach(string gone in lastSeen.Keys.Where(app=>!runningNow.Contains(app)).ToList())lastSeen.Remove(gone);
  // Counts only, no app names: this is a status line, not a viewing log.
  File.WriteAllText("/tmp/sadu-background-close-status","limit_h="+(limit/3600)+" running="+candidates+" oldest_min="+(int)(oldest/60)+" closed="+closed);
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
   }
   // The Bluetooth remote leaves and comes back under the same name; a handle to the one that left stays silent for good.
   if(count<0&&Marshal.GetLastWin32Error()!=NothingYet)(gone??=new()).Add(input.Key);
  }
  if(gone==null)return;
  foreach(string path in gone){close(Inputs[path]);Inputs.Remove(path);}
  OpenInputs();
 }
 // Presses a key as the TV's own remote does: down, then up.
 static void Press(string path,ushort code){
  int fd=open(path,1);if(fd<0)return;
  try{
   foreach(int value in new[]{1,0}){
    var data=new byte[32];
    BitConverter.GetBytes((ushort)1).CopyTo(data,8);BitConverter.GetBytes(code).CopyTo(data,10);BitConverter.GetBytes(value).CopyTo(data,12);
    write(fd,data,data.Length);Thread.Sleep(60);
   }
  }finally{close(fd);}
 }
 // The remote's device that knows this key: the one of the Bluetooth remote first, then the infrared one.
 static string Remote(int code){
  string found="";
  foreach(string folder in Directory.GetDirectories("/sys/class/input","event*"))try{
   string name=File.ReadAllText(folder+"/device/name").Trim();
   if(name!="Smart Control"&&name!="wt61p807 rc device")continue;
   string[] words=File.ReadAllText(folder+"/device/capabilities/key").Trim().Split(' ');int size=IntPtr.Size*8,word=words.Length-1-code/size;
   if(word<0||(ulong.Parse(words[word],System.Globalization.NumberStyles.HexNumber)>>(code%size)&1)==0)continue;
   if(found==""||name=="Smart Control")found="/dev/input/"+Path.GetFileName(folder);
  }catch{}
  return found;
 }
 // Remote app keys the owner moved in Sadu's settings (off by default): Prime Video opens Emby, Disney+ opens YouTube.
 // Evdev codes are the TV's XKB codes minus 8 (tizen_key_layout: XF86Amazon 221, XF86Disney 626). Samsung still
 // handles the key itself, so for 8 s whatever it opened for that key (the app, or the store when it is not
 // installed) is closed and the owner's app opened again.
 static bool remapEnabled=false;
 static void RemapKey(ushort code){
  string target=code==213?"vYmY3ACVaa.emby":code==618?"9Ur5IzDKqV.TizenYouTube":"";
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
 public static int Main(){
  IntPtr request=Marshal.AllocHGlobal(512),y=Marshal.AllocHGlobal(960*540),uv=Marshal.AllocHGlobal(960*540);
  bool enabled=true,active=false,ownsVisual=false,reported=false;int seconds=60,tick=0;double looked=0;string previous="";byte[] baseline=null;
  var picture=new SaduAppProfiles.NativeBackend();var appProfiles=new SaduAppProfiles(Root.TrimEnd('/'),picture);
  appProfiles.LastEditKey=()=>Environment.TickCount64-(long)((Clock.Elapsed.TotalSeconds-lastEditKey)*1000);
  // When no idle screen came up: Samsung's own protection keeps the panel for a while.
  double idleFailed=double.MinValue;
  try {
   OpenInputs();idlePid=IdlePid();active=IdleRunning();
   while(true){
    // One failed step never ends the watcher: the next pass starts again.
    try{
    ReadKeys();double now=Clock.Elapsed.TotalSeconds;
    // Heartbeat for the start script, which restarts a watcher that stops beating.
    if(tick%20==0)try{File.WriteAllText(Beat,((long)now).ToString());}catch{}
    // The idle window hides at once on a wake key but its process takes ~3 s to end;
    // waiting for the process showed Home for those seconds, so the wake request alone returns the app.
    if(active&&home.Active){
     string end=home.Poll();
     // Media keys do not reach the page: a key seen 1 s ago that it did not take ends the idle screen all the same.
     // The Home key never reaches it either, and Home already lies in front: a Back pressed for it tells the page.
     bool toHome=IsHomeKey(lastKey);
     if(end==""&&activity>idleSince&&(toHome||now-activity>=1.0)){end=toHome?"left":"wake";home.End();if(toHome){Shell("app_launcher -s DclHome001.Home >/dev/null 2>&1");Press(lastDevice,1);}}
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
      if((profilesEnabled||tick%240==0)&&!active){string visible=Shell("enlightenment_info -topvwins");if(visible.Contains("Display State: On")){string apps=Shell("app_launcher -S");profileApp=Foreground(visible,apps);if(profilesEnabled)editor=Editor(visible,apps);}}
      if(profileApp!="")lastSeen[profileApp]=now;
      // A failed read (screen off, shell timeout) keeps the last app seen and allows no Vetro close this round.
      if(profilesEnabled||tick%240==0){foregroundRead=profileApp!="";if(foregroundRead)lastForeground=profileApp;}
      if(active&&previous!="")lastSeen[previous]=now;
      string result=appProfiles.Observe(editor==""?profileApp:editor,profilesEnabled);
      File.WriteAllText("/tmp/sadu-app-profile-status",result);
     }catch{}
    }
    if(tick%20==0){
     CheckSleepTimer();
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
     try{string list=Shell("app_launcher -S");if(!active)CloseVetroDashboard(list);closeHours=ReadCloseHours();if(closeHours>0)CloseStaleApps(now,closeHours*3600.0,list);}catch{}
    }
    if(tick%120==0)OpenInputs();
    }catch{}
    tick++;Thread.Sleep(250);
   }
  }catch(Exception error){Console.WriteLine(error.GetType().Name);return 1;}
  finally{File.Delete("/tmp/sadu-motion-ready");foreach(int fd in Inputs.Values)close(fd);Marshal.FreeHGlobal(request);Marshal.FreeHGlobal(y);Marshal.FreeHGlobal(uv);Shell("vconftool set -t int db/menu/system/auto_protection_time "+(enabled?"1":"0")+" -f >/dev/null 2>&1");}
 }
}
