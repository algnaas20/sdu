using System;
using System.Text;
// A prayer is called once, at its beginning, over the apps he allowed; Home calls by itself.
public static class PrayerChecks {
 static void Check(bool result,string what){if(!result)throw new Exception("Prayer regression: "+what);}
 public static void Run(){
  const long Asr=1_800_000_000_000,Maghrib=Asr+8_400_000;const string Emby="vYmY3ACVaa.emby",Home="DclHome001.Home";
  SaduPrayers With(string alerts,bool voice=true){var all=new SaduPrayers(".");all.Take("{\"alerts\":\""+alerts+"\",\"except\":[\""+Emby+"\"],"+(voice?"\"usual\":{\"url\":\"https://x\",\"volume\":1},":"")+"\"words\":{\"title\":\"حان الآن أذان\",\"stop\":\"س\"},\"moments\":[{\"at\":"+Asr+",\"fajr\":false,\"name\":\"العصر\",\"time\":\"2:53 م\"},{\"at\":"+Maghrib+",\"fajr\":false,\"name\":\"المغرب\",\"time\":\"5:13 م\"}]}");return all;}
  var prayers=With("all");int asked=0;string Front(){asked++;return Emby;}
  Check(prayers.On&&prayers.Due(Asr-1,Front)==null&&asked==0,"nothing before its time, and nobody is asked");
  var due=prayers.Due(Asr+300,Front);Check(due!=null&&due.Name=="العصر"&&due.Voice&&asked==1,"over a film");Check(prayers.Due(Asr+700,Front)==null,"once");
  var words=SaduPrayers.Word(due).Split(' ');Check(words[0]=="prayer"&&Encoding.UTF8.GetString(Convert.FromBase64String(words[1]))=="حان الآن أذان العصر"&&Encoding.UTF8.GetString(Convert.FromBase64String(words[2]))=="2:53 م","its words");
  Check(prayers.Due(Maghrib+SaduPrayers.LateMs,Front)==null,"not after the TV slept through it");
  Check(With("all").Due(Asr,()=>Home)==null&&With("home").Due(Asr,()=>Emby)==null&&With("all").Due(Asr,()=>"off")==null,"Home calls by itself, and a dark screen is left dark");
  Check(With("except").Due(Asr,()=>Emby)==null&&With("except").Due(Asr,()=>"org.tizen.netflix-app")!=null,"not over the apps he left out");
  Check(With("off").Due(Asr,()=>Emby)==null&&!With("off").On&&!With("all",false).Due(Asr,()=>Emby).Voice,"switched off, and without a voice");
  Console.WriteLine("PASS prayers: called once, at their time, over what he allowed");
 }
}
