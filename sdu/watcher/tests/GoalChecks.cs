using System;
using System.Linq;
using System.Text;
// A goal is told over what he allowed, once, and only while it is news.
public static class GoalChecks {
 static void Check(bool result,string what){if(!result)throw new Exception("Goal regression: "+what);}
 public static void Run(){
  const long Now=1_800_000_000_000;long since=0;bool on;
  byte[] Said(long id,string alerts="all",string except="",long at=Now-500)=>Encoding.UTF8.GetBytes("{\"notice\":{\"what\":\"هدف! الهلال\",\"line\":\"الهلال 2 - 1 النصر\",\"minute\":\"63'\",\"at\":"+at+",\"id\":"+id+"},\"choice\":{\"on\":true,\"alerts\":\""+alerts+"\",\"except\":["+except+"]}}");
  string Weigh(byte[] answer,string front="vYmY3ACVaa.emby")=>SaduGoals.Weigh(answer,Now,()=>front,ref since,out on);
  var word=Weigh(Said(1)).Split(' ');Check(word.Length==4&&word[0]=="goal"&&string.Join("|",word.Skip(1).Select(part=>Encoding.UTF8.GetString(Convert.FromBase64String(part))))=="هدف! الهلال|الهلال 2 - 1 النصر|63'"&&since==1,"whose, the score and the minute");
  Check(Weigh(Said(1))==""&&on,"once");Check(Weigh(Said(2,at:Now-120000))==""&&since==2,"an old one is no news");
  Check(Weigh(Said(3,"home"))==""&&Weigh(Said(4,"home"),"DclHome001.Home")!="","only on Home");
  Check(Weigh(Said(5,"except","\"vYmY3ACVaa.emby\""))==""&&Weigh(Said(6,"except","\"vYmY3ACVaa.emby\""),"org.tizen.netflix-app")!="","not over the apps he left out");
  Check(Weigh(Said(7,"off"))==""&&Weigh(Said(8),"off")=="","switched off, and nothing on a dark screen");
  Check(Weigh(null)==""&&!on&&Weigh(Encoding.UTF8.GetBytes("{\"error\":\"Unknown\"}"))==""&&!on,"a service from before this");
  Console.WriteLine("PASS goals: told once, over what he allowed, while it is news");
 }
}
