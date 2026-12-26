using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;

public enum SettingKind { Page, Switch, Choice, Slider, Time, Facts, Away }
public sealed class Setting {
 public string Id="",Name="",Value="",Shown="",Ui="";
 public SettingKind Kind;
 public bool Enabled;
 public double Min,Max,Step;
 public List<(string Value,string Name)> Options=new();
 public bool On=>Value=="1";
 public bool Same(Setting other)=>other!=null&&Id==other.Id&&Name==other.Name&&Value==other.Value&&Shown==other.Shown&&Enabled==other.Enabled&&Kind==other.Kind&&Min==other.Min&&Max==other.Max;
}

// Every setting this TV has, through the library Samsung's own settings menu reads and writes them with: names in the
// TV's language, the value, what else can be chosen, and whether it can be changed now. What is on which page stands in
// the TV's own description of the menu, so a firmware that adds a setting adds it here too.
public sealed class SettingsLibrary {
 const string Lib="libsettings-datafw.so",Tree="/usr/share/menu/fulljson/menu-tv.json";
 [DllImport(Lib)] static extern IntPtr CSharpGetItemDataListByString(string id);
 [DllImport(Lib)] static extern byte CSharpGetItemDisplayName(string id,byte[] name);
 [DllImport(Lib)] static extern byte CSharpGetItemValue(string id,byte[] shown,byte[] value);
 [DllImport(Lib)] static extern byte CSharpGetItemVisible(string id);
 [DllImport(Lib)] static extern byte CSharpGetItemEnable(string id,int skipChildren);
 [DllImport(Lib)] static extern byte CSharpGetSubListItemVisible(string id,string value);
 [DllImport(Lib)] static extern byte CSharpGetItemSettingsUIStyle(string id,byte[] style);
 [DllImport(Lib)] static extern byte CSharpGetItemPinFlag(string id);
 [DllImport(Lib)] static extern byte CSharpGetItemHelpText(string id,byte[] text);
 [DllImport(Lib)] static extern byte CSharpGetItemDisableText(string id,byte[] text,out int toast);
 [DllImport(Lib)] static extern byte CSharpGetTranslationStr(string id,byte[] text);
 [DllImport(Lib)] static extern double CSharpGetItemMinValue(string id);
 [DllImport(Lib)] static extern double CSharpGetItemMaxValue(string id);
 [DllImport(Lib)] static extern double CSharpGetItemStepValue(string id);
 [DllImport(Lib)] static extern byte CSharpFindListItemAfterActionTypeByValue(string id,string value,out int action);
 [DllImport(Lib)] static extern byte CSharpSetItemValue(string id,string value,int preview);
 [DllImport(Lib)] static extern void CSharpGetTime(string id,int day24,out int hour,out int minute,out int half);
 [DllImport(Lib)] static extern void CSharpSetTime(string id,int day24,int hour,int minute,int half);
 [DllImport("libeina.so.1")] static extern int eina_init();
 [DllImport("libc.so.6")] static extern IntPtr setlocale(int category,string locale);
 [DllImport("libc.so.6")] static extern void free(IntPtr text);
 [DllImport("libmenu-util.so.0.1.0")] static extern IntPtr CSharpGetSpeakerList();

 readonly Dictionary<string,string[][]> pages=new();
 /** What an entry of its own app is started with: the app, then key and value in turn. */
 public readonly Dictionary<string,string[]> Apps=new();
 // The library fills buffers whose size it is never told; its own menu hands it a few hundred characters.
 readonly byte[] first=new byte[16384],second=new byte[16384];

 /** Another firmware may lack a function: asked for all of them before the key is taken from Samsung's menu. */
 public static bool Available=>File.Exists(Tree)&&new[]{typeof(SettingsLibrary),typeof(Efl)}.All(Complete);
 /** Whether anything of ours can be drawn here at all. */
 public static bool CanDraw=>Complete(typeof(Efl));
 static bool Complete(Type type){
  foreach(var method in type.GetMethods(BindingFlags.Static|BindingFlags.Public|BindingFlags.NonPublic)){
   var from=method.GetCustomAttribute<DllImportAttribute>();if(from==null)continue;
   if(!NativeLibrary.TryLoad(from.Value,out var library)||!NativeLibrary.TryGetExport(library,method.Name,out _)){Console.Error.WriteLine("missing here: "+from.Value+" "+method.Name);return false;}
  }
  return true;
 }
 public SettingsLibrary(string locale){
  setlocale(6,locale);eina_init();
  using var description=JsonDocument.Parse(File.ReadAllBytes(Tree));
  foreach(var page in description.RootElement.GetProperty("menutree").EnumerateObject()){
   var groups=new List<string[]>();
   if(page.Value.TryGetProperty("group",out var list))foreach(var group in list.EnumerateArray())groups.Add(Names(group,"group-items"));
   if(groups.Count==0)groups.Add(Names(page.Value,"submenuitems"));
   pages[page.Name]=groups.Where(group=>group.Length>0).ToArray();
  }
  foreach(var item in description.RootElement.GetProperty("menuitems").EnumerateObject()){
   if(!item.Value.TryGetProperty("setting-ui",out var opens)||!opens.TryGetProperty("style",out var style)||style.GetString()!="application"||!opens.TryGetProperty("name",out var app)||app.GetString()=="")continue;
   var words=new List<string>{app.GetString()};
   if(opens.TryGetProperty("args",out var arguments)&&arguments.ValueKind==JsonValueKind.Object)foreach(var argument in arguments.EnumerateObject()){words.Add(argument.Name);words.Add(argument.Value.ToString());}
   Apps[item.Name]=words.ToArray();
  }
 }
 static string[] Names(JsonElement from,string key)=>from.TryGetProperty(key,out var list)?list.EnumerateArray().Select(name=>name.GetString()??"").Where(name=>name!="").ToArray():Array.Empty<string>();
 static string Text(byte[] from){int end=Array.IndexOf(from,(byte)0);return Plain(Encoding.UTF8.GetString(from,0,end<0?from.Length:end));}
 // Some names carry their direction marks spelled out, "&#x200f;".
 static string Plain(string text)=>System.Net.WebUtility.HtmlDecode(text).Trim();
 static string Take(IntPtr text){if(text==IntPtr.Zero)return "";string taken=Marshal.PtrToStringUTF8(text)??"";free(text);return taken;}
 string Ask(Func<byte[],byte> question){first[0]=0;question(first);return Text(first);}

 public string Translate(string id)=>Ask(text=>CSharpGetTranslationStr(id,text));
 public string Name(string id)=>Ask(text=>CSharpGetItemDisplayName(id,text));
 public string Help(string id)=>Ask(text=>CSharpGetItemHelpText(id,text));
 public string WhyNot(string id)=>Ask(text=>CSharpGetItemDisableText(id,text,out _));
 public bool Visible(string id)=>CSharpGetItemVisible(id)!=0;
 public bool Enabled(string id)=>CSharpGetItemEnable(id,1)!=0;

 SettingKind KindOf(string id,string ui){
  if(CSharpGetItemPinFlag(id)!=0)return SettingKind.Away;
  switch(ui){
   case "switch":return SettingKind.Switch;
   case "slider":return SettingKind.Slider;
   case "spin.time":return SettingKind.Time;
   case "information":case "slider.information":return SettingKind.Facts;
   case "":case "page.inputsignalplus":return pages.ContainsKey(id)?SettingKind.Page:SettingKind.Away;
   default:return ui.EndsWith("optionlist")?SettingKind.Choice:SettingKind.Away;
  }
 }
 // Drawn by Samsung's menu inside the entry before it (the days of an off timer), not an entry of its own.
 static readonly HashSet<string> Inner=new(){"offtimer1-weekcheckbox"};
 /** Null when the TV does not show it. */
 public Setting Read(string id){
  if(Inner.Contains(id)||!Visible(id))return null;
  var setting=new Setting{Id=id,Name=Name(id),Ui=Ask(text=>CSharpGetItemSettingsUIStyle(id,text)),Enabled=Enabled(id)};
  setting.Kind=KindOf(id,setting.Ui);
  first[0]=second[0]=0;
  if(CSharpGetItemValue(id,first,second)!=0){setting.Shown=Text(first);setting.Value=Text(second);if(setting.Shown.Trim('-')=="")setting.Shown="";}
  if(setting.Kind==SettingKind.Slider){
   setting.Min=CSharpGetItemMinValue(id);setting.Max=CSharpGetItemMaxValue(id);setting.Step=Math.Max(0.0001,CSharpGetItemStepValue(id));
   if(setting.Max<=setting.Min)setting.Enabled=false;
  }
  return setting;
 }
 public const string Speakers="soundoutput";
 /** Entries of the list of loudspeakers that lead to a page of their own. */
 public static readonly Dictionary<string,string> SpeakerPages=new(){["1000"]="add-bluetooth-keyboard",["2000"]="Q-symphony-setup-NUIGadget"};
 /** What can be chosen right now, "value==name//value==name//" in the library's own words. */
 public List<(string Value,string Name)> Options(string id){
  var options=new List<(string,string)>();
  if(id==Speakers){
   // What is connected, "type[##]name[##]picture[##]picture[##]chosen[@@]..."; the general list names every kind there is.
   foreach(string speaker in Take(CSharpGetSpeakerList()).Split("[@@]")){var words=speaker.Split("[##]");if(words.Length>1&&words[1]!="")options.Add((words[0],Plain(words[1])));}
   if(options.Count>0)return options;
  }
  foreach(string part in Take(CSharpGetItemDataListByString(id)).Split("//",StringSplitOptions.RemoveEmptyEntries)){
   int at=part.IndexOf("==");if(at<=0)continue;
   string value=part.Substring(0,at),name=Plain(part.Substring(at+2));
   if(name!=""&&CSharpGetSubListItemVisible(id,value)!=0&&!options.Contains((value,name)))options.Add((value,name));
  }
  return options;
 }
 public List<List<Setting>> Page(string id){
  var page=new List<List<Setting>>();
  if(pages.TryGetValue(id,out var groups))foreach(var group in groups){var list=group.Select(Read).Where(setting=>setting!=null&&setting.Name!="").ToList();if(list.Count>0)page.Add(list);}
  return page;
 }
 /** A change Samsung's own menu does not make without a word first (Wi-Fi off, control over the network): left to it. */
 bool Asks(string id,string value)=>value!=""&&CSharpFindListItemAfterActionTypeByValue(id,value,out int action)!=0&&action!=0;
 /** SADU_MENU_DRY: everything can be pressed and nothing is changed or started, for a trial on somebody's TV. */
 public static readonly bool Dry=Environment.GetEnvironmentVariable("SADU_MENU_DRY")!=null;
 /** False when Samsung's own page has to make this change. */
 public bool Set(string id,string value){
  first[0]=second[0]=0;string now=CSharpGetItemValue(id,first,second)!=0?Text(second):"";
  if(Asks(id,now)||Asks(id,value))return false;
  if(!Dry)CSharpSetItemValue(id,value,0);return true;
 }
 public (int Hour,int Minute) Time(string id){CSharpGetTime(id,1,out int hour,out int minute,out _);return (Math.Clamp(hour,0,23),Math.Clamp(minute,0,59));}
 public void SetTime(string id,int hour,int minute){if(!Dry)CSharpSetTime(id,1,hour,minute,hour<12?0:1);}
}
