using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;

// Apps the owner has left are closed, so what he opens next has the memory: after the hours he chose, and one that has
// been running for more than a day already two hours after he left it. An app grows with the days: YouTube held 155 MB
// after six days and 97 MB when started anew, and took less of the processor (S90C, 2026-12-26). It opens fresh.
// Time is counted with the TV asleep as well: until 1.2.7 the count stood still in standby, and hardly ever came full.
public sealed class SaduLeftApps {
 const double Day=86400,OldAndLeft=7200,Slept=180;
 readonly Dictionary<string,double> lastSeen=new();double lastPass=double.NaN;
 /** Seconds since the TV was started, standby included. */
 public static double Now()=>double.Parse(File.ReadAllText("/proc/uptime").Split(' ')[0],System.Globalization.CultureInfo.InvariantCulture);
 [DllImport("libc.so.6")] static extern IntPtr sysconf(int name);
 /** Seconds since this process was started; 0 when it cannot be told. The TV counts 250 parts to the second, not 100. */
 public static double Age(int process,double now){
  try{string stat=File.ReadAllText("/proc/"+process+"/stat");return now-long.Parse(stat.Substring(stat.LastIndexOf(')')+2).Split(' ')[19])/(double)sysconf(2).ToInt64();}catch{return 0;}
 }
 // Only apps the owner opens are closed: never Home, the idle screen, services or Samsung's own system apps.
 public static bool Closable(string app)=>app=="org.tizen.netflix-app"||app=="org.tizen.primevideo"||app=="com.samsung.tv.cobalt-yt"||app=="org.tizen.browser"||
  (Regex.IsMatch(app,@"^[A-Za-z0-9]{10}\.[A-Za-z0-9_-]+$")&&!Regex.IsMatch(app,@"^(DclHome001|SaduIdle01|vetrotvapp)\.|\.(service|svc|watcher)$|service$",RegexOptions.IgnoreCase));
 public void Seen(string app,double now)=>lastSeen[app]=now;
 /** What is to be closed now, out of the list of running apps (app_launcher -S). */
 public List<string> Pass(string list,double now,double limit,Func<int,double> age,out string status){
  // The TV has just come back from standby: what is on its screen has not been looked at yet, so nothing is judged.
  bool slept=!(now-lastPass<=Slept);lastPass=now;
  int candidates=0;double oldest=0;var close=new List<string>();var running=new HashSet<string>();
  foreach(Match line in Regex.Matches(list,@"(?m)^\s*([A-Za-z0-9_.-]+)\s+\((\d+)\)\s*$")){
   string app=line.Groups[1].Value;running.Add(app);if(!Closable(app))continue;candidates++;
   if(!lastSeen.TryGetValue(app,out double seen)){lastSeen[app]=now;continue;}
   double left=now-seen;oldest=Math.Max(oldest,left);
   // One close per limit: an app the system starts again is not closed again until the limit passes once more.
   if(!slept&&(left>=limit||left>=OldAndLeft&&age(int.Parse(line.Groups[2].Value))>=Day)){lastSeen[app]=now;close.Add(app);}
  }
  // An app that ended starts a fresh count when it runs again, so a cold start is never closed while launching.
  foreach(string gone in lastSeen.Keys.Where(app=>!running.Contains(app)).ToList())lastSeen.Remove(gone);
  // Counts only, no app names: this is a status line, not a viewing log.
  status="limit_h="+(limit/3600)+" running="+candidates+" oldest_min="+(int)(oldest/60)+" closed="+close.Count;return close;
 }
}
