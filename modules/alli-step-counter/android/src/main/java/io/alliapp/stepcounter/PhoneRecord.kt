package io.alliapp.stepcounter

import android.content.Context
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.fitness.FitnessLocal
import com.google.android.gms.fitness.LocalRecordingClient
import com.google.android.gms.fitness.data.LocalDataType
import com.google.android.gms.fitness.data.LocalField
import com.google.android.gms.fitness.request.LocalDataReadRequest
import com.google.android.gms.fitness.result.LocalDataReadResponse
import com.google.android.gms.tasks.Task
import com.google.android.gms.tasks.Tasks
import java.util.concurrent.TimeUnit

/**
 * A second step count, kept on the phone by Google Play services for up to ten days. It goes on whatever the
 * phone does to this app, needs no account, and nothing of it leaves the phone.
 */
internal object PhoneRecord {
  private val STEPS = LocalDataType.TYPE_STEP_COUNT_DELTA

  private fun client(context: Context) = FitnessLocal.getLocalRecordingClient(context)

  /** 0 if this phone has it, otherwise Google's number for the reason. */
  fun missing(context: Context): Int =
    GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(context, LocalRecordingClient.LOCAL_RECORDING_CLIENT_MIN_VERSION_CODE)

  /** Only steps from the latest call on can be read, so it is called once and not at every start. */
  fun begin(context: Context): Task<Void> = client(context).subscribe(STEPS)

  fun end(context: Context): Task<Void> = client(context).unsubscribe(STEPS)

  /** The steps in each of the periods, in milliseconds. */
  fun read(context: Context, periods: List<Pair<Long, Long>>): Task<List<Int>> {
    val answers = periods.map { (from, to) ->
      client(context).readData(
        LocalDataReadRequest.Builder().aggregate(STEPS).bucketByTime(10, TimeUnit.DAYS).setTimeRange(from, to, TimeUnit.MILLISECONDS).build()
      )
    }
    return Tasks.whenAll(answers).onSuccessTask { Tasks.forResult(answers.map { sum(it.result) }) }
  }

  private fun sum(answer: LocalDataReadResponse) =
    answer.buckets.flatMap { it.dataSets }.flatMap { it.dataPoints }.sumOf { it.getValue(LocalField.FIELD_STEPS).asInt() }
}
