using System;
using System.Text;

// A prayer begins, and he wants no voice with it, or a team of his scored (SaduGoals.cs): the same drop of glass in the corner as the other notices, over the
// film, for twenty seconds. It takes no key. With the adhan Home itself comes up (SaduPrayers.cs), and this one stands in
// when Home does not answer.
static class PrayerNotice {
 const int Room=36,Width=600,Height=148,Edge=60,Band=544;const double StaySeconds=20,GoalSeconds=12;
 static MenuView view;static Mark what,line,time,icon;static bool prayer=false;static Sheet woven;static bool shown=false;static int turn=0;static string art="",waiting="";
 public static bool Shown=>shown;
 /** The places at the corner, one under the other: which one this notice has, and the first that is free. */
 public static int Row{get;private set;}
 public static int Free(params int[] taken){int row=0;while(Array.IndexOf(taken,row)>=0)row++;return row;}
 /** The pictures are there: what the watcher said meanwhile is done now. */
 public static void Prepare(string folder){art=folder;if(waiting!=""){string word=waiting;waiting="";Hear(word);}}
 static string Open(string text)=>Encoding.UTF8.GetString(Convert.FromBase64String(text));
 /** On the thread that draws: "prayer <its name> <its hour>" or "goal <whose> <the score> <the minute>", the watcher's words. */
 public static void Hear(string word){
  var words=word.Split(' ');bool goal=words.Length==4&&words[0]=="goal";if(!goal&&(words.Length<3||words[0]!="prayer"))return;
  // A goal does not take the place of a prayer.
  if(goal&&shown&&prayer)return;
  if(art==""){waiting=word;return;}
  prayer=!goal;Show(Open(words[1]),goal?Open(words[2]):"",Open(words[goal?3:2]));
 }
 static void Draw(){
  view=new MenuView(art,SettingsMenu.RightToLeft,"sdu-prayer",1920-Edge-Width-Room,Edge-Room,Width+Room*2,Height+Room*2);var stage=view.Stage;stage.Light=0;double end=Room+Width-28;
  MenuView.Tint(view.Picture(stage,"away-body",0,0,Width+Room*2,Height+Room*2),255,255,255,Screen.BodyShare);view.Picture(stage,"away-light",Room,Room,Width,Height,0,false);
  view.Picture(stage,"tile",end-68,Room+22,68,68);icon=view.Picture(stage,"icon-prayer",end-52,Room+38,36,36);
  what=view.Line(stage,SettingsMenu.Say("ح","I"),end-88,Room+56,30,Tone.Cream,340,true);line=view.Line(stage," ",end-88,Room+80,22,Tone.Soft,340);time=view.Line(stage," ",Room+78,Room+56,32,Tone.Gold,150,false,Side.Middle);
  view.Picture(stage,"away-weave-dim",Room+28,Room+110,Band,20);woven=new Sheet(view.Evas,stage);view.Picture(woven,"away-weave",Room+28,Room+110,Band,20);
 }
 static void Show(string name,string score,string hour){
  if(view==null)Draw();
  int mine=++turn;bool two=score!="";view.Change(icon,prayer?"icon-prayer":"icon-trophy");view.Write(what,name,Room+Width-28-88,Room+(two?40:56),340);view.Write(line,two?score:" ",Room+Width-28-88,Room+80,340);view.Write(time,hour,Room+78,Room+56,150,Side.Middle);
  // The first place the others leave free.
  Row=Free(AwayNotice.Shown?0:-1,CameraNotice.Shown?CameraNotice.Row:-1);Efl.evas_object_move(view.Window,1920-Edge-Width-Room,Edge-Room+Row*(Height+24));
  shown=true;view.Cut(woven,Room+28,Room+110,Band,20);woven.Light=1;
  Efl.evas_object_show(view.Window);Efl.efl_util_set_notification_window_level(view.Window,VolumeBar.Topmost);
  double from=view.Stage.Light;Motion.Run("prayer",.3,part=>view.Stage.Light=from+(1-from)*part);
  SettingsMenu.Later(prayer?StaySeconds:GoalSeconds,()=>{if(mine==turn)Hide();});
 }
 static void Hide(){
  if(!shown)return;shown=false;turn++;
  double from=view.Stage.Light;Motion.Run("prayer",.3,part=>view.Stage.Light=from*(1-part),()=>{if(!shown)Efl.evas_object_hide(view.Window);});
 }
}
