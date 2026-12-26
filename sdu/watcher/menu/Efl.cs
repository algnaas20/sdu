using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

// The TV's own drawing library, called straight from C#: a see-through window over whatever is on screen, pictures,
// text, and the remote's keys. Nothing of Samsung's is copied or changed for it.
static class Efl {
 const string Elm="libelementary.so.1",Evas="libevas.so.1",Core="libecore.so.1",Input="libecore_input.so.1",Util="libcapi-ui-efl-util.so.0";
 public delegate byte Task(IntPtr data);
 public delegate byte Handler(IntPtr data,int type,IntPtr info);
 public delegate void Call(IntPtr data);
 [DllImport(Elm)] public static extern int elm_init(int argc,IntPtr argv);
 [DllImport(Elm)] public static extern void elm_policy_set(uint policy,int value);
 [DllImport(Elm)] public static extern IntPtr elm_win_add(IntPtr parent,string name,int type);
 [DllImport(Elm)] public static extern void elm_win_alpha_set(IntPtr window,byte alpha);
 [DllImport(Elm)] public static extern void elm_win_title_set(IntPtr window,string title);
 [DllImport(Elm)] public static extern void elm_win_borderless_set(IntPtr window,byte value);
 [DllImport(Elm)] public static extern void elm_win_prop_focus_skip_set(IntPtr window,byte value);
 [DllImport(Elm)] public static extern void elm_win_aux_hint_add(IntPtr window,string hint,string value);
 [DllImport(Elm)] public static extern byte elm_win_keygrab_set(IntPtr window,string key,ulong modifiers,ulong not,int priority,int mode);
 [DllImport(Elm)] public static extern byte elm_win_keygrab_unset(IntPtr window,string key,ulong modifiers,ulong not);
 [DllImport(Util)] public static extern int efl_util_set_notification_window_level(IntPtr window,int level);
 [DllImport(Evas)] public static extern IntPtr evas_object_evas_get(IntPtr item);
 [DllImport(Evas)] public static extern IntPtr evas_object_rectangle_add(IntPtr evas);
 [DllImport(Evas)] public static extern IntPtr evas_object_image_filled_add(IntPtr evas);
 [DllImport(Evas)] public static extern void evas_object_image_file_set(IntPtr item,string file,string key);
 [DllImport(Evas)] public static extern void evas_object_image_load_size_set(IntPtr item,int width,int height);
 [DllImport(Evas)] public static extern void evas_object_image_border_set(IntPtr item,int left,int right,int top,int bottom);
 [DllImport(Evas)] public static extern IntPtr evas_object_text_add(IntPtr evas);
 [DllImport(Evas)] static extern void evas_object_text_text_set(IntPtr item,byte[] text);
 [DllImport(Evas)] public static extern void evas_object_text_font_set(IntPtr item,string font,int size);
 [DllImport(Evas)] public static extern void evas_object_text_style_set(IntPtr item,int style);
 [DllImport(Evas)] public static extern void evas_object_text_outline_color_set(IntPtr item,int red,int green,int blue,int alpha);
 [DllImport(Evas)] public static extern void evas_object_text_ellipsis_set(IntPtr item,double ellipsis);
 [DllImport(Evas)] public static extern IntPtr evas_object_textblock_add(IntPtr evas);
 [DllImport(Evas)] public static extern IntPtr evas_textblock_style_new();
 [DllImport(Evas)] public static extern void evas_textblock_style_set(IntPtr style,string text);
 [DllImport(Evas)] public static extern void evas_object_textblock_style_set(IntPtr item,IntPtr style);
 [DllImport(Evas)] static extern void evas_object_textblock_text_markup_set(IntPtr item,byte[] text);
 [DllImport(Evas)] public static extern void evas_object_textblock_size_formatted_get(IntPtr item,out int width,out int height);
 [DllImport(Evas)] public static extern void evas_object_color_set(IntPtr item,int red,int green,int blue,int alpha);
 [DllImport(Evas)] public static extern void evas_object_move(IntPtr item,int x,int y);
 [DllImport(Evas)] public static extern void evas_object_resize(IntPtr item,int width,int height);
 [DllImport(Evas)] public static extern void evas_object_geometry_get(IntPtr item,out int x,out int y,out int width,out int height);
 [DllImport(Evas)] public static extern void evas_object_show(IntPtr item);
 [DllImport(Evas)] public static extern void evas_object_hide(IntPtr item);
 [DllImport(Evas)] public static extern void evas_object_raise(IntPtr item);
 [DllImport(Evas)] public static extern void evas_object_del(IntPtr item);
 [DllImport(Evas)] public static extern void evas_object_clip_set(IntPtr item,IntPtr clip);
 [DllImport(Core)] public static extern void ecore_main_loop_begin();
 [DllImport(Core)] public static extern void ecore_main_loop_quit();
 [DllImport(Core)] public static extern void ecore_main_loop_thread_safe_call_async(Call call,IntPtr data);
 [DllImport(Core)] public static extern IntPtr ecore_timer_add(double seconds,Task task,IntPtr data);
 [DllImport(Core)] public static extern IntPtr ecore_timer_del(IntPtr timer);
 [DllImport(Core)] public static extern IntPtr ecore_animator_add(Task task,IntPtr data);
 [DllImport(Core)] public static extern IntPtr ecore_event_handler_add(int type,Handler handler,IntPtr data);
 public static int KeyDown=>Marshal.ReadInt32(NativeLibrary.GetExport(NativeLibrary.Load(Input),"ECORE_EVENT_KEY_DOWN"));
 public static int KeyUp=>Marshal.ReadInt32(NativeLibrary.GetExport(NativeLibrary.Load(Input),"ECORE_EVENT_KEY_UP"));
 public static string KeyName(IntPtr info)=>Marshal.PtrToStringAnsi(Marshal.ReadIntPtr(info))??"";
 static byte[] Text(string text)=>Encoding.UTF8.GetBytes(text+"\0");
 public static void SetText(IntPtr item,string text)=>evas_object_text_text_set(item,Text(text));
 public static void SetMarkup(IntPtr item,string text)=>evas_object_textblock_text_markup_set(item,Text(text.Replace("&","&amp;").Replace("<","&lt;").Replace(">","&gt;").Replace("\n","<br/>")));

 // Whatever the main loop calls is kept here, or the runtime would clear it away under the loop.
 static readonly Queue<Action> posted=new();
 static readonly Call run=_=>{while(true){Action next;lock(posted){if(posted.Count==0)return;next=posted.Dequeue();}Guard(next);}};
 /** From any thread: do this on the thread that draws. */
 public static void Post(Action action){lock(posted)posted.Enqueue(action);ecore_main_loop_thread_safe_call_async(run,IntPtr.Zero);}
 public static void Guard(Action action){try{action();}catch(Exception error){Console.Error.WriteLine(error.ToString());}}
 static readonly Dictionary<int,Func<bool>> ticking=new();static int last=0;
 static readonly Task tick=data=>{int id=(int)data;if(!ticking.TryGetValue(id,out var task))return 0;bool again=false;Guard(()=>again=task());if(!again)ticking.Remove(id);return (byte)(again?1:0);};
 /** Called again and again until it answers false. */
 public static void Every(double seconds,Func<bool> task){ticking[++last]=task;ecore_timer_add(seconds,tick,(IntPtr)last);}
 public static void Animate(Func<bool> frame){ticking[++last]=frame;ecore_animator_add(tick,(IntPtr)last);}
}
