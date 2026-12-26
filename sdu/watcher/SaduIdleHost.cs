using System;
using System.IO;

// The idle screen over another app is Home itself (launcher/src/platform/tizen/saduIdleHost.ts): already in memory, its
// data ready, brought by every update. The watcher writes a request, brings Home to the front and waits for the same
// token. A Home that does not answer (an older version, a page still starting) is left alone for ten minutes, and the
// separate SaduIdle01 app takes over meanwhile. Once it was for the rest of the run: one slow start switched the idle
// screen off for days.
public sealed class SaduIdleHost {
 public const int AnswerMs=5000;public const long RefusedMs=600000;
 readonly string folder,flag;readonly Action<string> shell;readonly Action<int> wait;readonly Func<long> clock;
 long refusedUntil=0;
 readonly string name;
 /** name: "idle", or "prayer" for the adhan (SaduPrayers.cs), which comes up the same way. */
 public SaduIdleHost(string root,string folder,Action<string> shell,Action<int> wait,Func<long> clock,string name="idle"){this.name=name;this.folder=folder;this.shell=shell;this.wait=wait;this.clock=clock;flag=Path.Combine(root,"idle-in-home");}
 string At(string name)=>Path.Combine(folder,"sadu-"+this.name+"-"+name);
 static void Drop(string path){try{File.Delete(path);}catch{}}
 static string Text(string path){try{return File.ReadAllText(path).Trim();}catch{return "";}}
 public bool Active{get;private set;}
 public bool Available=>clock()>=refusedUntil&&File.Exists(flag);
 // Home shows the idle screen; false when it cannot.
 public bool Show(){
  if(!Available)return false;
  string token=clock().ToString();
  Drop(At("shown"));Drop(At("wake"));File.WriteAllText(At("request"),token);
  shell("app_launcher -s DclHome001.Home >/dev/null 2>&1");
  for(int waited=0;waited<AnswerMs;waited+=250){
   if(Text(At("shown"))==token){Active=true;return true;}
   wait(250);
  }
  Drop(At("request"));refusedUntil=clock()+RefusedMs;return false;
 }
 // "" while it is up; "wake" when a key asked for the last app back; "left" when the owner went elsewhere himself.
 public string Poll(){
  if(!Active)return "";
  if(File.Exists(At("wake"))){End();return "wake";}
  if(!File.Exists(At("shown"))){End();return "left";}
  return "";
 }
 public void End(){Active=false;Drop(At("shown"));Drop(At("wake"));Drop(At("request"));}
}
