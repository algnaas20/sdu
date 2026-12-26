using System;

// Nobody has touched the remote for hours: he fell asleep or went out, and the app goes on from one film to the next. A
// small notice counts down over whatever is playing (menu/AwayNotice.cs), any key sends it away, and without one the TV
// is turned off. A source (HDMI) may be a console, whose pad is no key of the remote: there it waits two hours more,
// unless the picture stands still. The same rules as on Android (AwayRules.java).
public sealed class SaduAway {
 public const int NoticeSeconds=120,StillSeconds=600,SourceSeconds=7200;
 // The TV's own switch-off, moved to eight hours as the safety net, must never be the first.
 public const int LatestSeconds=27000;
 public enum Step{None,Show,Hide,Off}
 double restart=0,shownAt=-1;
 public bool Counting=>shownAt>=0;
 /** The screen was seen dark: whoever turns it on again is there, however that was done. */
 public void Dark(double now){restart=now;shownAt=-1;}
 /** Seconds without a key after which he is taken to be gone. */
 public static double Limit(int hours,bool source,double stillFor){double limit=hours*3600.0;return source&&stillFor<StillSeconds?Math.Min(limit+SourceSeconds,Math.Max(limit,LatestSeconds)):limit;}
 /** All in seconds of one clock. Close to its limit a source is looked at for a standing picture. */
 public bool Near(double now,double lastKey,int hours)=>hours>0&&!Counting&&now-Math.Max(lastKey,restart)>=hours*3600.0-StillSeconds-60;
 public Step Pass(double now,double lastKey,int hours,bool source,double stillFor){
  double from=Math.Max(lastKey,restart);
  if(Counting){
   if(hours<=0||from>shownAt){shownAt=-1;return Step.Hide;}
   if(now-shownAt<NoticeSeconds)return Step.None;
   shownAt=-1;restart=now;return Step.Off;
  }
  if(hours<=0||now-from<Limit(hours,source,stillFor))return Step.None;
  shownAt=now;return Step.Show;
 }
 /** "4": the hours he chose; nothing there or anything else: off. */
 public static int Hours(string text)=>int.TryParse(text.Trim(),out int hours)&&hours>0&&hours<=8?hours:0;
}
