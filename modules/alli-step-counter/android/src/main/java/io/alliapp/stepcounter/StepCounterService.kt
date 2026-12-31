package io.alliapp.stepcounter

import android.Manifest
import android.annotation.TargetApi
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.os.Build
import android.os.IBinder
import android.util.Log

/** Keeps the step sensor counting while the screen is off or the app is closed, and says so in a quiet notice. */
@TargetApi(Build.VERSION_CODES.O)
class StepCounterService : Service(), SensorEventListener {
  private lateinit var log: StepLog

  override fun onCreate() {
    super.onCreate()
    log = StepLog(this)
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        startForeground(NOTICE, notice(), ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH)
      } else {
        startForeground(NOTICE, notice())
      }
    } catch (e: Exception) {
      // The permission was taken back, or Android does not allow it now. The app starts it again when it is opened.
      Log.w(TAG, "Could not go on counting in the background", e)
      stopSelf()
      return START_NOT_STICKY
    }
    StepSource.listen(this, this)
    since = since ?: System.currentTimeMillis()
    return START_STICKY
  }

  override fun onSensorChanged(event: SensorEvent) = log.note(StepSource.read(this, event))

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

  override fun onDestroy() {
    since = null
    StepSource.ignore(this, this)
    if (log.isOn) log.save()
    super.onDestroy()
  }

  private fun notice(): Notification {
    val name = applicationInfo.loadLabel(packageManager).toString()
    getSystemService(NotificationManager::class.java)
      .createNotificationChannel(NotificationChannel(CHANNEL, "Step counting", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
    val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    return Notification.Builder(this, CHANNEL)
      .setSmallIcon(R.drawable.alli_step_counter)
      .setContentTitle("$name is counting your steps")
      .setContentIntent(open)
      .setCategory(Notification.CATEGORY_SERVICE)
      .setOngoing(true)
      .setShowWhen(false)
      .build()
  }

  companion object {
    private const val TAG = "AlliStepCounter"
    private const val NOTICE = 6001
    private const val CHANNEL = "alli.steps"

    /** When it began to count, or null while it does not run. */
    @Volatile
    var since: Long? = null
      private set

    fun start(context: Context) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || !StepSource.exists(context) || !isAllowed(context)) return
      try {
        context.startForegroundService(Intent(context, StepCounterService::class.java))
      } catch (e: Exception) {
        Log.w(TAG, "Could not start counting in the background", e)
      }
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, StepCounterService::class.java))
    }

    private fun isAllowed(context: Context) =
      Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
        context.checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED
  }
}

/** Goes on counting after the phone was restarted or the app was updated. */
class StepCounterStarter : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_BOOT_COMPLETED && intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
    if (StepLog(context).isOn) StepCounterService.start(context)
  }
}
