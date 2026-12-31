package io.alliapp.stepcounter

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * The phone's own step count, for as long as it is on, instead of the steps since the app began to listen
 * (expo-sensors). With it the app can tell what was walked while it was closed.
 */
class StepCounterModule : Module(), SensorEventListener {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private var observing = false

  override fun definition() = ModuleDefinition {
    Name("AlliStepCounter")

    Events("onReading")

    Function("isAvailable") { StepSource.exists(context) }

    /** Counts on while the screen is off, the app is closed and after a restart, until it is turned off. */
    Function("keepCounting") { on: Boolean ->
      StepLog(context).isOn = on
      if (on) StepCounterService.start(context) else StepCounterService.stop(context)
    }

    /** Readings kept while the app was closed, oldest first. Each is given once. */
    Function("takeMissed") {
      StepLog(context).take().map { mapOf("steps" to it.steps, "boot" to it.boot, "at" to it.at.toDouble()) }
    }

    Function("forget") {
      StepLog(context).forget()
      StepCounterService.stop(context)
    }

    OnStartObserving {
      observing = true
      StepSource.listen(context, this@StepCounterModule)
    }

    OnStopObserving {
      observing = false
      StepSource.ignore(context, this@StepCounterModule)
    }

    // Listening anew brings the present count at once, without waiting for a step.
    OnActivityEntersForeground {
      if (observing) StepSource.listen(context, this@StepCounterModule)
    }

    OnDestroy {
      appContext.reactContext?.let { StepSource.ignore(it, this@StepCounterModule) }
    }
  }

  override fun onSensorChanged(event: SensorEvent) {
    val reading = StepSource.read(appContext.reactContext ?: return, event)
    sendEvent("onReading", mapOf("steps" to reading.steps, "boot" to reading.boot))
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
}
