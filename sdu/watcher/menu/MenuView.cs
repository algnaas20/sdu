using System;
using System.Collections.Generic;
using System.IO;

public enum Side { Left, Middle, Right }
/** Something drawn, at a place of its own on its sheet. */
public sealed class Mark {
 public IntPtr Item;public double X,Y,Width,Height;public Sheet Sheet;public string Text="";double grown=1;
 /** Taken off the screen: what still moves it finds nothing to move. The drawing library ends the program over a thing that is gone. */
 public bool Gone;
 public void Place(){if(Gone)return;int x=(int)Math.Round(X-Width*(grown-1)/2+Sheet.OffsetX),y=(int)Math.Round(Y-Height*(grown-1)/2+Sheet.OffsetY);Efl.evas_object_move(Item,x,y);}
 /** A picture larger or smaller than it lies there, about its own middle. */
 public double Grown{get=>grown;set{if(value==grown)return;grown=value;Size();Place();}}
 void Size(){if(!Gone)Efl.evas_object_resize(Item,(int)Math.Round(Width*grown),(int)Math.Round(Height*grown));}
 public void MoveTo(double x,double y){X=x;Y=y;Place();}
 public void Resize(double width,double height){Width=width;Height=height;Size();if(grown!=1)Place();}
 public void Show(bool on){if(Gone)return;if(on)Efl.evas_object_show(Item);else Efl.evas_object_hide(Item);}
 public void Delete(){if(Gone)return;Gone=true;Efl.evas_object_del(Item);Sheet.Marks.Remove(this);Sheet.Seen();}
}
/** Marks that move, fade and end at an edge together. */
public sealed class Sheet {
 public readonly List<Mark> Marks=new();public double OffsetX,OffsetY;
 readonly IntPtr clip;readonly Sheet over;int inside=0;double light=1;
 public Sheet(IntPtr evas,Sheet over){this.over=over;clip=Efl.evas_object_rectangle_add(evas);Light=1;if(over!=null){Efl.evas_object_clip_set(clip,over.clip);over.inside++;over.Seen();}}
 public IntPtr Clip=>clip;
 /** An edge with nothing inside it would be drawn as a white sheet. */
 public void Seen(){if(Marks.Count+inside>0)Efl.evas_object_show(clip);else Efl.evas_object_hide(clip);}
 public void Cut(double x,double y,double width,double height){Efl.evas_object_move(clip,(int)x,(int)y);Efl.evas_object_resize(clip,(int)width,(int)height);}
 public double Light{get=>light;set{light=Math.Clamp(value,0,1);int level=(int)Math.Round(light*255);Efl.evas_object_color_set(clip,level,level,level,level);}}
 public void Shift(double x,double y){OffsetX=x;OffsetY=y;foreach(var mark in Marks)mark.Place();}
 public void Clear(){foreach(var mark in Marks){mark.Gone=true;Efl.evas_object_del(mark.Item);}Marks.Clear();Seen();}
 public void Delete(){Clear();Efl.evas_object_del(clip);if(over!=null){over.inside--;over.Seen();}}
}
/** The window and everything that is painted on it. */
public sealed class MenuView {
 public const int Width=930,Height=846;
 public readonly IntPtr Window,Evas;public readonly Sheet Stage;readonly string art;readonly int wide;readonly bool rightToLeft;readonly Dictionary<int,IntPtr> styles=new();
 public MenuView(string art,bool rightToLeft):this(art,rightToLeft,"sdu-menu",rightToLeft?930:60,234,Width,Height){}
 public MenuView(string art,bool rightToLeft,string name,int x,int y,int width,int height){
  this.art=art;this.rightToLeft=rightToLeft;wide=width;
  Efl.elm_init(0,IntPtr.Zero);Efl.elm_policy_set(1,0);
  // Type 12 is a notification: it lies over a film without stopping it and never takes the keyboard from the app.
  Window=Efl.elm_win_add(IntPtr.Zero,name,12);if(Window==IntPtr.Zero)throw new InvalidOperationException("no window");
  Efl.elm_win_title_set(Window,name);Efl.elm_win_borderless_set(Window,1);Efl.elm_win_alpha_set(Window,1);Efl.elm_win_prop_focus_skip_set(Window,1);
  Efl.elm_win_aux_hint_add(Window,"wm.policy.win.user.geometry","1");
  Efl.evas_object_move(Window,x,y);Efl.evas_object_resize(Window,width,height);
  Evas=Efl.evas_object_evas_get(Window);Stage=new Sheet(Evas,null);Stage.Cut(0,0,width,height);
 }
 public string Art(string name)=>Path.Combine(art,name);
 /** Everything is laid out as Arabic reads it; other languages see it in the mirror. */
 double Across(double x,double width)=>rightToLeft?x:wide-x-width;
 Mark Add(Sheet sheet,IntPtr item,double x,double y,double width,double height){
  var mark=new Mark{Item=item,X=x,Y=y,Width=width,Height=height,Sheet=sheet};
  Efl.evas_object_clip_set(item,sheet.Clip);Efl.evas_object_resize(item,(int)Math.Round(width),(int)Math.Round(height));mark.Place();Efl.evas_object_show(item);sheet.Marks.Add(mark);sheet.Seen();return mark;
 }
 /** Where a sheet ends, laid out for Arabic like everything else. */
 public void Cut(Sheet sheet,double x,double y,double width,double height)=>sheet.Cut(Across(x,width),y,width,height);
 /** A picture of the kit; a border keeps its corners while the rest is stretched. mirrored: false for a place that is already the screen's. */
 public Mark Picture(Sheet sheet,string name,double x,double y,double width,double height,int border=0,bool mirrored=true){
  var item=Efl.evas_object_image_filled_add(Evas);Efl.evas_object_image_file_set(item,Art(name+".png"),null);
  if(border>0)Efl.evas_object_image_border_set(item,border,border,border,border);
  return Add(sheet,item,mirrored?Across(x,width):x,y,width,height);
 }
 /** A photograph out of a file of its own, seen through the shape of `mask` and read no larger than that needs. */
 public Mark Photo(Mark mask,string file){
  var item=Efl.evas_object_image_filled_add(Evas);Efl.evas_object_image_load_size_set(item,(int)mask.Width*2,(int)mask.Height*2);Efl.evas_object_image_file_set(item,file,null);
  var mark=Add(mask.Sheet,item,mask.X,mask.Y,mask.Width,mask.Height);Efl.evas_object_clip_set(item,mask.Item);mask.Show(true);return mark;
 }
 public void Change(Mark mark,string name){if(mark.Gone)return;Efl.evas_object_image_file_set(mark.Item,Art(name+".png"),null);}
 /** The part of a direction arrow that depends on the reading direction. */
 public string Onward=>rightToLeft?"arrow-left":"arrow-right";
 public string Backward=>rightToLeft?"arrow-right":"arrow-left";
 public static void Tint(Mark mark,int red,int green,int blue,double alpha){if(mark.Gone)return;double a=Math.Clamp(alpha,0,1);Efl.evas_object_color_set(mark.Item,(int)(red*a),(int)(green*a),(int)(blue*a),(int)(255*a));}
 /** One line; x is the start of the line in the reading direction, y its middle. */
 public Mark Line(Sheet sheet,string text,double x,double y,int size,Tone tone,double room,bool heading=false,Side side=Side.Right){
  var item=Efl.evas_object_text_add(Evas);Efl.evas_object_text_font_set(item,Art(heading&&Leftward(text)?"kufi.ttf":"plex.ttf"),size);
  var mark=new Mark{Item=item,Sheet=sheet};Efl.evas_object_clip_set(item,sheet.Clip);sheet.Marks.Add(mark);sheet.Seen();
  // A long title is written smaller before it is cut.
  if(heading)for(int smaller=size;smaller>22&&Measure(item,text)>room;smaller-=2)Efl.evas_object_text_font_set(item,Art(Leftward(text)?"kufi.ttf":"plex.ttf"),smaller-2);
  Write(mark,text,x,y,room,side);Paint(mark,tone);Efl.evas_object_show(item);return mark;
 }
 static int Measure(IntPtr item,string text){Efl.SetText(item,text);Efl.evas_object_geometry_get(item,out _,out _,out int width,out _);return width;}
 /** Whether its first letter is of a script written from right to left: then the end that may be cut is the left one. */
 static bool Leftward(string text){foreach(char letter in text)if(char.IsLetter(letter))return letter>=0x590&&letter<0x900||letter>=0xfb1d&&letter<0xff00;return false;}
 public void Write(Mark mark,string text,double x,double y,double room,Side side=Side.Right){
  if(mark.Gone)return;mark.Text=text;Efl.evas_object_text_ellipsis_set(mark.Item,-1);Efl.SetText(mark.Item,text);
  Efl.evas_object_geometry_get(mark.Item,out _,out _,out int width,out int height);
  if(width>room){Efl.evas_object_text_ellipsis_set(mark.Item,Leftward(text)?0:1);Efl.evas_object_resize(mark.Item,(int)room,height);width=(int)room;}
  mark.Width=width;mark.Height=height;
  double left=side==Side.Right?x-width:side==Side.Middle?x-width/2.0:x;
  mark.MoveTo(Across(left,width),y-height/2.0);
 }
 /** Words that lie on the film itself and not on glass: a soft dark edge, for a bright picture. */
 public static Mark Shade(Mark mark){const int softOutline=3;Efl.evas_object_text_style_set(mark.Item,softOutline);Efl.evas_object_text_outline_color_set(mark.Item,14,7,4,170);return mark;}
 public static void Paint(Mark mark,Tone tone){var (r,g,b,a)=tone;Tint(mark,r,g,b,a);}
 /** Several lines, as high as they need. */
 public Mark Paragraph(Sheet sheet,string text,double x,double y,double width,int size){
  var item=Efl.evas_object_textblock_add(Evas);
  // One style for as long as the menu lives: nothing gives a style back.
  if(!styles.TryGetValue(size,out var style)){styles[size]=style=Efl.evas_textblock_style_new();Efl.evas_textblock_style_set(style,"DEFAULT='font="+Art("plex.ttf")+" font_size="+size+" color=#fff1dc align="+(rightToLeft?"right":"left")+" wrap=word linerelsize=112%'");}
  Efl.evas_object_textblock_style_set(item,style);Efl.SetMarkup(item,text);Efl.evas_object_resize(item,(int)width,900);
  Efl.evas_object_textblock_size_formatted_get(item,out _,out int height);
  return Add(sheet,item,Across(x,width),y,width,height+4);
 }
 /** Where a place laid out for Arabic lies on this screen. */
 public (double X,double Y,double Width,double Height) Mirror((double X,double Y,double Width,double Height) place)=>(Across(place.X,place.Width),place.Y,place.Width,place.Height);
}
public readonly record struct Tone(int Red,int Green,int Blue,double Alpha){
 public static readonly Tone Cream=new(255,241,220,1),Soft=new(233,206,181,1),Gold=new(255,214,158,1),Faint=new(255,241,220,.38),Dark=new(42,21,16,1);
}
