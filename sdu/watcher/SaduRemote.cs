using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

// Keys pressed as the TV's own remote does, for the watcher and for SDU's menu.
public static class SaduRemote {
 [DllImport("libc.so.6",SetLastError=true)] static extern int open(string path,int flags);
 [DllImport("libc.so.6")] static extern int write(int fd,byte[] data,int size);
 [DllImport("libc.so.6")] static extern int close(int fd);
 // Down, then up.
 public static void Press(string path,ushort code){
  int fd=open(path,1);if(fd<0)return;
  try{
   foreach(int value in new[]{1,0}){
    var data=new byte[32];
    BitConverter.GetBytes((ushort)1).CopyTo(data,8);BitConverter.GetBytes(code).CopyTo(data,10);BitConverter.GetBytes(value).CopyTo(data,12);
    write(fd,data,data.Length);Thread.Sleep(60);
   }
  }finally{close(fd);}
 }
 // The remote's device that knows this key: the one of the Bluetooth remote first, then the infrared one.
 public static string Find(int code){
  string found="";
  foreach(string folder in Directory.GetDirectories("/sys/class/input","event*"))try{
   string name=File.ReadAllText(folder+"/device/name").Trim();
   if(name!="Smart Control"&&name!="wt61p807 rc device")continue;
   string[] words=File.ReadAllText(folder+"/device/capabilities/key").Trim().Split(' ');int size=IntPtr.Size*8,word=words.Length-1-code/size;
   if(word<0||(ulong.Parse(words[word],System.Globalization.NumberStyles.HexNumber)>>(code%size)&1)==0)continue;
   if(found==""||name=="Smart Control")found="/dev/input/"+Path.GetFileName(folder);
  }catch{}
  return found;
 }
}
