using System;
using System.Collections.Generic;
// Apps he has left: closed after his hours, an old one sooner, never the one on the screen nor right after standby.
public static class LeftAppsChecks {
 static void Check(bool result,string what){if(!result)throw new Exception("Left apps regression: "+what);}
 public static void Run(){
  const string YouTube="com.samsung.tv.cobalt-yt",Emby="vYmY3ACVaa.emby";const double Hour=3600;
  string list="\t  "+YouTube+" (11)\n\t  "+Emby+" (12)\n\t  DclHome001.Home (13)\n\t  org.tizen.volume-app (14)\n";
  double now=1000;var ages=new Dictionary<int,double>{{11,0},{12,0}};SaduLeftApps apps=new();
  List<string> Minutes(int count,string front=""){var closed=new List<string>();for(int i=0;i<count;i++){now+=60;if(front!="")apps.Seen(front,now);closed.AddRange(apps.Pass(list,now,12*Hour,process=>ages[process],out _));}return closed;}
  Check(Minutes(11*60,YouTube).Count==0,"nothing before his hours are over");
  var late=Minutes(61,YouTube);Check(late.Count==1&&late[0]==Emby,"the one he left, not the one on the screen");
  Check(Minutes(11*60,YouTube).Count==0,"one the system started again is left alone for as long");
  Console.WriteLine("PASS left apps: closed after his hours, never the one on the screen");
  apps=new();ages[11]=30*Hour;Minutes(1);Check(Minutes(118).Count==0,"an old one too stays for two hours");
  var old=Minutes(3);Check(old.Count==1&&old[0]==YouTube,"one that ran for a day is closed after two hours");
  apps=new();Minutes(5);now+=9*Hour;Check(Minutes(1).Count==0,"nothing in the first look after standby");
  Check(Minutes(1,YouTube).Count==0,"what he sees when the TV comes on stays");
  apps=new();Minutes(5);now+=9*Hour;Minutes(1);var woke=Minutes(1);Check(woke.Count==1&&woke[0]==YouTube,"the night counts");
  Check(SaduLeftApps.Closable("org.tizen.primevideo")&&!SaduLeftApps.Closable("DclHome001.Home")&&!SaduLeftApps.Closable("org.tizen.tv-viewer")&&!SaduLeftApps.Closable("vetrotvapp.svc"),"only what he opens himself");
  Console.WriteLine("PASS left apps: an old one goes sooner, and the hours of standby count");
 }
}
