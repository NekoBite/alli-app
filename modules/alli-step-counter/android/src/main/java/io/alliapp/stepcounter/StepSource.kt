package io.alliapp.stepcounter

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.provider.Settings
import android.util.Log

/** The phone's step count at one moment. It starts again at zero when the phone restarts, which changes `boot`. */
internal data class Reading(val steps: Int, val boot: Int, val at: Long)

/**
 * The step sensor. It counts only while somebody listens to it, and Android stops listening for an app that is
 * neither on screen nor running a foreground service. That is why StepCounterService exists.
 */
internal object StepSource {
  private const val MADE_UP_EVERY_MS = 4_000L
  private var madeUpAt = 0L

  private fun sensors(context: Context) = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager

  /** The made-up walker is moved by the accelerometer, which Android withholds from a sleeping app in the same way. */
  private fun sensor(context: Context): Sensor? =
    sensors(context).getDefaultSensor(if (BuildConfig.MADE_UP_STEPS) Sensor.TYPE_ACCELEROMETER else Sensor.TYPE_STEP_COUNTER)

  fun exists(context: Context) = sensor(context) != null

  fun name(context: Context) = sensor(context)?.let { "${it.name} (${it.vendor})" }

  fun listen(context: Context, listener: SensorEventListener) {
    sensors(context).unregisterListener(listener)
    sensor(context)?.let { sensors(context).registerListener(listener, it, SensorManager.SENSOR_DELAY_NORMAL) }
  }

  fun ignore(context: Context, listener: SensorEventListener) = sensors(context).unregisterListener(listener)

  /** The movement of the phone, fifty times a second: enough to see each step. */
  fun listenToMotion(context: Context, listener: SensorEventListener) {
    sensors(context).unregisterListener(listener)
    sensors(context).getDefaultSensor(Sensor.TYPE_ACCELEROMETER)?.let { sensors(context).registerListener(listener, it, 20_000) }
  }

  fun read(context: Context, event: SensorEvent): Reading {
    val boot = Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT, 0)
    val steps = if (BuildConfig.MADE_UP_STEPS) madeUp(context, boot) else event.values[0].toInt()
    return Reading(steps, boot, System.currentTimeMillis())
  }

  @Synchronized
  private fun madeUp(context: Context, boot: Int): Int {
    val prefs = context.getSharedPreferences("alli.steps.made-up", Context.MODE_PRIVATE)
    val now = System.currentTimeMillis()
    val before = prefs.getInt("since $boot", 0)
    if (now - madeUpAt < MADE_UP_EVERY_MS) return before
    madeUpAt = now
    Log.w("AlliStepCounter", "Made-up steps")
    return (before + 5).also { prefs.edit().putInt("since $boot", it).apply() }
  }
}
