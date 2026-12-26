using System;
// Hours without the remote: a notice, any key keeps the TV on, nobody turns it off; a source waits longer while it moves.
public static class AwayChecks {
 static void Check(bool result,string what){if(!result)throw new Exception("Away regression: "+what);}
 const double Hour=3600;
 public static void Run(){
  var away=new SaduAway();double key=100;SaduAway.Step At(double now,bool source=false,double still=0,int hours=4)=>away.Pass(now,key,hours,source,still);
  Check(At(key+4*Hour-5)==SaduAway.Step.None,"nothing before his hours are over");
  Check(!away.Near(key+3*Hour,key,4)&&away.Near(key+4*Hour-600,key,4),"looked at closely only toward the end");
  double shown=key+4*Hour;Check(At(shown)==SaduAway.Step.Show&&away.Counting,"the notice");Check(At(shown+119)==SaduAway.Step.None,"two minutes of it");
  key=shown+119.5;Check(At(shown+119.75)==SaduAway.Step.Hide&&!away.Counting,"any key keeps the TV on");
  Check(At(key+4*Hour-5)==SaduAway.Step.None&&At(key+4*Hour)==SaduAway.Step.Show,"and the hours begin anew");
  Check(At(key+4*Hour+120)==SaduAway.Step.Off&&At(key+4*Hour+125)==SaduAway.Step.None,"nobody there: off, once");
  Console.WriteLine("PASS away: a notice after his hours, a key keeps the TV on, nobody turns it off");
  away=new();key=0;Check(At(4*Hour+60,true,30)==SaduAway.Step.None,"a console that is played");Check(At(6*Hour,true,30)==SaduAway.Step.Show,"asked two hours later all the same");
  away=new();Check(At(4*Hour+700,true,601)==SaduAway.Step.Show,"a source that stands still is not waited for");
  Check(SaduAway.Limit(6,true,0)<8*Hour&&SaduAway.Limit(8,true,0)==8*Hour,"before the TV's own switch-off");
  away=new();away.Dark(3*Hour);Check(At(4*Hour)==SaduAway.Step.None&&At(7*Hour)==SaduAway.Step.Show,"turned on by something else than the remote");
  away.Dark(7*Hour+3);Check(!away.Counting&&At(7*Hour+4)==SaduAway.Step.None,"turned off while it counts");Check(At(11*Hour+3)==SaduAway.Step.Show,"counted from there");
  Check(At(11*Hour+5,false,0,0)==SaduAway.Step.Hide&&At(99*Hour,false,0,0)==SaduAway.Step.None,"switched off in Settings");
  Check(SaduAway.Hours("4\n")==4&&SaduAway.Hours("0")==0&&SaduAway.Hours("x")==0&&SaduAway.Hours("99")==0,"the file of his choice");
  Console.WriteLine("PASS away: a source waits longer while it moves, and a dark screen starts the hours anew");
 }
}
