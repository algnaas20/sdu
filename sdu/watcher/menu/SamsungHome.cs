using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;

// Is Samsung's own Home on the screen? There the Settings key opens Samsung's menu, as he asked: SDU's belongs to SDU.
static class SamsungHome {
 [DllImport("libvconf.so.0")] static extern int vconf_get_int(string key,out int value);
 /** What the TV says, read in no time. It can be left on by mistake while an app is in front (see SaduAppProfiles). */
 public static bool Said{get{try{return vconf_get_int("memory/avoc/home_shown",out int shown)==0&&shown==1;}catch{return false;}}}
 static readonly Regex Home=new(@"com\.samsung\.tv\.(csfs|homeupdateview|gamehome|ambient|home\.|coba\.)"),Panel=new(@"com\.samsung\.tv\.quick|org\.tizen\.menu");
 /** What is in front in truth, a tenth of a second of work; null while one of Samsung's panels lies over it. */
 public static bool? InFront(){
  foreach(string line in Commands.Run("enlightenment_info","-topvwins").Split('\n')){
   var fields=Regex.Split(line.Trim(),@"\s+");
   if(fields.Length<18||!int.TryParse(fields[3],out int process)||process<=0||!Regex.IsMatch(line,@"\b1920\s+1080\b")||!Regex.IsMatch(line,@"\b(?:DV|CL)\b"))continue;
   string app;try{app=File.ReadAllText("/proc/"+process+"/cmdline");}catch{return false;}
   return Panel.IsMatch(app)?null:Home.IsMatch(app);
  }
  return false;
 }
}
