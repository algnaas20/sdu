using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;

// Pages Samsung's menu draws with programs of their own and this one draws like all others: the balance and the
// equalizer (read and written as Samsung's menu does, seen in its code on 2026-12-26), what the TV is, and how it is
// connected. Where a firmware lacks what one of them needs, the entry leads to Samsung's page as before.
public static class SettingsExtras {
 const string Avoc="libavoc.so",Info="libcapi-system-info.so.0",Util="libmenu-util.so.0.1.0",Own="sdu:";
 [DllImport(Avoc)] static extern int avoc_get_balance(out int value,int save);
 [DllImport(Avoc)] static extern int avoc_set_balance(int value,int save);
 [DllImport(Avoc)] static extern int avoc_get_7band_equalizer(int band,out int value,int save);
 [DllImport(Avoc)] static extern int avoc_set_7band_equalizer(int band,int value,int save);
 [DllImport(Info)] static extern int system_info_get_custom_string(string key,out IntPtr value);
 [DllImport(Util)] static extern byte CSharpGetSoftwareVersion(byte[] text);
 [DllImport("libvconf.so.0")] static extern IntPtr vconf_get_str(string key);
 [DllImport("libc.so.6")] static extern void free(IntPtr text);

 static bool Has(string library,params string[] names)=>NativeLibrary.TryLoad(library,out var at)&&names.All(name=>NativeLibrary.TryGetExport(at,name,out _));
 static readonly Lazy<bool> balance=new(()=>Has(Avoc,"avoc_get_balance","avoc_set_balance")),equalizer=new(()=>Has(Avoc,"avoc_get_7band_equalizer","avoc_set_7band_equalizer"));
 /** An entry whose page is drawn here. */
 public static bool Knows(string id)=>id switch{"balance"=>balance.Value,"equalizer"=>equalizer.Value,"networkstatus" or "contact-samsung"=>true,_=>false};
 static string Say(string arabic,string english)=>SettingsMenu.Say(arabic,english);

 /** The rows of such a page; enabled as its entry is. */
 public static List<List<Setting>> Page(string id,bool enabled){
  var rows=id switch{"balance"=>Sides(),"equalizer"=>Bands(),"networkstatus"=>Network(),_=>About()};
  foreach(var row in rows.Where(row=>row.Id.StartsWith(Own)))row.Enabled=enabled;
  return rows.GroupBy(row=>row.Kind is SettingKind.Reset or SettingKind.Away).Select(group=>group.ToList()).ToList();
 }
 static Setting Fact(string name,string shown)=>new(){Id="",Name=name,Shown=shown,Kind=SettingKind.Facts,Enabled=true};
 static Setting Level(string id,string name,int value)=>new(){Id=Own+id,Name=name,Value=Number(value),Shown=Number(value),Kind=SettingKind.Slider,Min=-10,Max=10,Step=1};
 static string Number(int value)=>value.ToString(CultureInfo.InvariantCulture);
 static Setting Middle(string id,string question)=>new(){Id=Own+id,Name=Say("رجّعها للنص","Back to the middle"),Kind=SettingKind.Reset,Question=question};

 // ---- Sound: Samsung keeps -10..10 as 0..20 for the balance and as 0..100 for a band.
 static List<Setting> Sides()=>avoc_get_balance(out int now,1)!=0?new():new(){Level("balance",Say("يسار ويمين","Left and right"),Math.Clamp(now-10,-10,10)),Middle("balance-reset",Say("ترجّع التوازن للنص؟","Set the balance back to the middle?"))};
 static readonly string[] Tones={"100 Hz","200 Hz","500 Hz","1 kHz","2 kHz","5 kHz","10 kHz"};
 static List<Setting> Bands(){
  var rows=new List<Setting>();
  for(int band=0;band<Tones.Length;band++){if(avoc_get_7band_equalizer(band,out int now,1)!=0)return new();rows.Add(Level("band"+band,Tones[band],Math.Clamp((int)Math.Round(now/5.0)-10,-10,10)));}
  rows.Add(Middle("equalizer-reset",Say("ترجّع كل النغمات للنص؟","Set all bands back to the middle?")));return rows;
 }
 /** False when it is not one of the values kept here. */
 public static bool Set(string id,string value){
  if(!id.StartsWith(Own))return false;
  if(SettingsLibrary.Dry)return true;
  string which=id.Substring(Own.Length);int.TryParse(value,NumberStyles.Integer,CultureInfo.InvariantCulture,out int level);level=Math.Clamp(level,-10,10);
  if(which=="balance")avoc_set_balance(level+10,1);
  else if(which=="balance-reset")avoc_set_balance(10,1);
  else if(which=="equalizer-reset")for(int band=0;band<Tones.Length;band++)avoc_set_7band_equalizer(band,50,1);
  else if(which.StartsWith("band"))avoc_set_7band_equalizer(which[4]-'0',(level+10)*5,1);
  return true;
 }

 // ---- What the TV is, and how it is connected.
 static string Kept(string key){try{var text=vconf_get_str(key);if(text==IntPtr.Zero)return "";string taken=Marshal.PtrToStringUTF8(text)??"";free(text);return taken.Trim();}catch(DllNotFoundException){return "";}}
 static string Feature(string key){
  if(!Has(Info,"system_info_get_custom_string")||system_info_get_custom_string(key,out var text)!=0||text==IntPtr.Zero)return "";
  string taken=Marshal.PtrToStringUTF8(text)??"";free(text);return taken.Trim();
 }
 static string Version(){
  if(!Has(Util,"CSharpGetSoftwareVersion"))return "";
  var text=new byte[4096];CSharpGetSoftwareVersion(text);int end=Array.IndexOf(text,(byte)0);
  return Encoding.UTF8.GetString(text,0,end<0?text.Length:end).Trim();
 }
 static List<Setting> About(){
  var rows=new List<Setting>();
  void Add(string name,string shown){if(shown!="")rows.Add(Fact(name,shown));}
  Add(Say("الشاشة","TV"),(Feature("com.samsung/featureconf/product.manufacturer")+" "+Feature("com.samsung/featureconf/product.user_model")).Trim());
  Add(Say("اسمها","Name"),Kept("db/menu/network/devicename/tv_name"));
  Add(Say("إصدار سامسونج","Samsung's software"),Version());
  rows.Add(new Setting{Id="contact-samsung",Name=Say("الدعم والتراخيص","Support and licences"),Shown=SettingsLibrary.SamsungsPage,Ui="ui-gadget",Kind=SettingKind.Away,Enabled=true});
  return rows;
 }
 static Task<bool> answers;static long asked=-60000;static string reach="";
 /** Asked in the background at most every twenty seconds; until it is known the row says nothing yet. */
 static string Internet(){
  if(answers==null&&Environment.TickCount64-asked>20000){asked=Environment.TickCount64;answers=Task.Run(()=>{try{return Dns.GetHostAddressesAsync("github.com").Wait(4000);}catch(AggregateException){return false;}});}
  if(answers?.IsCompleted==true){reach=answers.Result?Say("شغّال","Works"):Say("ما فيه رد","No answer");answers=null;}
  return reach==""?"…":reach;
 }
 static List<Setting> Network(){
  var rows=new List<Setting>();
  // The card the way out leads through; its name begins with an e on a cable and with a w without one.
  string card="",router="";
  foreach(string line in Lines("/proc/net/route").Skip(1)){var words=line.Split('\t');if(words.Length>3&&words[1]=="00000000"&&uint.TryParse(words[2],NumberStyles.HexNumber,CultureInfo.InvariantCulture,out uint way)){card=words[0];router=new IPAddress(way).ToString();break;}}
  if(card=="")return new(){Fact(Say("الاتصال","Connection"),Say("غير متصلة","Not connected"))};
  bool cable=!card.StartsWith("w");rows.Add(Fact(Say("الاتصال","Connection"),cable?Say("سلك","Cable"):Say("واي فاي","Wi-Fi")));
  string named=cable?"":Kept("memory/wifi/connected_ap_name");if(named!="")rows.Add(Fact(Say("اسم الشبكة","Network"),named));
  rows.Add(Fact(Say("الإنترنت","Internet"),Internet()));
  try{
   var place=NetworkInterface.GetAllNetworkInterfaces().FirstOrDefault(one=>one.Name==card)?.GetIPProperties().UnicastAddresses.FirstOrDefault(one=>one.Address.AddressFamily==AddressFamily.InterNetwork);
   if(place!=null)rows.Add(Fact(Say("عنوان الشاشة","Address"),place.Address.ToString()));
  }catch(NetworkInformationException){}
  rows.Add(Fact(Say("الراوتر","Router"),router));
  string names=string.Join("  ",Lines("/etc/resolv.conf").Where(line=>line.StartsWith("nameserver ")).Select(line=>line.Substring(11).Trim()).Take(2));if(names!="")rows.Add(Fact("DNS",names));
  return rows;
 }
 static string[] Lines(string path){try{return File.ReadAllLines(path);}catch(IOException){return Array.Empty<string>();}catch(UnauthorizedAccessException){return Array.Empty<string>();}}
}
