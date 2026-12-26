using System;

// While the sound is off, a small drop of glass says so. It fades, and comes back at another height of the same edge,
// as Samsung's does: nothing stays long enough in one place to burn into the panel.
static class MuteMark {
 const int Room=36,Size=68,Left=25,Top=90,Bottom=922,FarEnough=200;const double StaySeconds=4,FadeSeconds=.5;
 static readonly Random chance=new();static MenuView view;static Mark icon,glass,light;static bool on=false;static int turn=0,at=-1000;
 public static void Prepare(string art){
  view=new MenuView(art,true,"sdu-mute",Left-Room,Top-Room,Size+Room*2,Size+Room*2);var stage=view.Stage;stage.Light=0;
  glass=view.Picture(stage,"mute-body",0,0,Size+Room*2,Size+Room*2);MenuView.Tint(glass,255,255,255,Screen.BodyShare);
  light=view.Picture(stage,"mute-light",Room,Room,Size,Size);icon=view.Picture(stage,"volume-off",Room+(Size-28)/2,Room+(Size-28)/2,28,28);
 }
 public static void Show(bool wanted){
  if(on==wanted)return;on=wanted;int mine=++turn;
  if(on){Come(mine);return;}
  double from=view.Stage.Light;Motion.Run("mute",.15,part=>view.Stage.Light=from*(1-part),()=>{if(mine==turn)Efl.evas_object_hide(view.Window);});
 }
 static void Come(int mine){
  int next;do next=chance.Next(Top,Bottom);while(Math.Abs(next-at)<FarEnough);at=next;
  Efl.evas_object_move(view.Window,Left-Room,at-Room);Efl.evas_object_show(view.Window);Efl.efl_util_set_notification_window_level(view.Window,VolumeBar.Topmost);
  // A drop that forms: glass first, the crossed loudspeaker a moment later.
  Motion.Time("mute",FadeSeconds,part=>{view.Stage.Light=Math.Min(1,part*1.8);glass.Grown=light.Grown=.6+.4*Motion.Spring(Math.Min(1,part*1.25));icon.Grown=.3+.7*Motion.Spring(Math.Clamp(part*1.4-.4,0,1));});
  SettingsMenu.Later(FadeSeconds+StaySeconds,()=>{if(mine==turn)Motion.Run("mute",FadeSeconds,part=>view.Stage.Light=1-part,()=>{if(mine!=turn)return;Efl.evas_object_hide(view.Window);Come(mine);});});
 }
}
