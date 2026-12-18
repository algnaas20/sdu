using System;
using System.Diagnostics;
using System.Text;
using System.Threading;

// One system command with a hard time limit. A stuck command (enlightenment_info, app_launcher) is stopped with its
// children and gives "", so the watcher loop never waits on it for good and never ends because of it.
public static class SaduShell {
 public static string Run(string command,int timeoutMs=5000){
  try{
   using var process=new Process{StartInfo=new ProcessStartInfo("/bin/sh"){UseShellExecute=false,RedirectStandardOutput=true,RedirectStandardError=true}};
   process.StartInfo.ArgumentList.Add("-c");process.StartInfo.ArgumentList.Add(command);
   var output=new StringBuilder();var ended=new ManualResetEventSlim(false);
   process.OutputDataReceived+=(_,line)=>{if(line.Data==null)ended.Set();else lock(output)output.Append(line.Data).Append('\n');};
   process.ErrorDataReceived+=(_,_)=>{};
   process.Start();process.BeginOutputReadLine();process.BeginErrorReadLine();
   if(!process.WaitForExit(timeoutMs)){try{process.Kill(true);}catch{}return "";}
   // A command that leaves a background child holding the pipe returns here without waiting for that child.
   ended.Wait(500);
   lock(output)return output.ToString();
  }catch{return "";}
 }
}
