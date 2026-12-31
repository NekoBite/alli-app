package io.alliapp.stepcounter

import android.app.ActivityManager
import android.app.NotificationManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Build
import android.os.PowerManager

/** What this phone is, and everything about it that can stop the counting. Nothing in here can tell who has it. */
internal fun condition(context: Context): Map<String, Any?> {
  val sdk = Build.VERSION.SDK_INT
  val app = context.packageManager.getPackageInfo(context.packageName, 0)
  val activities = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
  return mapOf(
    "maker" to Build.MANUFACTURER,
    "model" to Build.MODEL,
    "android" to Build.VERSION.RELEASE,
    "app" to app.versionName,
    "sensor" to StepSource.name(context),
    "serviceSince" to StepCounterService.since?.toDouble(),
    // Exempt from the phone's battery saving, chosen in its settings.
    "unrestricted" to (context.getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(context.packageName),
    // The opposite: the owner or the phone does not let it run in the background.
    "restricted" to (sdk >= Build.VERSION_CODES.P && activities.isBackgroundRestricted),
    "bucket" to if (sdk >= Build.VERSION_CODES.P) (context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager).appStandbyBucket else 0,
    "notices" to (context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).areNotificationsEnabled(),
    "recordMissing" to PhoneRecord.missing(context),
    // Why the app was closed the last times, newest first, in Android's numbers (ApplicationExitInfo).
    "closed" to if (sdk >= Build.VERSION_CODES.R) {
      activities.getHistoricalProcessExitReasons(context.packageName, 0, 5).map { mapOf("at" to it.timestamp.toDouble(), "reason" to it.reason) }
    } else {
      emptyList()
    }
  )
}
