package com.robinsrimal.linares

import android.animation.ValueAnimator
import android.app.UiModeManager
import android.content.res.Configuration
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.animation.LinearInterpolator
import android.webkit.WebView
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import java.time.Duration
import java.time.Instant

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
          val animate = ValueAnimator.areAnimatorsEnabled()
          val remaining = if (animate) splash.iconAnimationStart?.let {
            val elapsed = Duration.between(it, Instant.now()).toMillis()
            ((splash.iconAnimationDuration?.toMillis() ?: 1000L) - elapsed).coerceIn(0L, 1000L)
          } ?: 0L else 0L
          splash.animate().alpha(0f).setStartDelay(remaining)
            .setDuration(if (animate) 500L else 0L)
            .setInterpolator(LinearInterpolator())
            .withEndAction {
              splash.remove()
              updateAppearance()
            }.start()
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
