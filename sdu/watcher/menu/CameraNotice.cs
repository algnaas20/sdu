using System;
using System.IO;
using System.Text;

// A camera saw somebody: the same drop of glass in the corner as the notice of the hours (AwayNotice.cs), with the
// picture of that moment. OK opens the camera in SDU, Back sends the glass away, and by itself it goes after a few
// seconds. The film goes on, and every other key is the app's (CamNotice.java is the same on Android).
static class CameraNotice {
 const int Room=36,Width=600,Height=148,Edge=60,PictureWidth=196,PictureHeight=110,Exclusive=1024;const double StaySeconds=9,NotYetSeconds=.9;
 static readonly string[] Keys={"Return","XF86Back"};
 static MenuView view;static Mark what,when,icon,picture,mask;static Sheet still;static bool shown=false,taken=false;static int turn=0,camera=0;static string art="",waiting="",file="";
 /** The pictures are there: what the watcher said meanwhile is done now. */
 public static void Prepare(string folder){art=folder;if(waiting!=""){string word=waiting;waiting="";Hear(word);}}
 /** On the thread that draws: "camera 3 person <its name>", the watcher's words. */
 public static void Hear(string word){
  var words=word.Split(' ');if(words.Length<4||words[0]!="camera"||!int.TryParse(words[1],out int channel))return;
  if(art==""){waiting=word;return;}
  Show(channel,words[2],Encoding.UTF8.GetString(Convert.FromBase64String(words[3])));
 }
 static void Draw(){
  view=new MenuView(art,SettingsMenu.RightToLeft,"sdu-camera",1920-Edge-Width-Room,Edge-Room,Width+Room*2,Height+Room*2);var stage=view.Stage;stage.Light=0;double end=Room+Width-28;
  MenuView.Tint(view.Picture(stage,"away-body",0,0,Width+Room*2,Height+Room*2),255,255,255,Screen.BodyShare);view.Picture(stage,"away-light",Room,Room,Width,Height,0,false);
  view.Picture(stage,"tile",end-68,Room+40,68,68);icon=view.Picture(stage,"icon-person",end-52,Room+56,36,36);still=new Sheet(view.Evas,stage);still.Cut(0,0,Width+Room*2,Height+Room*2);
  // A shape with nothing behind it would be drawn itself.
  mask=view.Picture(still,"camera-mask",Room+20,Room+19,PictureWidth,PictureHeight);mask.Show(false);
  double room=Width-28-88-PictureWidth-34;
  // The letters decide the font of a heading: its own come later, and are of the same script.
  what=view.Line(stage,SettingsMenu.Say("ش","P"),end-88,Room+52,28,Tone.Cream,room,true);when=view.Line(stage," ",end-88,Room+94,21,Tone.Soft,room);
 }
 static void Show(int channel,string kind,string name){
  bool person=kind=="person",car=kind=="car";
  if(view==null)Draw();
  int mine=++turn;camera=channel;double end=Room+Width-28,room=Width-28-88-PictureWidth-34;
  view.Change(icon,person?"icon-person":car?"icon-car":"icon-camera");
  view.Write(what,SettingsMenu.Say(person?"شخص":car?"سيارة":"حركة",person?"Person":car?"Car":"Motion")+" · "+name,end-88,Room+52,room);
  view.Write(when,SettingsMenu.Say("الحين. OK يفتح الكاميرا","Now. OK opens the camera"),end-88,Room+94,room);
  Drop();
  // The first place the others leave free.
  Row=PrayerNotice.Free(AwayNotice.Shown?0:-1,PrayerNotice.Shown?PrayerNotice.Row:-1);Efl.evas_object_move(view.Window,1920-Edge-Width-Room,Edge-Room+Row*(Height+24));
  shown=true;Efl.evas_object_show(view.Window);Efl.efl_util_set_notification_window_level(view.Window,VolumeBar.Topmost);
  double from=view.Stage.Light;Motion.Run("camera",.3,part=>view.Stage.Light=from+(1-from)*part);
  // An OK that was already on its way belongs to the film; SDU's open menu keeps its keys.
  SettingsMenu.Later(NotYetSeconds,()=>{if(!shown||mine!=turn||taken||SettingsMenu.Showing)return;taken=true;foreach(string key in Keys)Efl.elm_win_keygrab_set(view.Window,key,0,0,0,Exclusive);});
  SettingsMenu.Later(StaySeconds,()=>{if(mine==turn)Hide();});
  SettingsMenu.Work(()=>{
   var jpeg=SaduService.Ask("cameras/still?channel="+channel,6000);if(jpeg==null||jpeg.Length<200)return;
   string next=Path.Combine(art,"camera-"+mine+".jpg");File.WriteAllBytes(next,jpeg);
   Efl.Post(()=>{
    if(file!="")try{File.Delete(file);}catch{}
    file=next;if(!shown||mine!=turn)return;
    still.Light=0;Drop();picture=view.Photo(mask,next);Motion.Run("camera-picture",.25,part=>still.Light=part);
   });
  });
 }
 public static bool Shown=>shown;public static int Row{get;private set;}
 static void Drop(){if(picture==null)return;mask.Show(false);picture.Delete();picture=null;}
 /** at once: the menu opens, or the key is meant for something else. */
 public static void Hide(){
  if(!shown)return;shown=false;turn++;
  // The key that sent it away is still down: the app behind gets the keys once it is up.
  SettingsMenu.Later(.5,()=>{if(!shown)GiveBack();});
  double from=view.Stage.Light;Motion.Run("camera",.2,part=>view.Stage.Light=from*(1-part),()=>{if(shown)return;Efl.evas_object_hide(view.Window);Drop();});
 }
 static void GiveBack(){if(!taken)return;taken=false;foreach(string key in Keys)Efl.elm_win_keygrab_unset(view.Window,key,0,0);}
 /** SDU's menu takes the same keys. */
 public static void Leave(){Hide();GiveBack();}
 /** True when the key was for the notice. */
 public static bool Takes(string key){
  if(!taken||Array.IndexOf(Keys,key)<0)return false;
  if(shown){int channel=camera;Hide();if(key=="Return")SettingsMenu.Work(()=>{
   Commands.Run("app_launcher","-s","DclHome001.Home");SaduService.Ask("cameras/open",3000,"{\"channel\":"+channel+"}");
  });}
  return true;
 }
}
