# The page calls these by name through window.BozoHost.
-keepclassmembers class io.github.veigapunk.bozo.HostBridge {
    @android.webkit.JavascriptInterface <methods>;
}
