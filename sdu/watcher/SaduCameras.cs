using System;
using System.Text;
using System.Text.Json;
using System.Threading;

// A camera saw somebody. SDU's service hears it from the owner's recorder; here it is weighed against his choice (over
// everything, not over some apps, only on Home, never) and what is on the screen, and SDU's menu process shows it
// (menu/CameraNotice.cs). The same rules as on Android (CamWatch.java). A TV without cameras is asked twice a minute.
public sealed class SaduCameras {
 const long LateMs=20000;const string Home="DclHome001.Home";
 /** The word for the menu's process, or "" when nothing is to be shown. since: which notice was the last. */
 public static string Weigh(byte[] answer,long now,Func<string> front,ref long since,out bool on){
  on=false;if(answer==null)return "";
  using var all=JsonDocument.Parse(answer);var said=all.RootElement;
  if(!said.TryGetProperty("choice",out var choice)||choice.ValueKind!=JsonValueKind.Object)return "";
  on=choice.TryGetProperty("on",out var wanted)&&wanted.ValueKind==JsonValueKind.True;
  if(!said.TryGetProperty("notice",out var notice)||notice.ValueKind!=JsonValueKind.Object){since=0;return "";}
  long id=notice.GetProperty("id").GetInt64();bool news=id!=since;since=id;
  // One from before this start, or from while the TV was asleep, is in the log and nowhere else.
  if(!on||!news||now-notice.GetProperty("at").GetInt64()>LateMs)return "";
  string alerts=choice.TryGetProperty("alerts",out var how)?how.GetString():"";string kind=notice.GetProperty("kind").GetString();
  if(alerts!="all"&&alerts!="except"&&alerts!="home"||kind!="person"&&kind!="car"&&kind!="motion")return "";
  string app=front();if(app=="off")return "";
  if(alerts=="home"&&app!=Home)return "";
  if(alerts=="except"&&choice.TryGetProperty("except",out var quiet)&&quiet.ValueKind==JsonValueKind.Array)foreach(var one in quiet.EnumerateArray())if(one.GetString()==app)return "";
  return "camera "+notice.GetProperty("channel").GetInt32()+" "+kind+" "+Convert.ToBase64String(Encoding.UTF8.GetBytes(notice.GetProperty("name").GetString()??""));
 }
 volatile bool on=false;
 /** His cameras may have something to say: the process that shows it has to be there. */
 public bool On=>on;
 /** front: the app on the screen, "off" while the screen is dark. say: a word for the menu's process. */
 public void Start(Func<string> front,Action<string> say)=>new Thread(()=>{
  long since=0;bool heard=false;
  while(true){
   bool wanted=false,before=on;long begun=Environment.TickCount64;
   // Nobody sees it on a dark screen; unasked, the service stops reading the recorder's log (service/cameras/index.ts).
   if(on&&front()=="off"){Thread.Sleep(5000);continue;}
   try{
    var answer=SaduService.There?SaduService.Ask("cameras/notice?since="+since,40000):null;heard=answer!=null;
    string word=Weigh(answer,DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),front,ref since,out wanted);if(word!="")say(word);
   }catch{}
   // A service that is just starting anew does not answer for a moment; his cameras are still his.
   on=wanted||before&&!heard;
   // An answer that comes at once again and again must not keep the processor busy.
   Thread.Sleep(wanted?Environment.TickCount64-begun<1000?1000:20:on?5000:30000);
  }
 }){IsBackground=true,Name="cameras"}.Start();
}
