using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime;
using System.Runtime.InteropServices;
using System.Threading;

// SDU's own menu on the remote's Settings key, in the look of the launcher: the same entries in the same places as
// Samsung's, over whatever is playing. A process of its own, started by the watcher: if it ever ends, the key is
// Samsung's again at once. Told on its input that the watcher is gone (end of file), it ends too. The volume bar lives
// here as well (VolumeBar.cs); either of the two can be left out ("no-menu", "no-volume").
public static class SettingsMenu {
 const string Key="XF86More";
 static readonly string[] Taken={"Up","Down","Left","Right","Return","XF86Back"};
 const int Exclusive=1024,Shared=256;
 static MenuView view;static SettingsLibrary library;static readonly BlockingCollection<Action> work=new();
 static readonly List<Screen> open=new();static bool shown=false,pictures=false;static long touched=0;static int seconds=0;static string language="ar";
 internal static bool Showing=>shown;internal static MenuView View=>view;internal static SettingsLibrary Library=>library;
 internal static bool Arabic=>language.StartsWith("ar");
 internal static string Say(string arabic,string english)=>Arabic?arabic:english;
 /** The library may ask other parts of the TV, so it never works on the thread that draws. */
 internal static void Work(Action job)=>work.Add(job);
 internal static void Later(double seconds,Action action)=>Efl.Every(seconds,()=>{action();return false;});
 static long Now=>Environment.TickCount64;

 [DllImport("libc.so.6")] static extern int umask(int mask);
 /**
  * The pictures and fonts are built into the program; the drawing library wants files. This runs as root, and what is
  * started by the watcher makes files anybody may write: a folder of its own, for root alone, made anew each time.
  */
 static readonly string Folder="/run/sadu-menu-"+typeof(SettingsMenu).Assembly.ManifestModule.ModuleVersionId.ToString("N").Substring(0,12);
 static void Unpack(){
  var build=typeof(SettingsMenu).Assembly;string folder=Folder;umask(63);foreach(string old in Directory.GetDirectories("/run","sadu-menu-*"))Directory.Delete(old,true);
  Directory.CreateDirectory(folder);
  foreach(string name in build.GetManifestResourceNames()){string path=Path.Combine(folder,name);using var from=build.GetManifestResourceStream(name);using var to=File.Create(path);from.CopyTo(to);}
 }
 static bool menu,volume;internal static bool RightToLeft=true;
 public static int Run(string[] words){
  menu=!words.Contains("no-menu")&&SettingsLibrary.Available;volume=!words.Contains("no-volume")&&VolumeBar.Available;
  // 3: this TV has no such library, so starting again would not help. With both left out it is here for the notice alone.
  if(!menu&&!volume&&!(words.Contains("no-menu")&&words.Contains("no-volume")&&SettingsLibrary.CanDraw))return 3;
  language=words.Length>1?words[1]:"ar_AE.UTF-8";
  RightToLeft=new[]{"ar","fa","he","iw","ur","ckb"}.Any(name=>language.StartsWith(name));
  if(menu)view=new MenuView(Folder,RightToLeft);else Efl.elm_init(0,IntPtr.Zero);
  new Thread(()=>{foreach(var job in work.GetConsumingEnumerable())try{job();}catch(Exception error){Console.Error.WriteLine(error.ToString());}}){IsBackground=true}.Start();
  new Thread(()=>{while(Console.In.ReadLine() is string word)Efl.Post(()=>{AwayNotice.Hear(word);CameraNotice.Hear(word);PrayerNotice.Hear(word);});if(volume)VolumeBar.GiveBack();End(0);}){IsBackground=true}.Start();
  Efl.Handler pressed=(_,_,info)=>{string key=Efl.KeyName(info);if(VolumeBar.Takes(key)){Efl.Guard(()=>VolumeBar.Down(key));return 1;}if(AwayNotice.Takes(key)||CameraNotice.Takes(key))return 1;down=key;Efl.Guard(()=>Down(key));return 1;},released=(_,_,info)=>{string key=Efl.KeyName(info);if(VolumeBar.Takes(key)){VolumeBar.Up(key);return 1;}if(key==held)held="";if(key==down)down="";if(!shown)Efl.Guard(GiveBack);return 1;};
  Efl.ecore_event_handler_add(Efl.KeyDown,pressed,IntPtr.Zero);Efl.ecore_event_handler_add(Efl.KeyUp,released,IntPtr.Zero);
  // Heard by the watcher: a menu that hangs while it is open would keep the arrows from the app behind.
  Efl.Every(1,()=>{if(volume)Efl.Guard(VolumeBar.Watch);if(shown){Tell("open");Efl.Guard(()=>{if(open.Count==0||Now-touched>open[^1].RestMs)Close();else if(++seconds%2==0)open[^1].Look();});}else Efl.Guard(Share);return true;});
  // The key is taken from Samsung's menu only once this one has read the TV and has its pictures.
  Work(()=>{
   if(menu)try{var read=new SettingsLibrary(language);library=read;Screen.Warm();Rest();}catch(Exception error){Console.Error.WriteLine(error.ToString());if(!volume)End(3);menu=false;}
   if(SettingsLibrary.Available)AutoPowerOff.Keep(()=>library??new SettingsLibrary(language),words.Contains("away"));
   Efl.Post(()=>{
    if(menu&&!TakeKey()){Console.Error.WriteLine("the key is taken");End(4);}
    try{Unpack();}catch(Exception error){Console.Error.WriteLine(error.ToString());End(1);}
    if(volume){bool drawn=false;Efl.Guard(()=>drawn=VolumeBar.Start(Folder));volume=drawn;}
    AwayNotice.Prepare(Folder);CameraNotice.Prepare(Folder);PrayerNotice.Prepare(Folder);pictures=menu;Tell("ready");
   });
  });
  Efl.ecore_main_loop_begin();GC.KeepAlive(pressed);GC.KeepAlive(released);return 0;
 }
 [DllImport("libc.so.6")] static extern int malloc_trim(IntPtr keep);
 /** Gives back what only the start and the last visit needed; it is there all day and seen for a few seconds. */
 static void Rest(){GCSettings.LargeObjectHeapCompactionMode=GCLargeObjectHeapCompactionMode.CompactOnce;GC.Collect(2,GCCollectionMode.Forced,true,true);malloc_trim(IntPtr.Zero);}
 [DllImport("libc.so.6")] static extern void _exit(int code);
 /** At once and without asking anybody: the keys go back the moment the process is gone. */
 static void End(int code){Console.Error.Flush();_exit(code);}
 /** One word a line to the watcher: while the menu is open, changes of the picture are the owner's. */
 static void Tell(string word){Console.Out.WriteLine(word);Console.Out.Flush();}

 static string held="";static int turn=0;
 static void Down(string key){
  if(key==held)return;held=key;int mine=++turn;touched=Now;Press(key,0);
  if(key!="Up"&&key!="Down"&&key!="Left"&&key!="Right")return;
  // The TV does not repeat a held key for a window without the keyboard.
  Later(.42,()=>{if(held!=key||mine!=turn)return;int times=0;Efl.Every(.075,()=>{if(held!=key||mine!=turn||!shown||times>400)return false;touched=Now;Press(key,++times);return true;});});
 }
 static void Press(string key,int times){
  if(key==Key){
   if(shown)Close();
   else if(SamsungHome.Said)Work(()=>{bool samsungs=SamsungHome.InFront()==true;Efl.Post(()=>{if(shown)return;if(samsungs){LeaveKey();Launch("com.samsung.tv.quicklaunch");}else Open();});});
   else Open();
   return;
  }
  if(!shown)return;
  if(key=="XF86Home"){Close();return;}
  if(key=="XF86Back"){Back();return;}
  var screen=open[^1];
  if(key=="Return")screen.Enter();
  else screen.Step(key switch{"Left"=>-1,"Right"=>1,_=>0},key switch{"Up"=>-1,"Down"=>1,_=>0},times);
 }
 static void Open(){
  // Pressed again while it was still going out: what is left of the last time goes first.
  Clear();CameraNotice.Leave();shown=true;touched=Now;Tell("open");
  if(!taken){taken=true;foreach(string key in Taken)Efl.elm_win_keygrab_set(view.Window,key,0,0,0,Exclusive);Efl.elm_win_keygrab_set(view.Window,"XF86Home",0,0,0,Shared);}
  try{
   view.Stage.Light=0;Efl.evas_object_show(view.Window);Efl.efl_util_set_notification_window_level(view.Window,30);
   open.Add(new QuickScreen());open[0].Arrive(0);
  }catch(Exception error){Console.Error.WriteLine(error.ToString());End(1);}
  Motion.Run("stage",.2,part=>{view.Stage.Light=part;view.Stage.Shift(0,0);});
 }
 static bool taken=false;static string down="";
 static bool ours=false;static long asked=0;
 static bool TakeKey()=>ours=Efl.elm_win_keygrab_set(view.Window,Key,0,0,0,Exclusive)!=0;
 static void LeaveKey(){if(ours)Efl.elm_win_keygrab_unset(view.Window,Key,0,0);ours=false;}
 /**
  * The key is left to Samsung while its Home is on the screen, and taken back with the next app or SDU's own Home. The
  * TV's word is enough to look closer, not to take the key back: it goes out with the first panel opened over that Home.
  */
 static void Share(){
  if(!pictures||ours&&!SamsungHome.Said){asked=0;return;}
  if(asked!=0&&Now-asked<(ours?4000:1900))return;asked=Now;
  Work(()=>{bool? samsungs=SamsungHome.InFront();Efl.Post(()=>{if(shown||samsungs==null)return;if(samsungs==true)LeaveKey();else if(!ours)TakeKey();});});
 }
 static void GiveBack(){if(!taken)return;taken=false;foreach(string key in Taken)Efl.elm_win_keygrab_unset(view.Window,key,0,0);Efl.elm_win_keygrab_unset(view.Window,"XF86Home",0,0);}
 static void Clear(){foreach(var screen in open)screen.Leave();open.Clear();}
 internal static void Close(Action after=null){
  if(!shown){after?.Invoke();return;}
  shown=false;held="";
  // The key that closed it is still down; the app behind gets the keys once it is up, or it would hear half a press.
  if(down=="")GiveBack();else Later(.5,()=>{if(!shown)GiveBack();});
  double from=view.Stage.Light;
  Motion.Run("stage",.12,part=>view.Stage.Light=from*(1-part),()=>{if(shown)return;Clear();Efl.evas_object_hide(view.Window);Tell("closed");Work(Rest);});
  after?.Invoke();
 }
 internal static void Go(Screen screen){open[^1].Rest();open.Add(screen);screen.Arrive(1);}
 internal static void Back(){if(open.Count<2){Close();return;}var top=open[^1];open.RemoveAt(open.Count-1);top.Leave();open[^1].Arrive(-1);}
 internal static bool Top(Screen screen)=>shown&&open.Count>0&&open[^1]==screen;
 /** Starts something of Samsung's: its own page for what can only be done there, or an app. */
 internal static void Launch(params string[] words){
  if(SettingsLibrary.Dry){Close();return;}
  Close(()=>Work(()=>Commands.Run(new[]{"app_launcher","-s"}.Concat(words).ToArray())));
 }
 /** Writes a value on the library's thread, then goes on here; what the TV asks about first is asked here too, in its words. */
 internal static void Set(string id,Func<string> value,Action then)=>Work(()=>{
  string wanted=value();if(library.Set(id,wanted)){Efl.Post(then);return;}
  var question=library.Question(id);string name=library.Name(id);
  Efl.Post(()=>{
   if(question==null){SamsungPage(id);return;}
   if(!shown){then();return;}
   Go(new AskScreen(name,question.Value.Text,question.Value.Yes,question.Value.No,()=>library.Force(id,wanted),then));
  });
 });
 internal static void Set(string id,string value,Action then)=>Set(id,()=>value,then);
 internal static void SamsungPage(string id)=>Launch("org.tizen.menu","type","menuitem","menuitem",id);
}

/** What moves: each thing once, a new way for it starts where the old one was. */
static class Motion {
 /** Quick at first and soft at the end: the way of everything that only goes somewhere. */
 public static double Out(double part){double left=1-part;return 1-left*left*left;}
 /** A little too far and back: for what comes up or is pressed. */
 public static double Spring(double part){double left=part-1;const double over=1.5;return 1+(over+1)*left*left*left+over*left*left;}
 /** There and back. */
 public static double Swing(double part)=>Math.Sin(Math.PI*part);
 /** One after the other: the part of its own way the thing at this place has gone. */
 public static double Turn(double part,int place,int count,double overlap=.6){double share=1/(1+(count-1)*(1-overlap));return Math.Clamp((part-place*share*(1-overlap))/share,0,1);}
 sealed class Way{public double Length;public Stopwatch Clock=Stopwatch.StartNew();public Action<double> Step;public Action Done;public int Frames;public double Last,Worst;}
 static readonly Dictionary<string,Way> ways=new();static bool running=false;static readonly bool Trace=Environment.GetEnvironmentVariable("SADU_MENU_TRACE")!=null;
 public static void Run(string name,double seconds,Action<double> step,Action done=null)=>Time(name,seconds,part=>step(Out(part)),done);
 /** The same with the time itself, for a way that is not walked evenly. */
 public static void Time(string name,double seconds,Action<double> step,Action done=null){
  ways[name]=new Way{Length=seconds,Step=step,Done=done};step(0);
  if(running)return;running=true;
  Efl.Animate(()=>{
   foreach(var pair in ways.ToArray()){
    var way=pair.Value;double at=way.Clock.Elapsed.TotalSeconds;way.Frames++;way.Worst=Math.Max(way.Worst,at-way.Last);way.Last=at;
    double part=Math.Min(1,at/way.Length);
    try{pair.Value.Step(part);}catch(Exception error){Console.Error.WriteLine(error.ToString());ways.Remove(pair.Key);continue;}
    if(part>=1&&ways.TryGetValue(pair.Key,out var now)&&now==pair.Value){ways.Remove(pair.Key);if(Trace)Console.Error.WriteLine(pair.Key.TrimEnd('0','1','2','3','4','5','6','7','8','9')+" "+way.Frames+" frames in "+(int)(at*1000)+" ms, longest "+(int)(way.Worst*1000));way.Done?.Invoke();}
   }
   return running=ways.Count>0;
  });
 }
 public static void Stop(string name)=>ways.Remove(name);
}
