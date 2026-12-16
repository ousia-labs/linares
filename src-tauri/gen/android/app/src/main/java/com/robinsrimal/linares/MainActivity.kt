package com.robinsrimal.linares

import android.app.UiModeManager
import android.content.res.Configuration
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private lateinit var webView: WebView
  private var launchReady = false
  private var splashView: View? = null
  private val launchTimeout = Runnable { dismissLaunch() }

  override fun onCreate(savedInstanceState: Bundle?) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      // AUTO clears the persisted per-app night qualifier, restoring system inheritance.
      getSystemService(UiModeManager::class.java).setApplicationNightMode(UiModeManager.MODE_NIGHT_AUTO)
    }
    updateAppearance()
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      // Keep Android's starting window over the WebView while the first page paints.
      splashScreen.setOnExitAnimationListener { splash ->
        updateAppearance()
        holdSplash(splash)
      }
    } else {
      // Android 9–11 remove the starting window at the first Activity draw.
      // Keep the same centered drawable in place while the WebView loads.
      val decor = window.decorView as ViewGroup
      val splash = View(this).apply { setBackgroundResource(R.drawable.launch_window) }
      decor.addView(splash, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
      holdSplash(splash)
    }
  }

  private fun holdSplash(splash: View) {
    splashView = splash
    if (launchReady) dismissLaunch()
    else window.decorView.postDelayed(launchTimeout, 5000L)
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.settings.setSupportZoom(false)
    this.webView = webView
    updateAppearance()
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    updateAppearance()
  }

  fun finishLaunch() {
    if (launchReady) return
    webView.postVisualStateCallback(0L, object : WebView.VisualStateCallback() {
      override fun onComplete(requestId: Long) {
        launchReady = true
        // The visual state is ready for the next draw. Keep the cover for that frame.
        webView.postOnAnimation { dismissLaunch() }
      }
    })
  }

  private fun updateAppearance() {
    val appearanceDark = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    window.setBackgroundDrawableResource(R.color.launch_canvas)
    if (::webView.isInitialized) webView.setBackgroundColor(getColor(R.color.launch_canvas))
    val style = if (appearanceDark) SystemBarStyle.dark(Color.TRANSPARENT)
      else SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
    enableEdgeToEdge(statusBarStyle = style, navigationBarStyle = style)
  }

  private fun dismissLaunch() {
    val splash = splashView ?: return
    splashView = null
    window.decorView.removeCallbacks(launchTimeout)
    splash.animate().alpha(0f).setDuration(150L).withEndAction {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && splash is android.window.SplashScreenView) {
        splash.remove()
        updateAppearance()
      } else {
        (splash.parent as? ViewGroup)?.removeView(splash)
      }
    }
  }

  override fun onDestroy() {
    window.decorView.removeCallbacks(launchTimeout)
    splashView = null
    super.onDestroy()
  }
}
