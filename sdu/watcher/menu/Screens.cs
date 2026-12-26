using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

/** One place the focus can stand on. */
public sealed class Stop {
 public double X,Y,Width,Height;public string Ring="row",Id="",Why="";public Sheet Sheet;
 public Action Press;
 /** -1 the left arrow, 1 the right one; true when it did something here. */
 public Func<int,int,bool> Turn;
}
public abstract class Screen {
 protected static MenuView View=>SettingsMenu.View;protected static SettingsLibrary Library=>SettingsMenu.Library;
 protected readonly List<Stop> Stops=new();protected Stop At;
 protected Sheet Frame,Body,Over;Mark ring;Sheet bubble;string bubbleFor="";int asked=0;
 public virtual int RestMs=>60000;
 protected abstract void Draw();
 /** Reads the values again; called every second while it is on top. */
 public virtual void Look(){}
 public abstract void Step(int across,int down,int times);
 public virtual void Enter()=>At?.Press?.Invoke();
 /** 1 further in, -1 back again, 0 out of nothing. */
 public void Arrive(int way){
  bool first=Frame==null;
  if(first){Frame=new Sheet(View.Evas,View.Stage);Frame.Cut(0,0,MenuView.Width,MenuView.Height);Body=new Sheet(View.Evas,Frame);Body.Cut(0,0,MenuView.Width,MenuView.Height);Over=new Sheet(View.Evas,Frame);Over.Cut(0,0,MenuView.Width,MenuView.Height);Draw();}
  Frame.Light=1;
  if(way==0){Frame.Shift(0,0);Bloom();return;}
  // Further in comes from the side the arrow points to, back again from the other.
  double from=(View.Onward=="arrow-left"?-1:1)*way*54;
  Motion.Time("arrive",.24,part=>{if(!Alive)return;Frame.Light=Math.Min(1,part*2.2);Glide(from*(1-Motion.Out(part)));});
  Look();
 }
 /** How far what lies on the panel is still from its place. */
 protected double Aside;
 protected virtual void Glide(double aside){Aside=aside;Body.Shift(aside,Body.OffsetY);Over.Shift(aside,Over.OffsetY);}
 /** The first moment of the menu. */
 protected virtual void Bloom(){}
 /** Something lies over it; it waits as it is. */
 public void Rest(){HideBubble();var frame=Frame;if(frame!=null)frame.Light=0;}
 public virtual void Leave(){HideBubble();Motion.Stop("ring"+GetHashCode());Motion.Stop("swell"+GetHashCode());Motion.Stop("dip"+GetHashCode());Motion.Stop("scroll"+GetHashCode());Over?.Delete();Body?.Delete();Frame?.Delete();Frame=Body=Over=null;ring=null;Stops.Clear();At=null;}
 protected bool Alive=>Frame!=null;

 // The mark of the remote: a ring of light that goes from place to place, and the lit ground under the words.
 (double X,double Y,double Width,double Height) stand;string ringKind="";
 static int Corner(string ring)=>16+ring switch{"round"=>46,"tab"=>34,"pill"=>29,"dot"=>26,_=>22};
 protected virtual (double X,double Y) Offset(Stop stop)=>(0,0);
 protected void Focus(Stop stop,bool jump=false){
  if(stop==null||!Alive)return;
  bool same=At==stop;At=stop;var (dx,dy)=Offset(stop);var goal=(X:stop.X+dx,Y:stop.Y+dy,stop.Width,stop.Height);
  if(ring==null||ringKind!=stop.Ring){
   ring?.Delete();ringKind=stop.Ring;ring=View.Picture(Over,"ring-"+ringKind,0,0,104,104,Corner(ringKind),false);jump|=stand.Width==0;
  }
  var from=stand;
  void Put(double part){
   if(ring==null)return;
   stand=(from.X+(goal.X-from.X)*part,from.Y+(goal.Y-from.Y)*part,from.Width+(goal.Width-from.Width)*part,from.Height+(goal.Height-from.Height)*part);
   var place=View.Mirror(stand);const double room=16;ring.Resize(place.Width+room*2,place.Height+room*2);ring.MoveTo(place.X-room,place.Y-room);
  }
  if(jump)Put(1);else Motion.Run("ring"+GetHashCode(),.16,Put);
  if(!same||jump)Landed(stop);
 }
 /** What swells while the remote stands on a stop: its icon. */
 protected virtual IEnumerable<Mark> Swelling(Stop stop)=>Array.Empty<Mark>();
 protected const double Swollen=1.16;Mark[] swollen=Array.Empty<Mark>();
 protected void Swell(Stop stop,bool jump){
  var before=swollen;var now=swollen=Swelling(stop).ToArray();if(before.Length+now.Length==0)return;
  before=before.Where(mark=>!now.Contains(mark)&&mark.Sheet.Marks.Contains(mark)).ToArray();
  if(jump){foreach(var mark in before)mark.Grown=1;foreach(var mark in now)mark.Grown=Swollen;return;}
  var from=now.Select(mark=>mark.Grown).ToArray();var back=before.Select(mark=>mark.Grown).ToArray();
  Motion.Time("swell"+GetHashCode(),.3,part=>{
   if(!Alive)return;
   for(int index=0;index<now.Length;index++)now[index].Grown=from[index]+(Swollen-from[index])*Motion.Spring(part);
   for(int index=0;index<before.Length;index++)before[index].Grown=back[index]+(1-back[index])*Motion.Out(part);
  });
 }
 /** Pressed: it gives way for a moment. */
 protected void Dip(params Mark[] marks){
  if(marks.Length==0)return;var rest=marks.Select(mark=>swollen.Contains(mark)?Swollen:1).ToArray();Motion.Stop("swell"+GetHashCode());
  Motion.Time("dip"+GetHashCode(),.26,part=>{if(!Alive)return;for(int index=0;index<marks.Length;index++)marks[index].Grown=rest[index]*(1-.18*Motion.Swing(Math.Min(1,part*1.6))+.05*Motion.Swing(Math.Max(0,part*1.6-.6)));},()=>{if(Alive)for(int index=0;index<marks.Length;index++)marks[index].Grown=swollen.Contains(marks[index])?Swollen:1;});
 }
 protected virtual void Landed(Stop stop){
  Swell(stop,false);HideBubble();int mine=++asked;
  if(stop.Id==""&&stop.Why=="")return;
  SettingsMenu.Later(.45,()=>{if(mine!=asked||!SettingsMenu.Top(this)||At!=stop)return;if(stop.Why!=""){ShowBubble(stop,stop.Why);return;}
   SettingsMenu.Work(()=>{string help=Library.Help(stop.Id);Efl.Post(()=>{if(mine==asked&&SettingsMenu.Top(this)&&At==stop&&help!="")ShowBubble(stop,help);});});});
 }
 /** Why it cannot be changed now, in the TV's own words. */
 protected void Refuse(Stop stop){
  int mine=++asked;SettingsMenu.Work(()=>{string why=Library.WhyNot(stop.Id);if(why=="")why=SettingsMenu.Say("غير متاح الحين مع اللي معروض على الشاشة.","Not available with what is on the screen now.");Efl.Post(()=>{if(mine==asked&&SettingsMenu.Top(this))ShowBubble(stop,why);});});
 }
 protected void HideBubble(){asked++;bubble?.Delete();bubble=null;bubbleFor="";}
 /** Left end of the panel, where the bubble with the explanation starts. */
 protected abstract double Edge{get;}
 void ShowBubble(Stop stop,string text){
  if(bubbleFor==text)return;bubble?.Delete();bubbleFor=text;bubble=new Sheet(View.Evas,Frame);bubble.Cut(0,0,MenuView.Width,MenuView.Height);
  const double width=344;double x=Edge-14-width;
  var back=View.Picture(bubble,"bubble",x,0,width,100,30);MenuView.Tint(back,255,255,255,.9);
  var words=View.Paragraph(bubble,text,x+24,0,width-48,23);double height=words.Height+40;
  double y=Math.Clamp(stop.Y+Offset(stop).Y+stop.Height/2-height/2,8,MenuView.Height-height-8);
  back.Resize(width,height);back.MoveTo(back.X,y);words.MoveTo(words.X,y+20);
  var mine=bubble;Motion.Run("bubble",.14,part=>{if(bubble==mine)mine.Light=part;});
 }
 /** Glass of the panel: its brown body, let through as much as the owner likes, and the light on its edge. */
 protected void Panel(string kind,double x,double y,double width,double height){
  var body=View.Picture(Frame,kind+"-body",x-36,y-36,width+72,height+72);MenuView.Tint(body,255,255,255,BodyShare);
  View.Picture(Frame,kind+"-light",x,y,width,height);
 }
 internal static double BodyShare{get{try{int clear=int.Parse(File.ReadAllText("/opt/usr/share/sadu-home/glass-clarity").Trim());return Math.Clamp(1.17-clear*.0045,.6,1);}catch{return .9;}}}
 protected static Stop Nearest(IEnumerable<Stop> stops,double x)=>stops.OrderBy(stop=>Math.Abs(stop.X+stop.Width/2-x)).FirstOrDefault();

 /**
  * The first question to each part of the TV loads that part (up to half a second); what the first panel shows is asked
  * before he presses the key for the first time. The rest is loaded when he goes there: together it is a third more memory.
  */
 public static void Warm(){var first=QuickScreen.Ask(Library);Efl.Post(()=>QuickScreen.Keep(first));foreach(string id in new[]{"mainmenu","picture"})ListScreen.Keep(id,Library.Page(id));}
}

/** The first panel: sixteen round buttons on three pages, where Samsung has them. */
public sealed class QuickScreen:Screen {
 const double PanelX=492,PanelY=162,PanelWidth=420,PanelHeight=566;
 sealed class Tile{public string Icon="",Id="",Label="";public Action<QuickScreen,Tile> Press;public Setting Setting;public List<(string Value,string Name)> Options=new();}
 static void Cycle(QuickScreen screen,Tile tile){
  if(tile.Setting==null)return;if(!tile.Setting.Enabled){screen.Refuse(screen.At);return;}
  int at=tile.Options.FindIndex(option=>option.Value==tile.Setting.Value);if(tile.Options.Count<2)return;
  var next=tile.Options[(at+1)%tile.Options.Count];tile.Setting.Value=next.Value;tile.Setting.Shown=next.Name;screen.Repaint();screen.Pressed();screen.writing++;
  SettingsMenu.Set(tile.Id,next.Value,()=>{if(--screen.writing==0)screen.Look();});
 }
 static void Page(QuickScreen screen,Tile tile){if(tile.Setting!=null&&!tile.Setting.Enabled){screen.Refuse(screen.At);return;}SettingsMenu.Go(new ListScreen(tile.Id));}
 static Tile[] Tiles()=>new[]{
  new Tile{Icon="settings",Label=SettingsMenu.Say("كل الإعدادات","All settings"),Press=(_,_)=>SettingsMenu.Go(new ListScreen("mainmenu"))},
  new Tile{Icon="picturemode",Id="picturemode",Press=Cycle},
  new Tile{Icon="game",Id="game-mode-setting-game-mode-auto",Press=Cycle},
  new Tile{Icon=Wired?"lan":"connection",Id="network",Press=Page},
  new Tile{Icon="brightness",Id="brightness",Press=(_,tile)=>SettingsMenu.Go(new ListScreen("quick-brightness",new[]{"brightness","contrast","min-backlight","brightness-optimization"},tile.Label))},
  new Tile{Icon="ai",Id="intelligent-mode",Press=Cycle},
  new Tile{Icon="soundmode",Id="sound-mode",Press=Cycle},
  new Tile{Icon="sleep",Id="sleeptimer",Press=Cycle},
  new Tile{Icon="multiview",Label="Multi View",Press=(_,_)=>SettingsMenu.Launch("com.samsung.tv.multiscreen")},
  new Tile{Icon="bluetooth",Id="add-bluetooth-keyboard",Press=(_,_)=>SettingsMenu.SamsungPage("add-bluetooth-keyboard")},
  new Tile{Icon="soundoutput",Id="soundoutput",Press=(_,tile)=>SettingsMenu.Go(new ChoiceScreen(tile.Id,tile.Label))},
  new Tile{Icon="captions",Id="subtitle-setting",Press=Cycle},
  new Tile{Icon="audiolanguage",Id="audio-language-dvb-entry",Press=Page},
  new Tile{Icon="original",Label=SettingsMenu.Say("قائمة سامسونج","Samsung's menu"),Press=(_,_)=>SettingsMenu.Launch("com.samsung.tv.quicklaunch")},
  new Tile{Icon="energy",Id="energy-saving-solution",Press=Cycle},
  new Tile{Icon="support",Id="support",Press=Page},
 };
 static bool Wired{get{try{return File.ReadAllText("/sys/class/net/eth0/carrier").Trim()=="1";}catch{return false;}}}
 public static IEnumerable<string> Asked=>Tiles().Select(tile=>tile.Id).Where(id=>id!="");
 public sealed class Answers{public readonly Dictionary<string,(Setting Setting,List<(string,string)> Options)> Tiles=new();}
 /** What the panel shows, read in one go on the library's thread. */
 public static Answers Ask(SettingsLibrary library){
  var answers=new Answers();
  foreach(var tile in Tiles())if(tile.Id!=""){var setting=library.Read(tile.Id);answers.Tiles[tile.Id]=(setting,setting!=null&&tile.Press==Cycle?library.Options(tile.Id):new());}
  return answers;
 }
 /** For the next time it opens, which is at once: nothing is asked before it is on the screen. */
 public static void Keep(Answers answers){foreach(var pair in answers.Tiles)kept[pair.Key]=pair.Value;}
 static readonly Dictionary<string,(Setting Setting,List<(string,string)> Options)> kept=new();

 readonly Tile[] tiles=Tiles();int page=0;int Pages=>(tiles.Length+5)/6;
 /** What each button of the page is drawn with: its glass, its icon, the dots and the words. */
 readonly List<(Mark Glass,Mark Icon,List<Mark> Words)> looks=new();
 protected override IEnumerable<Mark> Swelling(Stop stop){int index=Stops.IndexOf(stop);return index>=0&&index<looks.Count?new[]{looks[index].Icon}:Array.Empty<Mark>();}
 void Pressed(){int index=Stops.IndexOf(At);if(index>=0&&index<looks.Count)Dip(looks[index].Glass,looks[index].Icon);}
 /** The buttons come up one after the other, once, when the menu opens. */
 protected override void Bloom(){
  Motion.Time("bloom",.46,part=>{
   if(!Alive)return;
   for(int index=0;index<looks.Count;index++){double own=Motion.Turn(part,index,looks.Count,.72),size=.45+.55*Motion.Spring(own);looks[index].Glass.Grown=size;looks[index].Icon.Grown=size*(Stops.IndexOf(At)==index?Swollen:1);foreach(var mark in looks[index].Words)mark.Show(own>.45);}
  });
 }
 readonly List<Mark> dots=new();readonly List<Stop> tabStops=new();Mark label;
 public override int RestMs=>20000;
 protected override double Edge=>PanelX;
 protected override void Draw(){
  Panel("quick",PanelX,PanelY,PanelWidth,PanelHeight);View.Cut(Body,PanelX+6,PanelY+6,PanelWidth-12,PanelHeight-12);
  foreach(var tile in tiles)if(tile.Id!=""&&kept.TryGetValue(tile.Id,out var known)){tile.Setting=known.Setting;tile.Options=known.Options;}
  for(int index=0;index<Pages;index++)dots.Add(View.Picture(Frame,"dot-off",PanelX+PanelWidth/2-5+(Pages-1)*9-index*18,PanelY+PanelHeight-26,10,10));
  // The row below: numbers, and this panel.
  foreach(var (icon,x,press) in new (string,double,Action)[]{("numbers",844,()=>SettingsMenu.Go(new NumbersScreen())),("settings",763,()=>{})}){
   View.Picture(Frame,"tab",x,740,68,68);var mark=View.Picture(Frame,"icon-"+icon,x+18,758,32,32);if(icon=="settings")MenuView.Tint(mark,255,214,158,1);
   tabStops.Add(new Stop{X=x,Y=740,Width=68,Height=68,Ring="tab",Press=press});
  }
  label=MenuView.Shade(View.Line(Frame,SettingsMenu.Say("الإعدادات","Settings"),797,826,21,Tone.Cream,220,false,Side.Middle));
  Turn(0,true);
 }
 static double Column(int index)=>index%2==0?1732-930:1532-930;
 static double Row(int index)=>476-234+index%6/2*168;
 void Turn(int to,bool jump){
  bool onward=to>page;page=to;
  if(!jump){double from=(View.Onward=="arrow-left"?-1:1)*(onward?1:-1)*70;Motion.Stop("bloom");Motion.Time("page",.26,part=>{if(!Alive)return;Body.Light=Math.Min(1,part*2);Body.Shift(from*(1-Motion.Out(part)),0);});}
  Repaint();for(int index=0;index<dots.Count;index++)View.Change(dots[index],index==page?"dot-on":"dot-off");
  if(jump)Focus(Stops[0],true);
 }
 /** Buttons of the page with what they stand on now. */
 void Repaint(){
  if(!Alive)return;int focused=Stops.IndexOf(At);Motion.Stop("dip"+GetHashCode());Body.Clear();Stops.Clear();looks.Clear();
  for(int index=page*6;index<Math.Min(tiles.Length,page*6+6);index++){
   var tile=tiles[index];double x=Column(index),y=Row(index);bool there=tile.Id==""||tile.Setting!=null,can=there&&(tile.Setting?.Enabled??true);
   var setting=tile.Setting;bool lit=can&&setting!=null&&(setting.Kind==SettingKind.Switch||tile.Id=="sleeptimer"||tile.Icon=="game")&&setting.Value!="0"&&setting.Value!="";
   var glass=View.Picture(Body,lit?"tile-on":"tile",x-42,y-42,84,84);var rest=new List<Mark>();bool several=tile.Press==Cycle&&tile.Options.Count>1&&tile.Options.Count<8;
   var icon=View.Picture(Body,"icon-"+tile.Icon,x-20,y-20-(several?5:0),40,40);MenuView.Tint(icon,255,255,255,can?1:.4);if(lit)MenuView.Tint(icon,60,28,18,1);
   if(several){int at=tile.Options.FindIndex(option=>option.Value==setting?.Value);for(int dot=0;dot<tile.Options.Count;dot++){var mark=View.Picture(Body,dot==at?"dot-on":"dot-off",x+(tile.Options.Count-1)*4.5-dot*9-3,y+24,6,6);rest.Add(mark);if(lit)MenuView.Tint(mark,dot==at?42:90,dot==at?21:50,dot==at?16:34,1);}}
   string name=tile.Label!=""?tile.Label:tile.Label=setting?.Name??"";
   if(tile.Id=="network")name=Wired?"LAN":name;
   rest.Add(View.Line(Body,name,x,y+67,23,can?Tone.Cream:Tone.Faint,196,false,Side.Middle));looks.Add((glass,icon,rest));
   Stops.Add(new Stop{X=x-46,Y=y-46,Width=92,Height=92,Ring="round",Id=tile.Id,Press=()=>{Pressed();tile.Press(this,tile);}});
  }
  if(focused>=0){At=Stops[Math.Min(focused,Stops.Count-1)];Value();Swell(At,true);}
 }
 Mark value;
 /** What it is set to, under the name, for the button the remote stands on. */
 void Value(){
  if(value!=null){if(Body.Marks.Contains(value))value.Delete();value=null;}
  int index=Stops.IndexOf(At);if(index<0)return;var tile=tiles[page*6+index];string shown=tile.Setting?.Shown??"";
  if(tile.Id=="brightness"&&tile.Setting!=null)shown=tile.Setting.Value+"/"+tile.Setting.Max;
  if(tile.Setting?.Kind==SettingKind.Page)shown="";
  if(shown!="")value=View.Line(Body,shown,Column(index),Row(index)+101,20,Tone.Gold,196,false,Side.Middle);
 }
 protected override void Landed(Stop stop){Swell(stop,false);HideBubble();Value();View.Write(label,stop==(tabStops.Count>0?tabStops[0]:null)?SettingsMenu.Say("لوحة الأرقام","Numbers"):SettingsMenu.Say("الإعدادات","Settings"),stop==tabStops[0]?878:797,826,220,Side.Middle);}
 public override void Step(int across,int down,int times){
  if(At==null)return;int index=Stops.IndexOf(At),tab=tabStops.IndexOf(At);
  // Further on is to the left in Arabic.
  int on=SettingsMenu.View.Onward=="arrow-left"?-across:across;
  if(index>=0){
   if(on!=0){
    int next=index+on;
    if(on>0&&index%2==0&&next<Stops.Count)Focus(Stops[next]);
    else if(on<0&&index%2==1)Focus(Stops[next]);
    else if(on>0&&page<Pages-1&&times==0){int row=index/2*2;Turn(page+1,false);Focus(Stops[Math.Min(row,Stops.Count-1)]);}
    else if(on<0&&page>0&&times==0){int row=index/2*2+1;Turn(page-1,false);Focus(Stops[row]);}
   }else if(down<0){if(index>=2)Focus(Stops[index-2]);}
   else if(down>0){if(index+2<Stops.Count)Focus(Stops[index+2]);else if(index/2<(Stops.Count-1)/2)Focus(Stops[^1]);else Focus(tabStops[1]);}
  }
  else if(tab>=0){if(down<0)Focus(Nearest(Stops.Skip((Stops.Count-1)/2*2),At.X+34));else if(tab+on>=0&&tab+on<tabStops.Count&&on!=0)Focus(tabStops[tab+on]);}
 }
 bool looking=false;int writing=0;
 public override void Look(){
  if(looking||writing>0||!Alive)return;looking=true;
  SettingsMenu.Work(()=>{
   var read=Ask(Library);
   Efl.Post(()=>{
    // Read before his last press: it would jump back under his thumb.
    looking=false;if(writing>0)return;bool changed=false;Keep(read);
    foreach(var tile in tiles)if(tile.Id!=""){var (setting,options)=read.Tiles[tile.Id];if(setting==null?tile.Setting!=null:!setting.Same(tile.Setting)||options.Count!=tile.Options.Count){tile.Setting=setting;tile.Options=options;changed=true;}}
    if(!Alive)return;if(changed)Repaint();
   });
  });
 }
 public override void Leave(){base.Leave();dots.Clear();looks.Clear();tabStops.Clear();value=label=null;}
}

/** The tall panel: a title, the weave, and a list that glides under them. */
public abstract class TallScreen:Screen {
 protected const double PanelX=388,PanelY=18,PanelWidth=525,PanelHeight=704,ListTop=134,ListHeight=574,CardX=PanelX+24,CardWidth=PanelWidth-48,TextX=CardX+CardWidth-24,EndX=CardX+22;
 protected override double Edge=>PanelX;protected double Tall;double scroll=0;protected Mark ground;Mark thumb;
 protected void Head(string title,bool root){
  Panel("list",PanelX,PanelY,PanelWidth,PanelHeight);double x=PanelX+PanelWidth-28;
  if(!root){View.Picture(Frame,"back",x-52,PanelY+22,52,52);View.Picture(Frame,View.Backward,x-40,PanelY+34,28,28);x-=68;}
  View.Line(Frame,title,x,PanelY+47,root?35:30,Tone.Cream,x-PanelX-40,true);
  View.Picture(Frame,"weave",PanelX+(PanelWidth-440)/2,PanelY+82,440,24);
  View.Cut(Body,PanelX+6,ListTop,PanelWidth-12,ListHeight);
  // The first thing on the sheet, so that it lies under all words.
  ground=View.Picture(Body,"plate",0,0,100,60,24,false);ground.Show(false);
 }
 protected override (double X,double Y) Offset(Stop stop)=>(0,ListTop+6-scroll);
 (double X,double Y,double Width,double Height) lies;
 /** Brings the row into view, then sends the ring to where it will be. */
 protected void Stand(Stop stop,bool jump=false){
  double room=stop==Stops[^1]?14:stop==Stops[0]?200:70,top=stop.Y-room,end=stop.Y+stop.Height+room,most=Math.Max(0,Tall-ListHeight+12);
  double goal=Math.Clamp(top<scroll?top:end>scroll+ListHeight-12?end-ListHeight+12:scroll,0,most),from=-Body.OffsetY+ListTop+6;scroll=goal;
  void Roll(double part){if(!Alive)return;double now=from+(goal-from)*part;Body.Shift(Aside,ListTop+6-now);if(thumb!=null&&most>0)thumb.MoveTo(thumb.X,ListTop+10+(ListHeight-20-thumb.Height)*now/most);}
  if(jump||from==goal){Motion.Stop("scroll"+GetHashCode());Roll(1);}else Motion.Run("scroll"+GetHashCode(),.16,Roll);
  var place=View.Mirror((stop.X,stop.Y,stop.Width,stop.Height));var was=lies;ground.Show(true);
  void Lay(double part){if(!Alive)return;lies=(place.X,was.Y+(place.Y-was.Y)*part,place.Width,was.Height+(place.Height-was.Height)*part);ground.Resize(lies.Width,lies.Height);ground.MoveTo(lies.X,lies.Y);}
  if(jump||was.Width==0)Lay(1);else Motion.Run("ground"+GetHashCode(),.16,Lay);
  Focus(stop,jump);
 }
 /** A figure comes in from where it was called: from below for more, from above for less. */
 protected void Roll(Mark figure,int down){double rest=figure.Y;Motion.Run("figure",.16,part=>{if(Alive)figure.MoveTo(figure.X,rest-down*22*(1-part));});}
 protected void Thumb(){thumb?.Delete();thumb=null;if(Tall>ListHeight-12)thumb=View.Picture(Over,"thumb",PanelX+11,ListTop+10,6,Math.Max(40,(ListHeight-20)*ListHeight/Tall),3);}
 public override void Step(int across,int down,int times){
  if(At==null)return;
  if(across!=0){if(At.Turn!=null&&At.Turn(across,times))return;if(times>0)return;bool on=(across<0)==(View.Onward=="arrow-left");if(on){if(At.Turn==null&&At.Ring=="row"&&Opens(At))At.Press?.Invoke();}else SettingsMenu.Back();return;}
  int next=Stops.IndexOf(At)+down;if(next>=0&&next<Stops.Count)Stand(Stops[next]);
 }
 protected virtual bool Opens(Stop stop)=>false;
 public override void Leave(){Motion.Stop("ground"+GetHashCode());base.Leave();thumb=ground=null;}
}

public sealed class ListScreen:TallScreen {
 static readonly Dictionary<string,List<List<Setting>>> kept=new();
 public static void Keep(string id,List<List<Setting>> page){lock(kept)kept[id]=page;}
 static readonly string[] Categories={"picture","sound","connection","smartfeature","system","support"};
 readonly string id,given;readonly string[] only;List<List<Setting>> groups=new();
 sealed class Row{public Setting Setting;public Stop Stop;public double Y,Height;public readonly List<Mark> Marks=new();public double Value,Drawn;public Mark Icon,Lit,Knob,Dark;}
 readonly List<Row> rows=new();
 public ListScreen(string id,string[] only=null,string title=""){this.id=id;this.only=only;given=title;}
 bool Root=>id=="mainmenu";
 List<List<Setting>> Ask()=>only==null?Library.Page(id):only.Select(Library.Read).Where(setting=>setting!=null).Select(setting=>new List<Setting>{setting}).ToList();
 protected override void Draw(){
  string title;lock(kept){kept.TryGetValue(id,out var known);if(known!=null)groups=known;kept.TryGetValue("#"+id,out var name);title=name?[0][0].Name??given;}
  if(title==""&&Root)title=SettingsMenu.Say("الإعدادات","Settings");
  Head(title,Root);Lay("",true);Look();
 }
 static double HeightOf(Setting setting)=>setting.Kind switch{SettingKind.Slider=>118,SettingKind.Switch or SettingKind.Page when setting.Shown==""||setting.Kind==SettingKind.Switch=>84,_=>setting.Shown==""?84:112};
 void Lay(string focus,bool jump){
  foreach(var mark in Body.Marks.Skip(1).ToArray())mark.Delete();rows.Clear();Stops.Clear();double y=0;Motion.Stop("switch"+GetHashCode());
  foreach(var group in groups){
   if(!Root){double tall=group.Sum(HeightOf);View.Picture(Body,"card",CardX,y,CardWidth,tall,25);}
   foreach(var setting in group){
    var row=new Row{Setting=setting,Y=y,Height=Root?80:HeightOf(setting)};if(Root)row.Setting.Shown="";
    row.Stop=new Stop{X=CardX,Y=y,Width=CardWidth,Height=row.Height,Id=setting.Id,Sheet=Body,Press=()=>Press(row)};
    if(setting.Kind==SettingKind.Slider)row.Stop.Turn=(across,times)=>Slide(row,across,times);
    if(!Root&&setting!=group[0])View.Picture(Body,"line",CardX+18,y,CardWidth-36,2);
    Paint(row);rows.Add(row);Stops.Add(row.Stop);y+=row.Height;
   }
   if(!Root)y+=16;
  }
  if(Root&&groups.Count>0){
   // The account and the search stay on Samsung's own page.
   var stop=new Stop{X=CardX,Y=y,Width=CardWidth,Height=80,Press=()=>SettingsMenu.Launch("org.tizen.menu","type","menuitem","menuitem","mainmenu")};
   account=Icon("account",y);accountStop=stop;View.Line(Body,SettingsMenu.Say("حساب Samsung والبحث","Samsung account and search"),TextX-62,y+40,26,Tone.Cream,310);View.Picture(Body,"arrow-away",EndX,y+27,26,26);Stops.Add(stop);y+=96;
  }
  Tall=y-16;Thumb();if(Stops.Count==0){At=null;ground.Show(false);return;}
  Stand(Stops.FirstOrDefault(stop=>stop.Id!=""&&stop.Id==focus)??Stops[0],jump);
 }
 Mark account;Stop accountStop;
 Mark Icon(string name,double y){View.Picture(Body,"back",TextX-46,y+14,52,52);return View.Picture(Body,"icon-"+name,TextX-36,y+24,32,32);}
 protected override IEnumerable<Mark> Swelling(Stop stop){
  var row=rows.Find(one=>one.Stop==stop);var mark=stop!=null&&stop==accountStop?account:row?.Icon??(row?.Setting.Kind==SettingKind.Slider?row.Marks[3]:null);
  return mark==null?Array.Empty<Mark>():new[]{mark};
 }
 void Paint(Row row){
  foreach(var mark in row.Marks)mark.Delete();row.Marks.Clear();var setting=row.Setting;double middle=row.Y+row.Height/2;var tone=setting.Enabled?Tone.Cream:Tone.Faint;var soft=setting.Enabled?Tone.Soft:Tone.Faint;
  void Add(Mark mark)=>row.Marks.Add(mark);
  if(Root){if(Categories.Contains(setting.Id))row.Icon??=Icon(setting.Id,row.Y);Add(View.Line(Body,setting.Name,TextX-62,middle,27,tone,310));Add(View.Picture(Body,View.Onward,EndX,middle-14,28,28));return;}
  if(setting.Kind==SettingKind.Slider){
   Add(View.Line(Body,setting.Name,TextX,row.Y+38,26,tone,CardWidth-60));row.Value=double.TryParse(setting.Value,System.Globalization.NumberStyles.Any,System.Globalization.CultureInfo.InvariantCulture,out double now)?now:setting.Min;
   Add(View.Picture(Body,"track",Bar(0),row.Y+80,BarLength,8,3,false));Add(View.Picture(Body,"fill",Bar(0),row.Y+80,8,8,3,false));Add(View.Picture(Body,"knob",Bar(0),row.Y+66,36,36,0,false));if(row.Stop==At)row.Marks[3].Grown=Swollen;
   Add(View.Line(Body,setting.Shown,EndX,row.Y+84,24,setting.Enabled?Tone.Gold:Tone.Faint,90,false,Side.Left));Measure(row,true);
   if(!setting.Enabled)for(int part=1;part<4;part++)MenuView.Tint(row.Marks[part],255,255,255,.35);return;
  }
  bool two=row.Height>100;double room=CardWidth-46-(setting.Kind==SettingKind.Switch?92:46);
  Add(View.Line(Body,setting.Name,TextX,two?row.Y+39:middle,26,tone,room));if(two)Add(View.Line(Body,setting.Shown,TextX,row.Y+77,22,setting.Enabled?Tone.Gold:Tone.Faint,room));
  if(setting.Kind==SettingKind.Switch){
   Add(View.Picture(Body,"switch-track",EndX,middle-20,72,40));Add(row.Lit=View.Picture(Body,"switch-lit",EndX,middle-20,72,40));
   var place=View.Mirror((EndX,0,72,0));row.Knob=View.Picture(Body,"switch-knob",place.X+3,middle-17,34,34,0,false);row.Dark=View.Picture(Body,"switch-knob-lit",place.X+3,middle-17,34,34,0,false);Add(row.Knob);Add(row.Dark);Stand(row,setting.On?1:0);
  }
  else if(setting.Kind!=SettingKind.Facts){var arrow=View.Picture(Body,setting.Kind==SettingKind.Away?"arrow-away":View.Onward,EndX,middle-14,28,28);if(!setting.Enabled)MenuView.Tint(arrow,255,255,255,.35);Add(arrow);}
 }
 /** The switch on its way: the knob glides, the light comes up under it, and the knob turns dark on the light. */
 void Stand(Row row,double part){
  row.Drawn=part;double seen=row.Setting.Enabled?1:.4,light=Math.Clamp(part,0,1);var place=View.Mirror((EndX,0,72,0));
  // Switched on it lies at the right in every language, as in the TV's own.
  row.Knob.MoveTo(place.X+3+32*part,row.Knob.Y);row.Dark.MoveTo(place.X+3+32*part,row.Dark.Y);
  MenuView.Tint(row.Lit,255,255,255,light*seen);MenuView.Tint(row.Knob,255,255,255,(1-light)*seen);MenuView.Tint(row.Dark,255,255,255,light*seen);
 }
 void Flip(Row row){double from=row.Drawn,to=row.Setting.On?1:0;Motion.Time("switch"+GetHashCode(),.26,part=>{if(Alive&&row.Knob.Sheet.Marks.Contains(row.Knob))Stand(row,from+(to-from)*Motion.Spring(part));});}
 // The bar runs from left to right in every language, as Samsung's does: the right arrow is more.
 static double BarLength=>CardWidth-150;
 double Bar(double part){var place=View.Mirror((EndX+100,0,BarLength,8));return place.X+part*BarLength;}
 void Measure(Row row,bool jump){
  double part=row.Setting.Max>row.Setting.Min?Math.Clamp((row.Value-row.Setting.Min)/(row.Setting.Max-row.Setting.Min),0,1):0,from=row.Drawn;
  void Lie(double now){if(!Alive||row.Marks.Count<4||!Body.Marks.Contains(row.Marks[3]))return;row.Drawn=now;row.Marks[2].Resize(Math.Max(8,now*BarLength),8);row.Marks[3].MoveTo(Bar(now)-18,row.Marks[3].Y);}
  if(jump){Motion.Stop("bar"+GetHashCode());Lie(part);}else Motion.Run("bar"+GetHashCode(),.12,way=>Lie(from+(part-from)*way));
 }
 readonly Dictionary<string,string> wanted=new();int writing=0;
 /** Only the newest value is worth sending: a held arrow asks for more than the TV can follow. */
 void Send(Setting setting,string value){
  lock(wanted){bool waiting=wanted.ContainsKey(setting.Id);wanted[setting.Id]=value;if(waiting)return;}
  writing++;SettingsMenu.Set(setting.Id,()=>{lock(wanted){string newest=wanted[setting.Id];wanted.Remove(setting.Id);return newest;}},()=>{writing--;if(writing==0)Look();});
 }
 bool Slide(Row row,int across,int times){
  var setting=row.Setting;if(!setting.Enabled){if(times==0)Refuse(row.Stop);return true;}
  double step=setting.Step*(times>10&&(setting.Max-setting.Min)/setting.Step>40?2:1),next=Math.Clamp(row.Value+across*step,setting.Min,setting.Max);if(next==row.Value)return true;
  bool plain=setting.Shown==setting.Value;row.Value=next;string text=next.ToString("0.####",System.Globalization.CultureInfo.InvariantCulture);setting.Value=text;Measure(row,false);
  if(plain){setting.Shown=text;View.Write(row.Marks[4],text,EndX,row.Y+84,90,Side.Left);}
  HideBubble();Send(setting,text);return true;
 }
 protected override bool Opens(Stop stop){var row=rows.Find(one=>one.Stop==stop);return row==null||row.Setting.Kind is SettingKind.Page or SettingKind.Choice or SettingKind.Time or SettingKind.Date or SettingKind.Reset;}
 void Press(Row row){
  var setting=row.Setting;if(!setting.Enabled){Refuse(row.Stop);return;}
  switch(setting.Kind){
   case SettingKind.Page:Keep("#"+setting.Id,new(){new(){setting}});SettingsMenu.Go(new ListScreen(setting.Id));break;
   case SettingKind.Choice:SettingsMenu.Go(new ChoiceScreen(setting.Id,setting.Name));break;
   case SettingKind.Time:SettingsMenu.Go(new TimeScreen(setting.Id,setting.Name));break;
   case SettingKind.Date:SettingsMenu.Go(new DateScreen(setting.Id,setting.Name));break;
   case SettingKind.Reset:SettingsMenu.Go(new AskScreen(setting.Name,setting.Question,"","",()=>Library.Force(setting.Id,"0"),Look));break;
   case SettingKind.Switch:setting.Value=setting.On?"0":"1";Flip(row);Send(setting,setting.Value);break;
   case SettingKind.Away:if(setting.Ui=="application"&&Library.Apps.TryGetValue(setting.Id,out var words))SettingsMenu.Launch(words);else SettingsMenu.SamsungPage(setting.Id);break;
  }
 }
 bool looking=false;
 public override void Look(){
  if(looking||writing>0||!Alive)return;looking=true;
  SettingsMenu.Work(()=>{
   var read=Ask();string title=Root||only!=null?"":Library.Name(id);
   Efl.Post(()=>{
    looking=false;if(!Alive||writing>0)return;Keep(id,read);
    if(read.Count==groups.Count&&rows.Count>0&&read.Select(group=>group.Count).SequenceEqual(groups.Select(group=>group.Count))&&read.SelectMany(group=>group).Zip(rows,(setting,row)=>setting.Id==row.Setting.Id&&(Root||HeightOf(setting)==row.Height)).All(same=>same)){
     int index=0;foreach(var setting in read.SelectMany(group=>group)){var row=rows[index++];if(Root)setting.Shown="";if(setting.Same(row.Setting))continue;bool turned=setting.Kind==SettingKind.Switch&&row.Knob!=null&&setting.Enabled==row.Setting.Enabled&&setting.Name==row.Setting.Name;bool moves=turned&&setting.On!=row.Setting.On;row.Setting=setting;if(!turned)Paint(row);else if(moves)Flip(row);}
     groups=read;return;
    }
    string focus=At?.Id??"";bool empty=rows.Count==0;groups=read;Lay(focus,empty);
   });
  });
 }
 public override void Leave(){base.Leave();rows.Clear();}
}

/** All that can be chosen for one setting; the choice works at once, the list stays so that he sees it. */
public sealed class ChoiceScreen:TallScreen {
 readonly string id,title;string value="";List<(string Value,string Name)> options=new();readonly List<Mark> rounds=new();
 public ChoiceScreen(string id,string title){this.id=id;this.title=title;}
 protected override void Draw(){Head(title,false);Look();}
 public override void Look(){SettingsMenu.Work(()=>{var setting=Library.Read(id);var list=Library.Options(id);Efl.Post(()=>{
  if(!Alive||setting==null)return;if(list.SequenceEqual(options)){if(setting.Value!=value){value=setting.Value;Round();}return;}
  bool first=options.Count==0;options=list;value=setting.Value;Lay(first);});});}
 void Lay(bool first){
  foreach(var mark in Body.Marks.Skip(1).ToArray())mark.Delete();Stops.Clear();rounds.Clear();const double height=80;if(options.Count==0){At=null;ground.Show(false);return;}
  View.Picture(Body,"card",CardX,0,CardWidth,options.Count*height,25);
  for(int index=0;index<options.Count;index++){
   var option=options[index];double y=index*height;if(index>0)View.Picture(Body,"line",CardX+18,y,CardWidth-36,2);
   View.Line(Body,option.Name,TextX,y+height/2,26,Tone.Cream,CardWidth-110);string page=id==SettingsLibrary.Speakers&&SettingsLibrary.SpeakerPages.TryGetValue(option.Value,out var name)?name:"";
   rounds.Add(View.Picture(Body,page==""?"choice-off":"arrow-away",EndX,y+(page==""?23:27),page==""?34:26,page==""?34:26));
   Stops.Add(new Stop{X=CardX,Y=y,Width=CardWidth,Height=height,Press=()=>{if(page!=""){SettingsMenu.SamsungPage(page);return;}bool other=value!=option.Value;value=option.Value;Round();if(other)Pop(rounds[options.IndexOf(option)]);SettingsMenu.Set(id,option.Value,Look);}});
  }
  Tall=options.Count*height;Thumb();Round();int at=Math.Max(0,options.FindIndex(option=>option.Value==value));Stand(Stops[first?at:Math.Min(at,Stops.Count-1)],true);
 }
 /** The one just chosen comes up out of its ring. */
 void Pop(Mark mark)=>Motion.Time("pop"+GetHashCode(),.3,part=>{if(Alive&&Body.Marks.Contains(mark))mark.Grown=.4+.6*Motion.Spring(part);});
 void Round(){for(int index=0;index<rounds.Count;index++)if(id!=SettingsLibrary.Speakers||!SettingsLibrary.SpeakerPages.ContainsKey(options[index].Value))View.Change(rounds[index],options[index].Value==value?"choice-on":"choice-off");}
 public override void Leave(){base.Leave();rounds.Clear();}
}

/** A question before something that cannot be taken back. The remote stands on no: two quick presses change nothing. */
public sealed class AskScreen:TallScreen {
 readonly string title,question,yes,no;readonly Action does;Action after;
 /** Afterwards: whatever he said, the page under it looks again. */
 public AskScreen(string title,string question,string yes,string no,Action does,Action after){this.title=title;this.question=question;this.does=does;this.after=after;this.yes=yes!=""?yes:SettingsMenu.Say("إيه","Yes");this.no=no!=""?no:SettingsMenu.Say("لا","No");}
 protected override void Draw(){
  Head(title,false);var words=View.Paragraph(Body,question,CardX+24,6,CardWidth-48,27);double y=words.Height+34;const double height=80;
  View.Picture(Body,"card",CardX,y,CardWidth,height*2,25);View.Picture(Body,"line",CardX+18,y+height,CardWidth-36,2);
  foreach(var (text,at,press) in new (string,double,Action)[]{(yes,y,()=>{SettingsMenu.Work(does);SettingsMenu.Back();}),(no,y+height,SettingsMenu.Back)}){
   View.Line(Body,text,TextX,at+height/2,26,Tone.Cream,CardWidth-60);Stops.Add(new Stop{X=CardX,Y=at,Width=CardWidth,Height=height,Press=press});
  }
  Tall=0;Stand(Stops[1],true);
 }
 public override void Leave(){base.Leave();var then=after;after=null;if(then!=null)SettingsMenu.Work(()=>Efl.Post(then));}
}

/** Day, month and year: up and down change them, left and right go from one to the other, OK keeps them. */
public sealed class DateScreen:TallScreen {
 static readonly (double X,double Width)[] Places={(-215,120),(-75,120),(65,150)};
 readonly string id,title;readonly int[] date=new int[3];bool known=false;readonly Mark[] figures=new Mark[3];
 public DateScreen(string id,string title){this.id=id;this.title=title;}
 protected override void Draw(){
  Head(title,false);
  for(int index=0;index<3;index++){
   var (from,wide)=Places[index];double x=PanelX+PanelWidth/2+from;var place=View.Mirror((x,150,wide,130));double middle=place.X+wide/2;
   View.Picture(Body,"card",place.X,150,wide,130,25,false);View.Picture(Body,"arrow-up",middle-14,112,28,28,0,false);View.Picture(Body,"arrow-down",middle-14,290,28,28,0,false);
   figures[index]=View.Line(Body,"00",0,0,48,Tone.Cream,wide);Stops.Add(new Stop{X=x,Y=150,Width=wide,Height=130,Press=Keep});
  }
  View.Line(Body,SettingsMenu.Say("\u200fOK للحفظ، والرجوع بدون حفظ","OK keeps it, Back leaves it as it was"),PanelX+PanelWidth/2,380,22,Tone.Soft,CardWidth,false,Side.Middle);
  Tall=0;Stand(Stops[0],true);SettingsMenu.Work(()=>{var now=Library.Date(id);Efl.Post(()=>{if(!Alive)return;(date[0],date[1],date[2])=now;known=true;Show();});});
 }
 void Show(){
  date[0]=Math.Min(date[0],DateTime.DaysInMonth(date[2],date[1]));
  for(int index=0;index<3;index++){var (from,wide)=Places[index];var place=View.Mirror((PanelX+PanelWidth/2+from,0,wide,0));Efl.SetText(figures[index].Item,date[index].ToString("00"));Efl.evas_object_geometry_get(figures[index].Item,out _,out _,out int width,out int height);figures[index].MoveTo(place.X+(wide-width)/2.0,215-height/2.0);}
 }
 void Keep(){if(!known)return;var (day,month,year)=(date[0],date[1],date[2]);SettingsMenu.Work(()=>Library.SetDate(id,day,month,year));SettingsMenu.Back();}
 public override void Step(int across,int down,int times){
  int at=Stops.IndexOf(At);bool mirrored=View.Onward!="arrow-left";
  if(across!=0){int next=Math.Clamp(at+(mirrored?-across:across),0,2);if(next!=at)Stand(Stops[next]);return;}
  if(!known)return;
  if(at==0){int days=DateTime.DaysInMonth(date[2],date[1]);date[0]=(date[0]-1-down+days)%days+1;}else if(at==1)date[1]=(date[1]-1-down+12)%12+1;else date[2]=Math.Clamp(date[2]-down,2001,2099);
  Show();Roll(figures[at],down);
 }
}

/** Hours and minutes: up and down change them, left and right go from one to the other, OK keeps them. */
public sealed class TimeScreen:TallScreen {
 readonly string id,title;int hour,minute;bool known=false;readonly Mark[] figures=new Mark[2];
 public TimeScreen(string id,string title){this.id=id;this.title=title;}
 protected override void Draw(){
  Head(title,false);
  // Hours stand left of the minutes in every language.
  for(int index=0;index<2;index++){
   double x=PanelX+PanelWidth/2+(index==0?-140:20);var place=View.Mirror((x,150,120,130));double middle=place.X+60;
   View.Picture(Body,"card",place.X,150,120,130,25,false);View.Picture(Body,"arrow-up",middle-14,112,28,28,0,false);View.Picture(Body,"arrow-down",middle-14,290,28,28,0,false);
   figures[index]=View.Line(Body,"00",0,0,54,Tone.Cream,120);Stops.Add(new Stop{X=x,Y=150,Width=120,Height=130,Press=Keep});
  }
  View.Line(Body,":",PanelX+PanelWidth/2,212,50,Tone.Soft,30,false,Side.Middle);
  View.Line(Body,SettingsMenu.Say("\u200fOK للحفظ، والرجوع بدون حفظ","OK keeps it, Back leaves it as it was"),PanelX+PanelWidth/2,380,22,Tone.Soft,CardWidth,false,Side.Middle);
  Tall=0;Stand(Stops[0],true);SettingsMenu.Work(()=>{var time=Library.Time(id);Efl.Post(()=>{if(!Alive)return;(hour,minute)=time;known=true;Show();});});
 }
 void Show(){for(int index=0;index<2;index++){var place=View.Mirror((PanelX+PanelWidth/2+(index==0?-140:20),0,120,0));Efl.SetText(figures[index].Item,(index==0?hour:minute).ToString("00"));Efl.evas_object_geometry_get(figures[index].Item,out _,out _,out int width,out int height);figures[index].MoveTo(place.X+60-width/2.0,215-height/2.0);}}
 void Keep(){if(!known)return;int h=hour,m=minute;SettingsMenu.Work(()=>Library.SetTime(id,h,m));SettingsMenu.Back();}
 public override void Step(int across,int down,int times){
  int at=Stops.IndexOf(At);bool mirrored=View.Onward!="arrow-left";
  if(across!=0){int next=Math.Clamp(at+(mirrored?-across:across),0,1);if(next!=at)Stand(Stops[next]);return;}
  if(!known)return;
  if(at==0)hour=(hour-down+24)%24;else minute=(minute-down+60)%60;Show();Roll(figures[at],down);
 }
}

/** The numbers and the four colours, pressed for the app behind as the remote itself would. */
public sealed class NumbersScreen:Screen {
 protected override double Edge=>38;
 public override int RestMs=>30000;
 static readonly (string Text,ushort Code,int Red,int Green,int Blue)[] Keys={("1",2,0,0,0),("2",3,0,0,0),("3",4,0,0,0),("4",5,0,0,0),("5",6,0,0,0),("6",7,0,0,0),("7",8,0,0,0),("8",9,0,0,0),("9",10,0,0,0),("0",11,0,0,0),("",59,225,70,60),("",60,70,185,95),("",61,240,196,60),("",62,70,130,235)};
 protected override void Draw(){
  var bar=View.Picture(Frame,"bubble",38,610,874,110,30,false);MenuView.Tint(bar,255,255,255,.86);
  for(int index=0;index<Keys.Length;index++){
   var key=Keys[index];double x=56+index*60.5;View.Picture(Frame,"back",x,639,52,52,0,false);
   if(key.Text!=""){var figure=View.Line(Frame,key.Text,0,0,28,Tone.Cream,52);figure.MoveTo(x+26-figure.Width/2,665-figure.Height/2);}
   else MenuView.Tint(View.Picture(Frame,"spot",x+14,653,24,24,0,false),key.Red,key.Green,key.Blue,1);
   // Places on this strip are the screen's own: the figures run from left to right in every language.
   var place=View.Mirror((x,639,52,52));Stops.Add(new Stop{X=place.X,Y=639,Width=52,Height=52,Ring="dot",Press=()=>SettingsMenu.Work(()=>{string remote=SaduRemote.Find(key.Code);if(remote!=""&&!SettingsLibrary.Dry)SaduRemote.Press(remote,key.Code);})});
  }
  MenuView.Shade(View.Line(Frame,SettingsMenu.Say("لوحة الأرقام","Numbers"),900,752,21,Tone.Cream,300));
  Focus(Stops[0],true);
 }
 public override void Step(int across,int down,int times){int next=Stops.IndexOf(At)+across;if(across!=0&&next>=0&&next<Stops.Count)Focus(Stops[next]);}
}
