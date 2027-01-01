package io.alliapp.stepcounter

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import com.google.android.gms.tasks.Task
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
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
  private var feeling = false

  /** Hands the movement of the phone over ten readings at a time: time in ms, x, y, z. */
  private val motion = object : SensorEventListener {
    private val readings = ArrayList<Double>(40)

    override fun onSensorChanged(event: SensorEvent) {
      readings.add(event.timestamp / 1e6)
      for (i in 0..2) readings.add(event.values[i].toDouble())
      if (readings.size < 40) return
      sendEvent("onMotion", mapOf("readings" to readings.toList()))
      readings.clear()
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
  }

  override fun definition() = ModuleDefinition {
    Name("AlliStepCounter")

    Events("onReading", "onMotion")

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
      if (PhoneRecord.missing(context) == 0) PhoneRecord.end(context)
    }

    Function("condition") { condition(context) }

    AsyncFunction("beginRecord") { promise: Promise ->
      PhoneRecord.begin(context).settle(promise) { null }
    }

    /** `periods`: from, to, from, to, in milliseconds. */
    AsyncFunction("readRecord") { periods: List<Double>, promise: Promise ->
      PhoneRecord.read(context, periods.chunked(2) { (from, to) -> from.toLong() to to.toLong() }).settle(promise) { it }
    }

    OnStartObserving("onMotion") {
      feeling = true
      StepSource.listenToMotion(context, motion)
    }

    OnStopObserving("onMotion") {
      feeling = false
      StepSource.ignore(context, motion)
    }

    OnStartObserving("onReading") {
      observing = true
      StepSource.listen(context, this@StepCounterModule)
    }

    OnStopObserving("onReading") {
      observing = false
      StepSource.ignore(context, this@StepCounterModule)
    }

    // Listening anew brings the present count at once, without waiting for a step.
    OnActivityEntersForeground {
      if (observing) StepSource.listen(context, this@StepCounterModule)
      if (feeling) StepSource.listenToMotion(context, motion)
    }

    // Fifty readings a second are only worth it while somebody looks at the number.
    OnActivityEntersBackground {
      StepSource.ignore(context, motion)
    }

    OnDestroy {
      appContext.reactContext?.let {
        StepSource.ignore(it, this@StepCounterModule)
        StepSource.ignore(it, motion)
      }
    }
  }

  override fun onSensorChanged(event: SensorEvent) {
    val reading = StepSource.read(appContext.reactContext ?: return, event)
    sendEvent("onReading", mapOf("steps" to reading.steps, "boot" to reading.boot))
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

  /** `T?`, because a task without a result succeeds with null. */
  private fun <T> Task<T>.settle(promise: Promise, answer: (T?) -> Any?) {
    addOnSuccessListener { promise.resolve(answer(it)) }
    addOnFailureListener { promise.reject(CodedException("ERR_STEP_RECORD", it.message, it)) }
  }
}
