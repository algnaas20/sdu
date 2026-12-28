using System;
using System.Text;
// What a camera saw is shown over what he allowed, once, and only while it is news.
public static class CameraChecks {
 static void Check(bool result,string what){if(!result)throw new Exception("Camera regression: "+what);}
 public static void Run(){
  const long Now=1_800_000_000_000;long since=0;bool on;
  byte[] Said(long id,string alerts="all",string except="",string kind="person",long at=Now-500,bool wanted=true)=>Encoding.UTF8.GetBytes("{\"notice\":{\"channel\":3,\"kind\":\""+kind+"\",\"at\":"+at+",\"id\":"+id+",\"name\":\"الحوش\"},\"choice\":{\"alerts\":\""+alerts+"\",\"except\":["+except+"],\"on\":"+(wanted?"true":"false")+"}}");
  string Weigh(byte[] answer,string front="vYmY3ACVaa.emby")=>SaduCameras.Weigh(answer,Now,()=>front,ref since,out on);
  string word=Weigh(Said(1));Check(word.StartsWith("camera 3 person ")&&Encoding.UTF8.GetString(Convert.FromBase64String(word.Split(' ')[3]))=="الحوش"&&since==1,"a person over a film");
  Check(Weigh(Said(1))==""&&on,"once");Check(Weigh(Said(2,kind:"car")).StartsWith("camera 3 car "),"a car");
  Check(Weigh(Said(3,kind:"motion")).StartsWith("camera 3 motion ")&&Weigh(Said(2,kind:"else"))=="","anything that moves, and nothing unknown");
  Check(Weigh(Said(3,at:Now-60000))==""&&since==3,"what is a minute old is no news");
  Check(Weigh(Said(4,"home"))==""&&Weigh(Said(5,"home"),"DclHome001.Home")!="","only on Home");
  Check(Weigh(Said(6,"except","\"vYmY3ACVaa.emby\""))==""&&Weigh(Said(7,"except","\"vYmY3ACVaa.emby\""),"org.tizen.netflix-app")!="","not over the apps he left out");
  Check(Weigh(Said(8,"off"))==""&&Weigh(Said(9,wanted:false))==""&&!on,"switched off");Check(Weigh(Said(10),"off")=="","nothing on a dark screen");
  Check(Weigh(null)==""&&!on&&Weigh(Encoding.UTF8.GetBytes("{\"choice\":{\"on\":true}}"))==""&&on&&since==0,"the service starts anew");
  Check(Weigh(Said(1))!="","and counts from one again");
  Check(Encoding.ASCII.GetString(SaduService.Body(Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nA: b\r\n\r\n{}")))=="{}"&&SaduService.Body(Encoding.ASCII.GetBytes("HTTP/1.1 403 No\r\n\r\n{}"))==null,"only a good answer");
  Console.WriteLine("PASS cameras: shown once, over what he allowed, while it is news");
 }
}
