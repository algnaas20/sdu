using System;
using System.Text;
using System.Text.Json;
using System.Threading;

// A team of his scored. SDU's service watches the scores while a game is on (launcher/src/service/cameras/goals.ts); here
// the goal is weighed against his choice and what is on the screen, as a camera's notice is (SaduCameras.cs), and SDU's
// menu process shows it (menu/PrayerNotice.cs). The same rules as on Android (GoalWatch.java).
public sealed class SaduGoals {
 const long LateMs=60000;const string Home="DclHome001.Home";
 static string Pack(string text)=>Convert.ToBase64String(Encoding.UTF8.GetBytes(text??""));
 /** The word for the menu's process, or "" when nothing is to be shown. since: which goal was the last. */
 public static string Weigh(byte[] answer,long now,Func<string> front,ref long since,out bool on){
  on=false;if(answer==null)return "";
  using var all=JsonDocument.Parse(answer);var said=all.RootElement;
  if(!said.TryGetProperty("choice",out var choice)||choice.ValueKind!=JsonValueKind.Object)return "";
  on=choice.TryGetProperty("on",out var wanted)&&wanted.ValueKind==JsonValueKind.True;
  if(!said.TryGetProperty("notice",out var notice)||notice.ValueKind!=JsonValueKind.Object){since=0;return "";}
  long id=notice.GetProperty("id").GetInt64();bool news=id!=since;since=id;
  if(!news||now-notice.GetProperty("at").GetInt64()>LateMs)return "";
  string alerts=choice.TryGetProperty("alerts",out var how)?how.GetString():"";
  if(alerts!="all"&&alerts!="except"&&alerts!="home")return "";
  string app=front();if(app=="off"||alerts=="home"&&app!=Home)return "";
  if(alerts=="except"&&choice.TryGetProperty("except",out var quiet)&&quiet.ValueKind==JsonValueKind.Array)foreach(var one in quiet.EnumerateArray())if(one.GetString()==app)return "";
  return "goal "+Pack(notice.GetProperty("what").GetString())+" "+Pack(notice.GetProperty("line").GetString())+" "+Pack(notice.GetProperty("minute").GetString());
 }
 volatile bool on=false;
 /** A game of his is on: the process that shows a goal has to be there. */
 public bool On=>on;
 public void Start(Func<string> front,Action<string> say)=>new Thread(()=>{
  long since=0;
  while(true){
   bool wanted=false;long begun=Environment.TickCount64;
   // Nobody sees it on a dark screen; unasked, the service stops looking at the scores (goals.ts).
   if(on&&front()=="off"){Thread.Sleep(30000);continue;}
   try{
    var answer=SaduService.There?SaduService.Ask("cameras/goals?since="+since,40000):null;
    string word=Weigh(answer,DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),front,ref since,out wanted);if(word!="")say(word);
    if(answer!=null)on=wanted;
   }catch{}
   // Between games one question in half a minute, and nothing else.
   Thread.Sleep(wanted?Environment.TickCount64-begun<1000?1000:20:30000);
  }
 }){IsBackground=true,Name="goals"}.Start();
}
