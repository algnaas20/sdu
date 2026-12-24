using System;
using System.Collections.Generic;
using System.IO;
// Home as the idle screen over other apps: the handshake, the ways it ends, and the way back to the separate app.
public static class IdleHostChecks {
 static void Check(bool result,string what){if(!result)throw new Exception("Idle regression: "+what);}
 public static void Run(){
  string folder=Path.Combine(Path.GetTempPath(),"sadu-idle-test-"+Guid.NewGuid());Directory.CreateDirectory(folder);
  string At(string name)=>Path.Combine(folder,"sadu-idle-"+name);
  var commands=new List<string>();bool answers=true;int waited=0;long clock=1798090384000;
  SaduIdleHost Host()=>new(folder,folder,command=>{commands.Add(command);if(answers)File.WriteAllText(At("shown"),File.ReadAllText(At("request")));},ms=>waited+=ms,()=>clock);
  try{
   var host=Host();
   Check(!host.Show()&&commands.Count==0,"a Home that never said it can is not asked");
   Console.WriteLine("PASS idle: only a Home that offers it is asked");
   File.WriteAllText(Path.Combine(folder,"idle-in-home"),"");
   Check(host.Show()&&host.Active&&host.Poll()=="","shown and quiet");
   File.WriteAllText(At("wake"),"wake");File.Delete(At("shown"));
   Check(host.Poll()=="wake"&&!host.Active&&!File.Exists(At("wake")),"wake is taken once");Check(host.Poll()=="","nothing after the end");
   Console.WriteLine("PASS idle: a key brings the last app back, once");
   Check(host.Show(),"again");File.Delete(At("shown"));
   Check(host.Poll()=="left"&&!host.Active,"going elsewhere brings nothing back");
   Console.WriteLine("PASS idle: leaving by himself brings nothing back");
   answers=false;waited=0;
   Check(!host.Show()&&!host.Active&&waited>=SaduIdleHost.AnswerMs&&!File.Exists(At("request")),"no answer");
   int asked=commands.Count;Check(!host.Show()&&commands.Count==asked,"a silent Home is not asked again");
   Console.WriteLine("PASS idle: a silent Home hands over to the separate app");
   clock+=SaduIdleHost.RefusedMs;answers=true;Check(host.Show()&&commands.Count==asked+1,"asked again after ten minutes");
   Console.WriteLine("PASS idle: a Home that was silent once gets another chance");
  }finally{Directory.Delete(folder,true);}
 }
}
