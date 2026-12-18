// App icons on Android TV are served by the SDU shell (WebView request interception), so the page never holds
// image data. Kept alone so the Samsung bundle can test for it without the rest of the Android platform.
export const ANDROID_ICON_ORIGIN = "https://sdu-android.invalid/icon/";
