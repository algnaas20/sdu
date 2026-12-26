using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

// Keeps SDU's own menu on the remote's Settings key running beside the watcher, as a process of its own (this same file
// started with "menu"): should it ever end, the key is Samsung's again at once and nothing else notices. One that keeps
// ending is left alone for ten minutes; a TV that does not have what it needs (code 3) is not asked again. What it leaves
// undone when it ends by itself (Samsung's volume bar asked away) is put right by `gone`.
public sealed class SaduMenuHost {
 public interface IMenu { bool Ended{get;} int Code{get;} bool Open{get;} bool Hangs{get;} void Say(string word); void Stop(); }
 const long SettledMs=60000;static readonly long[] WaitMs={5000,30000,600000};
 readonly Func<string,IMenu> start;readonly Func<long> clock;readonly Action gone;
 IMenu menu;string language="";long startedAt,nextAt;readonly long firstAt;int failures;bool never;
 public SaduMenuHost(Func<string,IMenu> start,Func<long> clock,long firstAfterMs,Action gone=null){this.start=start;this.clock=clock;this.gone=gone;nextAt=firstAt=clock()+firstAfterMs;}
 // While it is open, a change of the picture is the owner's own.
 public bool Open=>menu!=null&&!menu.Ended&&menu.Open;
 /** One word to the menu's process; false when there is none to hear it. */
 public bool Say(string word){if(menu==null||menu.Ended)return false;menu.Say(word);return true;}
 /** words: the TV's language, then what is left out ("no-menu", "no-volume"). */
 public void Keep(bool wanted,string words){
  // Another choice of his: what this TV could not do before is asked again.
  if(menu==null&&words!=language){language=words;failures=0;never=false;nextAt=Math.Min(nextAt,Math.Max(clock(),firstAt));}
  if(menu!=null&&menu.Ended){
   if(menu.Code==3)never=true;
   Lost();
  }
  // Open and silent: it holds the arrows and OK, and the app behind gets none of them.
  if(menu!=null&&menu.Open&&menu.Hangs){menu.Stop();Lost();}
  // The names in it are the TV's own, in the language it had when the menu started.
  if(menu!=null&&(!wanted||words!=language&&!menu.Open)){menu.Stop();menu=null;gone?.Invoke();nextAt=clock();}
  if(!wanted){failures=0;never=false;return;}
  if(menu!=null||never||clock()<nextAt)return;
  language=words;startedAt=clock();
  try{menu=start(language);}catch{menu=null;}
  if(menu==null){failures++;nextAt=clock()+WaitMs[Math.Min(failures,WaitMs.Length-1)];}
 }
 void Lost(){failures=clock()-startedAt>=SettledMs?0:failures+1;nextAt=clock()+WaitMs[Math.Min(failures,WaitMs.Length-1)];menu=null;gone?.Invoke();}
 public void Stop(){menu?.Stop();menu=null;}

 [DllImport("libvconf.so.0")] static extern IntPtr vconf_get_str(string key);
 [DllImport("libc.so.6")] static extern void free(IntPtr text);
 // "ar_AE.utf8", as Samsung's own menu reads it.
 public static string TvLanguage(){
  try{IntPtr text=vconf_get_str("db/menu_widget/language");if(text==IntPtr.Zero)return "en_US.utf8";string language=Marshal.PtrToStringAnsi(text);free(text);return string.IsNullOrEmpty(language)?"en_US.utf8":language;}catch{return "en_US.utf8";}
 }
 // Beside the program itself lies what starts it (SaduMotionIdle.runtimeconfig.json).
 public static IMenu StartOnTv(string language)=>new Running(typeof(SaduMenuHost).Assembly.Location,language);
 sealed class Running:IMenu {
  readonly Process process;volatile bool open=false;long heard=0;
  public Running(string program,string language){
   var start=new ProcessStartInfo("/usr/bin/dotnet"){UseShellExecute=false,RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true};
   foreach(string word in (program+"\nmenu\n"+language.Replace(' ','\n')).Split('\n'))start.ArgumentList.Add(word);
   foreach(var (name,value) in new[]{("XDG_RUNTIME_DIR","/run"),("WAYLAND_DISPLAY","wayland-0"),("ELM_DISPLAY","wl"),("ELM_ENGINE","wayland_shm"),("ELM_ACCEL","none"),("DOTNET_gcConcurrent","0"),("DOTNET_GCConserveMemory","7"),("DOTNET_TieredPGO","0")})start.Environment[name]=value;
   process=new Process{StartInfo=start};
   process.OutputDataReceived+=(_,line)=>{Interlocked.Exchange(ref heard,Environment.TickCount64);if(line.Data=="open")open=true;else if(line.Data=="closed"||line.Data==null)open=false;};
   process.ErrorDataReceived+=(_,_)=>{};
   process.Start();process.BeginOutputReadLine();process.BeginErrorReadLine();
  }
  // While it is open it says so every second.
  public bool Hangs=>open&&Environment.TickCount64-Interlocked.Read(ref heard)>8000;
  public bool Open=>open;public bool Ended=>process.HasExited;public int Code=>process.HasExited?process.ExitCode:0;
  public void Say(string word){try{process.StandardInput.WriteLine(word);process.StandardInput.Flush();}catch{}}
  // The end of its input tells it to go; one that hangs is ended.
  public void Stop(){try{process.StandardInput.Close();if(!process.WaitForExit(1500))process.Kill();}catch{}process.Dispose();}
 }
}
