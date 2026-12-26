using System;
using System.IO;
using System.Net.Sockets;
using System.Text;

// Asks SDU's own background service on this TV (launcher/src/service/cameras). It answers only to who can read the key it
// leaves in the app's private folder; a new key comes with each start of the service, so it is read each time.
public static class SaduService {
 const string Key="/opt/usr/home/owner/apps_rw/DclHome001/data/sdu-cameras-key.txt";const int Port=47790,Most=4*1024*1024;
 public static bool There=>File.Exists(Key);
 /** What it answers; null when it does not. path: "cameras/notice?since=3". */
 public static byte[] Ask(string path,int timeoutMs,string body=null){
  try{
   string key=File.ReadAllText(Key).Trim();foreach(char letter in key)if(!char.IsLetterOrDigit(letter))return null;if(key=="")return null;
   using var line=new TcpClient{ReceiveTimeout=timeoutMs,SendTimeout=3000};line.Connect("127.0.0.1",Port);using var stream=line.GetStream();
   byte[] said=Encoding.UTF8.GetBytes(body??"");
   // The older way of asking: the answer ends with the connection, and comes in one piece.
   string head=(body==null?"GET":"POST")+" /"+path+(path.Contains('?')?"&":"?")+"key="+key+" HTTP/1.0\r\nHost: 127.0.0.1\r\n"+(body==null?"":"Content-Length: "+said.Length+"\r\n")+"\r\n";
   stream.Write(Encoding.ASCII.GetBytes(head));stream.Write(said);
   using var all=new MemoryStream();var part=new byte[16384];int count;while((count=stream.Read(part,0,part.Length))>0){all.Write(part,0,count);if(all.Length>Most)return null;}
   return Body(all.ToArray());
  }catch{return null;}
 }
 /** The part after the empty line of an answer that says 200. */
 public static byte[] Body(byte[] answer){
  for(int at=0;at+3<answer.Length;at++)if(answer[at]==13&&answer[at+1]==10&&answer[at+2]==13&&answer[at+3]==10){
   string first=Encoding.ASCII.GetString(answer,0,Math.Min(at,24));int space=first.IndexOf(' ');
   return space>0&&first.Substring(space+1).StartsWith("200")?answer[(at+4)..]:null;
  }
  return null;
 }
}
