// True while something plays inside Home: an HDMI preview, the Fireplace or a video. The Sadu idle card and the
// automatic update install both wait for it to end.
export const isMediaPlaying = (inputPlayback: string) =>
  inputPlayback !== "idle" ||
  Boolean(window.Fireplace?.isOpen()) ||
  Array.from(document.querySelectorAll("video")).some((video) => !video.paused && !video.ended);
