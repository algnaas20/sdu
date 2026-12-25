using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

// The volume in the look of the launcher: a slim drop of glass at the left edge whose Sadu band is woven higher as it
// gets louder. Samsung's program still does the work (SaduVolumeApp); this one hears the same keys and shows what the TV
// says, and while the sound is off MuteMark says so. With headphones, a soundbar or a receiver Samsung's own bar stays:
// it knows their names and what they can do. It stays for the voice guide as well, which reads the volume aloud from it.
static class VolumeBar {
 const string Sound="libcapi-media-sound-manager-tv.so.0",Louder="XF86AudioRaiseVolume",Softer="XF86AudioLowerVolume",Mute="XF86AudioMute";
 [DllImport(Sound)] static extern int sound_manager_get_tv_master_volume(out int level);
 [DllImport(Sound)] static extern int sound_manager_get_tv_master_mute(out int muted);
 [DllImport(Sound)] static extern int sound_manager_get_speaker_selection(out int speaker);
 const int TvSpeakers=0,Shared=256;internal const int Topmost=40;
 // Slim, at half the height of the screen and left of Home's cards: hardly wider than its band. The room is for its shadow.
 const int Room=36,Left=30,Width=58,Height=420,Top=(1080-Height)/2,BandTop=70,BandHeight=290,RestMs=2200,AgainMs=600000;
 static MenuView view;static Sheet woven;static Mark number,icon;
 static bool ready=false,covering=false,shown=false,muted=false;static double drawn=0,slide=0;static int level=-1,samsungs=0;static long touched=0,watched=0,asked=0;static string held="";
 static readonly AutoResetEvent wake=new(false);static volatile bool listening=false;
 static long Now=>Environment.TickCount64;

 static bool Read(out int volume,out bool silent){
  volume=0;silent=false;
  if(sound_manager_get_tv_master_volume(out int now)!=0||sound_manager_get_tv_master_mute(out int off)!=0)return false;
  volume=Math.Clamp(now,0,100);silent=(off&255)!=0;return true;
 }
 [DllImport("libvconf.so.0")] static extern int vconf_get_bool(string key,out int value);
 static bool Ours{get{try{return sound_manager_get_speaker_selection(out int speaker)==0&&speaker==TvSpeakers&&!(vconf_get_bool("db/setting/accessibility/tts",out int spoken)==0&&spoken!=0);}catch{return false;}}}
 public static bool Available{get{try{return Directory.Exists("/usr/apps/org.tizen.volume-app")&&Read(out _,out _)&&sound_manager_get_speaker_selection(out _)==0;}catch{return false;}}}

 /** On the thread that draws, once the pictures are there. False: the keys cannot be heard, so Samsung's bar stays. */
 public static bool Start(string art){
  view=new MenuView(art,true,"sdu-volume",Left-Room,Top-Room,Width+Room*2,Height+Room*2);
  var stage=view.Stage;stage.Light=0;
  MenuView.Tint(view.Picture(stage,"volume-body",0,0,Width+Room*2,Height+Room*2),255,255,255,Screen.BodyShare);
  view.Picture(stage,"volume-light",Room,Room,Width,Height);
  view.Picture(stage,"volume-weave-dim",Room+14,Room+BandTop,30,BandHeight);
  woven=new Sheet(view.Evas,stage);view.Picture(woven,"volume-weave",Room+14,Room+BandTop,30,BandHeight);
  number=view.Line(stage,"0",Room+Width/2.0,Room+42,28,Tone.Cream,Width,false,Side.Middle);
  icon=view.Picture(stage,"volume-on",Room+15,Room+374,28,28);
  MuteMark.Prepare(art);
  new Thread(Listen){IsBackground=true}.Start();
  foreach(string key in new[]{Louder,Softer,Mute})if(Efl.elm_win_keygrab_set(view.Window,key,0,0,0,Shared)==0)return false;
  ready=true;Watch();return true;
 }
 public static bool Takes(string key)=>ready&&(key==Louder||key==Softer||key==Mute);
 public static void Down(string key){
  held=key;touched=Now;
  if(!covering)return;
  // Headphones or the voice guide since the last look: this press is shown by nobody, the next one by Samsung.
  if(!Ours){watched=0;Watch();Hide();return;}
  Open();
 }
 public static void Up(string key){if(key==held)held="";touched=Now;}

 /** Every second: is Samsung's bar still the one we asked, and is it still for us to show? */
 public static void Watch(){
  if(!ready)return;
  // Also turned off or on by something else than the remote.
  if(!shown&&Read(out _,out bool silent)){muted=silent;MuteMark.Show(covering&&silent);}
  if(watched!=0&&Now-watched<3000)return;watched=Now;
  SettingsMenu.Work(()=>{
   bool same=samsungs!=0&&Directory.Exists("/proc/"+samsungs);if(!same)samsungs=Find();
   bool wanted=samsungs!=0&&Ours;
   // Said again now and then: a program that was just starting may have missed it.
   if(wanted&&(!covering||!same||Now-asked>AgainMs)){Commands.Run("sh","-c",SaduVolumeApp.Hide);covering=true;asked=Now;}
   // The mark goes only once Samsung's bar is back: a command that stuck is given again.
   else if(!wanted&&(covering||File.Exists(SaduVolumeApp.Mark))){covering=false;GiveBack();}
  });
 }
 /** Samsung's bar shows itself again; the last thing this process does as well. */
 public static void GiveBack()=>Commands.Run("sh","-c",SaduVolumeApp.Show);
 static int Find(){
  foreach(string folder in Directory.GetDirectories("/proc"))if(int.TryParse(Path.GetFileName(folder),out int process))try{if(File.ReadAllText(folder+"/cmdline").StartsWith("/usr/apps/org.tizen.volume-app/bin/volume-app"))return process;}catch{}
  return 0;
 }

 /** The TV follows the key a moment later, and a held key turns on and on: looked at while the bar is there, never else. */
 static void Listen(){
  int last=-1;bool off=false;
  while(true){
   wake.WaitOne();last=-1;
   while(listening){
    try{if(Read(out int now,out bool silent)&&(now!=last||silent!=off)){last=now;off=silent;Efl.Post(()=>Say(now,silent));}}catch{}
    Thread.Sleep(25);
   }
  }
 }
 static void Say(int now,bool silent){
  if(level>=0&&(now!=level||silent!=muted))touched=Now;
  bool first=!shown||level<0;level=now;muted=silent;
  if(number.Text!=now.ToString())view.Write(number,now.ToString(),Room+Width/2.0,Room+42,Width,Side.Middle);
  MenuView.Paint(number,silent?Tone.Faint:Tone.Cream);view.Change(icon,silent?"volume-off":"volume-on");
  double from=drawn,to=silent?0:now/100.0;
  if(first)Weave(to);else Motion.Run("volume-band",.14,part=>Weave(from+(to-from)*part));
 }
 static void Weave(double part){drawn=part;double high=Math.Round(BandHeight*part);woven.Cut(Room+slide,Room+BandTop+BandHeight-high,Width,high);woven.Light=high>0?1:0;}
 static void Open(){
  if(!listening){listening=true;wake.Set();}
  if(shown)return;shown=true;MuteMark.Show(false);
  try{if(Read(out int now,out bool silent)){level=-1;Say(now,silent);}}catch{}
  Efl.evas_object_show(view.Window);Efl.efl_util_set_notification_window_level(view.Window,Topmost);
  double from=view.Stage.Light;Motion.Run("volume-stage",.16,part=>{view.Stage.Light=from+(1-from)*part;slide=-14*(1-view.Stage.Light);view.Stage.Shift(slide,0);woven.Shift(slide,0);Weave(drawn);});
  Efl.Every(.1,()=>{if(!shown)return false;if(held!=""&&Now-touched<20000||Now-touched<RestMs)return true;Hide();return false;});
 }
 static void Hide(){
  if(!shown)return;shown=false;listening=false;
  double from=view.Stage.Light;Motion.Run("volume-stage",.2,part=>view.Stage.Light=from*(1-part),()=>{if(shown)return;Efl.evas_object_hide(view.Window);MuteMark.Show(covering&&muted);});
 }
}
