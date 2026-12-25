using System;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;

// Commands of the TV, run through the C library. Never System.Diagnostics.Process in the menu's process: the drawing
// library collects every child that ends, and .NET, finding its own gone, ends the whole program ("Error while reaping
// child"). Seen on the S90C on 2026-12-25.
static class Commands {
 [DllImport("libc.so.6")] static extern IntPtr popen(string command,string mode);
 [DllImport("libc.so.6")] static extern int pclose(IntPtr stream);
 [DllImport("libc.so.6")] static extern UIntPtr fread(byte[] into,UIntPtr size,UIntPtr count,IntPtr stream);
 /** What it prints; one that hangs is stopped after four seconds. Only from the library's thread. */
 public static string Run(params string[] words){
  string command=string.Join(" ",words.Select(word=>"'"+word.Replace("'","'\\''")+"'"));
  var stream=popen(command+" 2>/dev/null & p=$!; (sleep 4; kill $p) >/dev/null 2>&1 & s=$!; wait $p; kill $s 2>/dev/null","r");if(stream==IntPtr.Zero)return "";
  var text=new StringBuilder();var part=new byte[8192];
  try{while(true){int count=(int)fread(part,(UIntPtr)1,(UIntPtr)part.Length,stream).ToUInt32();if(count<=0)break;text.Append(Encoding.UTF8.GetString(part,0,count));}}finally{pclose(stream);}
  return text.ToString();
 }
}
