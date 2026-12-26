using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;

// When a prayer begins over an app: with the adhan Home comes to the front and calls (SaduIdleHost, named "prayer"),
// without a voice SDU's menu process shows a notice over the film (menu/PrayerNotice.cs). While Home is on the screen
// the page calls by itself. The plan is Home's: two weeks of prayers (launcher/src/shared/prayer/prayerCall.ts).
public sealed class SaduPrayers {
 public const long LateMs=90000;const string Home="DclHome001.Home";
 public sealed class Moment{public long At;public string Title="",Name="",Time="",Stop="";public bool Voice;}
 readonly string file;string known="";DateTime written;long called=0;List<Moment> moments=new();string alerts="off";HashSet<string> except=new();
 public SaduPrayers(string root)=>file=Path.Combine(root,"prayer-plan");
 /** His choice may want the process that shows the notice. */
 public bool On=>alerts!="off"&&moments.Count>0;
 /** Reads the plan when Home has written another one. */
 public void Look(){
  try{var now=File.GetLastWriteTimeUtc(file);if(now==written)return;written=now;string text=File.ReadAllText(file).Trim();if(text==known)return;known=text;Take(Encoding.UTF8.GetString(Convert.FromBase64String(text)));}
  catch{alerts="off";moments=new();}
 }
 public void Take(string plan){
  using var all=JsonDocument.Parse(plan);var root=all.RootElement;
  alerts=root.GetProperty("alerts").GetString();except=root.GetProperty("except").EnumerateArray().Select(one=>one.GetString()).ToHashSet();
  var words=root.GetProperty("words");string title=words.GetProperty("title").GetString(),stop=words.GetProperty("stop").GetString();bool voice=root.TryGetProperty("usual",out _);
  moments=root.GetProperty("moments").EnumerateArray().Select(one=>new Moment{At=one.GetProperty("at").GetInt64(),Name=one.GetProperty("name").GetString(),Time=one.GetProperty("time").GetString(),Title=title,Stop=stop,Voice=voice}).ToList();
 }
 /** The prayer that begins now over this app; null when none does, or when it is not for the watcher. front is asked only then. */
 public Moment Due(long now,Func<string> front){
  if(alerts=="off")return null;
  var due=moments.FirstOrDefault(one=>one.At<=now&&now-one.At<LateMs&&one.At>called);if(due==null)return null;
  called=due.At;string app=front();
  // A dark screen hears nothing; Home calls by itself.
  if(app=="off"||app==Home||alerts=="home"||alerts=="except"&&except.Contains(app))return null;
  return due;
 }
 static string Pack(string text)=>Convert.ToBase64String(Encoding.UTF8.GetBytes(text));
 /** The word for the menu's process. */
 public static string Word(Moment one)=>"prayer "+Pack(one.Title+" "+one.Name)+" "+Pack(one.Time);
}
