using System;
using System.Collections.Generic;
// SDU's own menu beside the watcher: started once, brought back when it ends, left alone when that does not help.
public static class MenuHostChecks {
 sealed class Fake:SaduMenuHost.IMenu{public string Language="";public bool Stopped;public bool Ended{get;set;}public int Code{get;set;}public bool Open{get;set;}public bool Hangs{get;set;}public string Heard="";public void Say(string word)=>Heard=word;public void Stop(){Stopped=true;Ended=true;}}
 static void Check(bool result,string what){if(!result)throw new Exception("Menu regression: "+what);}
 public static void Run(){
  int gone=0;long clock=1000;var started=new List<Fake>();var host=new SaduMenuHost(language=>{var menu=new Fake{Language=language};started.Add(menu);return menu;},()=>clock,15000,()=>gone++);
  void Pass(long ms,bool wanted=true,string language="ar_AE.utf8"){clock+=ms;host.Keep(wanted,language);}
  Pass(0);Check(started.Count==0,"not in the first seconds of the TV");Pass(15000);Pass(5000);Pass(5000);
  Check(started.Count==1&&started[0].Language=="ar_AE.utf8"&&!host.Open,"one menu, in the TV's language");
  started[0].Open=true;Check(host.Open,"open");Pass(5000,true,"en_US.utf8");Check(started.Count==1&&gone==0,"an open menu is not taken away for a new language");
  started[0].Open=false;Pass(5000,true,"en_US.utf8");Check(started[0].Stopped&&started.Count==2&&started[1].Language=="en_US.utf8","started anew in the new language");
  Check(host.Say("stay")&&started[1].Heard=="stay","what it is told");
  Console.WriteLine("PASS menu: one beside the watcher, in the TV's language");
  clock+=70000;started[1].Open=true;started[1].Ended=true;Check(!host.Open,"what has ended is not open");
  Pass(0,true,"en_US.utf8");Check(started.Count==2,"a moment first");Check(gone==2,"what it left undone is put right each time it goes");Pass(5000,true,"en_US.utf8");Check(started.Count==3,"brought back");
  for(int again=0;again<2;again++){started[^1].Ended=true;Pass(1000,true,"en_US.utf8");Pass(30000,true,"en_US.utf8");}
  int count=started.Count;started[^1].Ended=true;Pass(1000,true,"en_US.utf8");Pass(30000,true,"en_US.utf8");Pass(300000,true,"en_US.utf8");Check(started.Count==count,"one that keeps ending is left alone");
  Pass(300000,true,"en_US.utf8");Check(started.Count==count+1,"and tried again after ten minutes");
  Console.WriteLine("PASS menu: brought back when it ends, left alone when it keeps ending");
  clock+=70000;Pass(0,true,"en_US.utf8");started[^1].Open=true;started[^1].Hangs=true;count=started.Count;Pass(5000,true,"en_US.utf8");Check(started[^1].Stopped&&!host.Open,"one that hangs while it is open is ended");
  Pass(30000,true,"en_US.utf8");Check(started.Count==count+1,"and started anew");
  started[^1].Code=3;started[^1].Ended=true;count=started.Count;Pass(1000,true,"en_US.utf8");Pass(700000,true,"en_US.utf8");Pass(700000,true,"en_US.utf8");Check(started.Count==count,"a TV without the library is not asked again");
  Pass(5000,true,"ar_AE.utf8 no-volume");Pass(5000,true,"ar_AE.utf8 no-volume");Check(started.Count==count+1,"another choice of his is tried at once");started[^1].Code=3;started[^1].Ended=true;count=started.Count;Pass(1000,true,"ar_AE.utf8 no-volume");Pass(700000,true,"ar_AE.utf8 no-volume");Check(started.Count==count,"and left alone again");
  Pass(5000,false);Pass(5000);Check(started.Count==count+1,"asked again when he switches it off and on");
  Pass(5000,false);Check(started[^1].Stopped&&!host.Open,"Samsung's menu chosen: ours goes");Pass(700000,false);Check(started.Count==count+1,"and stays away");
  Console.WriteLine("PASS menu: gone when Samsung's is chosen, and on a TV that cannot have it");
 }
}
