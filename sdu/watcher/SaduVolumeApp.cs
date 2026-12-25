// Samsung's own volume bar (org.tizen.volume-app) goes on taking the keys and turning the sound up and down; it is only
// asked not to show itself, with the words it has for that. It forgets them when it starts anew, and it hears them only
// from an app of the TV that is running: the TV viewer always is. The mark says that it was asked, for whoever has to
// bring it back; /run is empty after a start of the TV, as its memory is.
public static class SaduVolumeApp {
 public const string Mark="/run/sadu-volume-bar";
 static string Say(string word)=>"for bar in volume mute; do app_launcher -s org.tizen.volume-app "+word+" $bar called_app org.tizen.tv-viewer; done >/dev/null 2>&1";
 public static string Hide=>": > "+Mark+"; "+Say("disable");
 public static string Show=>"if [ -e "+Mark+" ]; then "+Say("enable")+"; rm -f "+Mark+"; fi";
}
