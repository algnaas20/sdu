using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

// Uses the TV's introspected native AVOC interface, including array-valued calibration controls.
// No image processing, network polling, or shell process per setting.
public sealed class SaduNativePicture {
 const string Gio="libgio-2.0.so.0", Glib="libglib-2.0.so.0";
 const string Bus="org.tizen.tv.avoc", Path="/org/tizen/tv/avoc", Interface="org.tizen.tv.avoc.AvOutputControl";
 [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void Signal(IntPtr connection,IntPtr sender,IntPtr path,IntPtr iface,IntPtr name,IntPtr parameters,IntPtr user);
 [DllImport(Gio)] static extern IntPtr g_bus_get_sync(int bus,IntPtr cancellable,out IntPtr error);
 [DllImport(Gio)] static extern uint g_dbus_connection_signal_subscribe(IntPtr connection,string sender,string iface,string member,string path,IntPtr arg0,int flags,Signal callback,IntPtr user,IntPtr destroy);
 [DllImport(Gio)] static extern IntPtr g_dbus_connection_call_sync(IntPtr connection,string bus,string path,string iface,string method,IntPtr parameters,IntPtr replyType,int flags,int timeout,IntPtr cancellable,out IntPtr error);
 [DllImport(Glib)] static extern void g_error_free(IntPtr error);
 [DllImport(Glib)] static extern IntPtr g_variant_new_int32(int value);
 [DllImport(Glib)] static extern IntPtr g_variant_new_byte(byte value);
 [DllImport(Glib)] static extern IntPtr g_variant_type_new(string type);
 [DllImport(Glib)] static extern IntPtr g_variant_new_fixed_array(IntPtr type,int[] data,UIntPtr count,UIntPtr elementSize);
 [DllImport(Glib)] static extern IntPtr g_variant_new_tuple(IntPtr[] children,UIntPtr count);
 [DllImport(Glib)] static extern UIntPtr g_variant_n_children(IntPtr variant);
 [DllImport(Glib)] static extern IntPtr g_variant_get_child_value(IntPtr variant,UIntPtr index);
 [DllImport(Glib)] static extern IntPtr g_variant_get_type_string(IntPtr variant);
 [DllImport(Glib)] static extern int g_variant_get_int32(IntPtr variant);
 [DllImport(Glib)] static extern byte g_variant_get_byte(IntPtr variant);
 [DllImport(Glib)] static extern IntPtr g_variant_get_fixed_array(IntPtr variant,out UIntPtr count,UIntPtr elementSize);
 [DllImport(Glib)] static extern void g_variant_unref(IntPtr variant);
 [DllImport(Glib)] static extern bool g_main_context_iteration(IntPtr context,bool mayBlock);
 readonly IntPtr connection,integerType;
 readonly Signal onSignal;
 readonly System.Diagnostics.Stopwatch age=System.Diagnostics.Stopwatch.StartNew();
 bool dirty=true,reported=false;string context="";
 Dictionary<string,int> cached=new();
 public SaduNativePicture(){
  connection=g_bus_get_sync(1,IntPtr.Zero,out var error);if(error!=IntPtr.Zero)g_error_free(error);
  if(connection==IntPtr.Zero)throw new InvalidOperationException("Native picture bus unavailable");
  integerType=g_variant_type_new("i");
  onSignal=(c,s,p,i,n,v,u)=>dirty=reported=true;
  foreach(string member in new[]{"PictureSettingChanged","PictureModeChanged","HdrModeChanged","ColorSpaceChanged","BacklightChanged","BrightnessChanged","ColorStrengthChanged","ContrastChanged","SharpnessChanged","ColorTintChanged"})
   g_dbus_connection_signal_subscribe(connection,Bus,Interface,member,Path,IntPtr.Zero,0,onSignal,IntPtr.Zero,IntPtr.Zero);
 }
 public void Invalidate()=>dirty=true;
 public bool Reported(){Pump();bool now=reported;reported=false;return now;}
 public void Pump(){for(int i=0;i<64&&g_main_context_iteration(IntPtr.Zero,false);i++){} }
 public bool Do(string method,params object[] arguments)=>Call(method,arguments)!=null;
 int[] Call(string method,params object[] arguments){
  var children=new IntPtr[arguments.Length];
  for(int i=0;i<arguments.Length;i++){
   if(arguments[i] is int[] array)children[i]=g_variant_new_fixed_array(integerType,array,(UIntPtr)array.Length,(UIntPtr)4);
   else if(arguments[i] is byte octet)children[i]=g_variant_new_byte(octet);
   else children[i]=g_variant_new_int32((int)arguments[i]);
  }
  var tuple=g_variant_new_tuple(children,(UIntPtr)children.Length);
  var reply=g_dbus_connection_call_sync(connection,Bus,Path,Interface,method,tuple,IntPtr.Zero,0,1200,IntPtr.Zero,out var error);
  if(error!=IntPtr.Zero)g_error_free(error);
  if(reply==IntPtr.Zero)return null;
  try{
   int count=(int)g_variant_n_children(reply).ToUInt32();if(count<1)return null;
   var status=g_variant_get_child_value(reply,(UIntPtr)(count-1));int code=g_variant_get_int32(status);g_variant_unref(status);if(code!=0)return null;
   if(count==1)return Array.Empty<int>();
   var value=g_variant_get_child_value(reply,UIntPtr.Zero);
   try{
    string type=Marshal.PtrToStringAnsi(g_variant_get_type_string(value));
    if(type=="i")return new[]{g_variant_get_int32(value)};
    if(type=="y")return new[]{(int)g_variant_get_byte(value)};
    if(type=="ai"){
     var address=g_variant_get_fixed_array(value,out var length,(UIntPtr)4);int n=(int)length.ToUInt32();if(n<0||n>256)return null;
     var values=new int[n];if(n>0)Marshal.Copy(address,values,0,n);return values;
    }
    return null;
   }finally{g_variant_unref(value);}
  }finally{g_variant_unref(reply);}
 }
 sealed class Field {
  public string Key,Get,Set;public bool NoSave,SaveFirst,Byte;
  public Field(string key,string suffix,bool noSave=false,bool saveFirst=false,bool octet=false){Key=key;Get="Get"+suffix;Set="Set"+suffix;NoSave=noSave;SaveFirst=saveFirst;Byte=octet;}
 }
 static readonly Field[] Fields={
  new("brightness","Brightness"),new("tint","ColorTint",octet:true),
  new("gamma","Gamma"),new("gammaConfig","GammaConfig",saveFirst:true),
  new("colorSpace","ColorSpace"),new("colorSpaceConfig","ColorSpaceConfig",saveFirst:true),
  new("peakBrightness","PeakBrightness"),new("blackTone","BlackTone"),
  new("filmMode","FilmMode"),new("cleanView","DigitalCleanView"),new("mpegNoise","MpegNoiseFilter"),
  new("clearMotion","LedClearMotion"),new("judderReduction","JuddlerReduction",saveFirst:true,octet:true),
  new("hdrToneMapping","HdrToneMapping",noSave:true),new("hdr10PlusMode","Hdr10PlusMode",saveFirst:true),
  new("colorBooster","ColorBoosterMode"),new("autoHdrRemastering","AutoHdrRemastering"),
  new("white20Enabled","20pWhiteBalance"),
 };
 void ReadArray(Dictionary<string,int> values,string prefix,string method,int length,params object[] args){
  var array=Call(method,args);if(array==null||array.Length!=length)return;
  for(int i=0;i<length;i++)values[prefix+"."+i]=array[i];
 }
 public void Merge(Dictionary<string,int> values){
  Pump();string next=values.GetValueOrDefault("picture")+"|"+values.GetValueOrDefault("rawHdr",values.GetValueOrDefault("hdr"));
  if(dirty||next!=context||age.Elapsed.TotalSeconds>=30){
   dirty=false;var result=new Dictionary<string,int>();
   foreach(var field in Fields){var read=field.NoSave?Call(field.Get):Call(field.Get,0);if(read!=null&&read.Length==1)result[field.Key]=read[0];}
   ReadArray(result,"white2","GetWhiteBalance",6);
   for(int color=0;color<6;color++)ReadArray(result,"gamut"+color,"GetColorSpaceCustomRgb",3,color);
   for(int interval=1;interval<=20;interval++)for(int rgb=0;rgb<3;rgb++){
    var read=Call("Get20pWhiteBalanceByInterval",interval,rgb,0);
    if(read!=null&&read.Length==1)result["white20."+interval+"."+rgb]=read[0];
   }
   cached=result;context=next;age.Restart();Pump();
  }
  foreach(var pair in cached)values[pair.Key]=pair.Value;
 }
 static int[] ArrayFrom(Dictionary<string,int> values,string prefix,int length){var array=new int[length];for(int i=0;i<length;i++)if(!values.TryGetValue(prefix+"."+i,out array[i]))return null;return array;}
 static bool Equal(int[] a,int[] b){if(a==null||b==null||a.Length!=b.Length)return false;for(int i=0;i<a.Length;i++)if(a[i]!=b[i])return false;return true;}
 public bool Apply(Dictionary<string,int> values,Dictionary<string,int> actual){
  bool ok=true;
  foreach(var field in Fields){
   if(field.Key=="white20Enabled")continue;
   if(!values.TryGetValue(field.Key,out int value)||actual.TryGetValue(field.Key,out int old)&&old==value)continue;
   object scalar=field.Byte?(object)checked((byte)value):value;
   int[] result=field.NoSave?Call(field.Set,scalar):(field.SaveFirst?Call(field.Set,1,scalar):Call(field.Set,scalar,1));
   ok&=result!=null;
  }
  var wb=ArrayFrom(values,"white2",6);if(wb!=null&&!Equal(wb,ArrayFrom(actual,"white2",6)))ok&=Call("SetWhiteBalance",(object)wb)!=null;
  for(int color=0;color<6;color++){
   var array=ArrayFrom(values,"gamut"+color,3);if(array!=null&&!Equal(array,ArrayFrom(actual,"gamut"+color,3)))ok&=Call("SetColorSpaceCustomRgb",color,array)!=null;
  }
  bool pointChanges=false;
  for(int interval=1;interval<=20;interval++)for(int rgb=0;rgb<3;rgb++){
   string key="white20."+interval+"."+rgb;
   if(values.TryGetValue(key,out int value)&&(!actual.TryGetValue(key,out int old)||old!=value))pointChanges=true;
  }
  if(pointChanges&&actual.GetValueOrDefault("white20Enabled")==0)ok&=Call("Set20pWhiteBalance",1,1)!=null;
  for(int interval=1;interval<=20;interval++)for(int rgb=0;rgb<3;rgb++){
   string key="white20."+interval+"."+rgb;
   if(values.TryGetValue(key,out int value)&&(!actual.TryGetValue(key,out int old)||old!=value))ok&=Call("Set20pWhiteBalanceByInterval",interval,rgb,value,1)!=null;
  }
  if(values.TryGetValue("white20Enabled",out int enabled)&&(pointChanges||actual.GetValueOrDefault("white20Enabled")!=enabled))ok&=Call("Set20pWhiteBalance",enabled,1)!=null;
  dirty=true;return ok;
 }
}
