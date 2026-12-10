package com.robinsrimal.linares

import android.app.UiModeManager
import android.content.res.Configuration
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.webkit.WebView
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private lateinit var webView: WebView
  private var launchReady = false
  private var dismissSplash: (() -> Unit)? = null
  private val launchTimeout = Runnable { dismissLaunch() }

  override fun onCreate(savedInstanceState: Bundle?) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      // AUTO clears the persisted per-app night qualifier, restoring system inheritance.
      getSystemService(UiModeManager::class.java).setApplicationNightMode(UiModeManager.MODE_NIGHT_AUTO)
    }
    updateAppearance()
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      splashScreen.setOnExitAnimationListener { splash ->
        updateAppearance()
        dismissSplash = {
          splash.remove()
          updateAppearance()
        }
        // A failed WebView/bootstrap must not leave the system splash stuck.
        window.decorView.postDelayed(launchTimeout, 5000L)
        if (launchReady) dismissLaunch()
      }
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    this.webView = webView
    updateAppearance()
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    updateAppearance()
  }

  fun finishLaunch() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || launchReady) return
    webView.postVisualStateCallback(0L, object : WebView.VisualStateCallback() {
      override fun onComplete(requestId: Long) {
        launchReady = true
        dismissLaunch()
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
    val dismiss = dismissSplash ?: return
    dismissSplash = null
    window.decorView.removeCallbacks(launchTimeout)
    dismiss()
  }

  override fun onDestroy() {
    window.decorView.removeCallbacks(launchTimeout)
    dismissSplash = null
    super.onDestroy()
  }
}
