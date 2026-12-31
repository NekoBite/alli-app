package io.alliapp.stepcounter

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * The phone's own step count: every step since it was switched on, whether or not the app was open.
 *
 * expo-sensors has the same sensor but only passes on the steps since it began to listen, so what was walked
 * while the app was closed could not be told from it.
 */
class StepCounterModule : Module(), SensorEventListener {
  private val sensors: SensorManager?
    get() = appContext.reactContext?.getSystemService(Context.SENSOR_SERVICE) as? SensorManager

  private val counter: Sensor?
    get() = sensors?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)

  private var observing = false

  override fun definition() = ModuleDefinition {
    Name("AlliStepCounter")

    Events("onReading")

    Function("isAvailable") { counter != null }

    OnStartObserving {
      observing = true
      listen()
    }

    OnStopObserving {
      observing = false
      sensors?.unregisterListener(this@StepCounterModule)
    }

    // Android holds readings back from an app that is not on screen. Listening anew brings the count at once.
    OnActivityEntersForeground {
      if (observing) listen()
    }

    OnDestroy {
      sensors?.unregisterListener(this@StepCounterModule)
    }
  }

  /** Stays registered while the app is in the background: a phone may stop counting when nobody listens. */
  private fun listen() {
    val sensor = counter ?: return
    sensors?.unregisterListener(this)
    sensors?.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL)
  }

  override fun onSensorChanged(event: SensorEvent) {
    val resolver = appContext.reactContext?.contentResolver ?: return
    // The count starts again at zero when the phone restarts, and this number says that it did.
    val boot = Settings.Global.getInt(resolver, Settings.Global.BOOT_COUNT, 0)
    sendEvent("onReading", mapOf("steps" to event.values[0].toInt(), "boot" to boot))
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
}
