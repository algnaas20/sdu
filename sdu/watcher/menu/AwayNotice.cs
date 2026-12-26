using System;
using System.IO;

// "Still with us?": a small drop of glass in the corner that counts down before the TV is turned off, because nobody has
// touched the remote for hours (SaduAway.cs in the watcher decides, this only shows it). The woven band grows shorter
// with the time that is left. Any key sends it away, and that key does nothing else: the film goes on as it was.
static class AwayNotice {
 const int Room=36,Width=600,Height=148,Edge=60,Band=544;const int Exclusive=1024;
 static readonly string[] Keys={"Up","Down","Left","Right","Return","XF86Back"};
 static MenuView view;static Sheet woven;static Mark left;static bool shown=false,taken=false;static long until=0;static string waiting="";static string art="";static int turn=0;
 static long Now=>Environment.TickCount64;
 static bool Arabic=>SettingsMenu.RightToLeft;public static bool Shown=>shown;
 /** The pictures are there: what the watcher said meanwhile is done now. */
 public static void Prepare(string folder){art=folder;if(waiting!=""){string word=waiting;waiting="";Hear(word);}}
 /** On the thread that draws: "away 120" or "stay", the watcher's words. */
 public static void Hear(string word){
  if(art==""){waiting=word;return;}
  if(word.StartsWith("away ")&&int.TryParse(word.Substring(5),out int seconds))Show(seconds);else if(word=="stay")Hide();
 }
 static void Draw(){
  view=new MenuView(art,Arabic,"sdu-away",1920-Edge-Width-Room,Edge-Room,Width+Room*2,Height+Room*2);var stage=view.Stage;stage.Light=0;double end=Room+Width-28;
  MenuView.Tint(view.Picture(stage,"away-body",0,0,Width+Room*2,Height+Room*2),255,255,255,Screen.BodyShare);view.Picture(stage,"away-light",Room,Room,Width,Height,0,false);
  view.Picture(stage,"tile",end-68,Room+22,68,68);view.Picture(stage,"icon-sleep",end-52,Room+38,36,36);
  view.Line(stage,SettingsMenu.Say("للحين معنا؟","Still watching?"),end-88,Room+40,30,Tone.Cream,330,true);
  view.Line(stage,SettingsMenu.Say("الشاشة بتنطفي وترتاح. اضغط أي زر وكمّل","The TV is about to rest. Press any key"),end-88,Room+80,21,Tone.Soft,352);
  left=view.Line(stage,"0:00",Room+78,Room+58,42,Tone.Gold,130,false,Side.Middle);
  view.Picture(stage,"away-weave-dim",Room+28,Room+110,Band,20);woven=new Sheet(view.Evas,stage);view.Picture(woven,"away-weave",Room+28,Room+110,Band,20);
 }
 static void Show(int seconds){
  if(view==null)Draw();
  int mine=++turn;until=Now+seconds*1000;shown=true;Tell(seconds,1);
  if(!taken){taken=true;foreach(string key in Keys)Efl.elm_win_keygrab_set(view.Window,key,0,0,0,Exclusive);}
  Efl.evas_object_show(view.Window);Efl.efl_util_set_notification_window_level(view.Window,VolumeBar.Topmost);
  double from=view.Stage.Light;Motion.Run("away",.35,part=>view.Stage.Light=from+(1-from)*part);
  Efl.Every(.2,()=>{if(!shown||mine!=turn)return false;double rest=Math.Max(0,(until-Now)/1000.0);Tell((int)Math.Ceiling(rest),rest/seconds);
   // The watcher has gone silent: the keys are not kept from the app for good.
   if(Now-until>15000){Hide();return false;}return true;});
 }
 static void Tell(int seconds,double part){
  string text=seconds/60+":"+(seconds%60).ToString("00");if(left.Text!=text)view.Write(left,text,Room+78,Room+58,130,Side.Middle);
  double width=Math.Round(Band*part);view.Cut(woven,Room+28+Band-width,Room+110,width,20);woven.Light=width>0?1:0;
 }
 static void Hide(){
  if(!shown)return;shown=false;turn++;
  // The key that sent it away is still down: the app behind gets the keys once it is up.
  SettingsMenu.Later(.5,()=>{if(shown||!taken)return;taken=false;foreach(string key in Keys)Efl.elm_win_keygrab_unset(view.Window,key,0,0);});
  double from=view.Stage.Light;Motion.Run("away",.2,part=>view.Stage.Light=from*(1-part),()=>{if(!shown)Efl.evas_object_hide(view.Window);});
 }
 /** True when the key was only for the notice. */
 public static bool Takes(string key){if(!taken||Array.IndexOf(Keys,key)<0)return false;Hide();return true;}
}

// Samsung turns the TV off by itself after four hours without a key, with a notice of its own ("auto-power-off"). While
// ours is on, that one is moved to eight hours: the safety net behind it. What the owner had is kept and comes back.
static class AutoPowerOff {
 public const string Before="/opt/usr/share/sadu-home/auto-power-off-before";
 const string Id="auto-power-off";
 public static void Keep(Func<SettingsLibrary> library,bool ours){
  try{
   bool moved=File.Exists(Before);if(!ours&&!moved)return;
   var tv=library();var now=tv.Read(Id);if(now==null)return;
   if(ours&&now.Value is "4" or "6"){if(!moved)File.WriteAllText(Before,now.Value);tv.Set(Id,"8");}
   else if(!ours){string was=File.ReadAllText(Before).Trim();if(now.Value=="8"&&was is "4" or "6")tv.Set(Id,was);File.Delete(Before);}
  }catch(Exception error){Console.Error.WriteLine(error.ToString());}
 }
}
