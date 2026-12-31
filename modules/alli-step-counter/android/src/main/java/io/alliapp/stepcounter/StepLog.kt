package io.alliapp.stepcounter

import android.content.Context
import android.content.SharedPreferences
import java.util.Calendar

/**
 * What the service remembers for the app while the app is closed: the last reading of each day, and the last one
 * before the phone restarted. Between those the count itself says enough.
 */
internal class StepLog(context: Context) {
  private val prefs: SharedPreferences = context.getSharedPreferences("alli.steps", Context.MODE_PRIVATE)

  var isOn: Boolean
    get() = prefs.getBoolean("on", false)
    set(value) = prefs.edit().putBoolean("on", value).apply()

  private var last: Reading? = parse(prefs.getString("last", null)).firstOrNull()
  private var savedAt = 0L

  fun note(next: Reading) {
    val before = last
    last = next
    if (before != null && (before.boot != next.boot || before.steps > next.steps || dayOf(before) != dayOf(next))) {
      val kept = (parse(prefs.getString("log", null)) + before).takeLast(MOST)
      prefs.edit().putString("log", kept.joinToString(";", transform = ::write)).apply()
      save()
    } else if (next.at - savedAt >= SAVE_EVERY_MS) {
      save()
    }
  }

  fun save() {
    val now = last ?: return
    savedAt = now.at
    prefs.edit().putString("last", write(now)).apply()
  }

  /** The kept readings, oldest first, and forgets them. */
  fun take(): List<Reading> = parse(prefs.getString("log", null)).also { prefs.edit().remove("log").apply() }

  fun forget() = prefs.edit().clear().apply()

  private companion object {
    const val SAVE_EVERY_MS = 10_000L
    const val MOST = 90

    fun write(r: Reading) = "${r.steps},${r.boot},${r.at}"

    fun parse(text: String?): List<Reading> = text.orEmpty().split(';').mapNotNull { entry ->
      val parts = entry.split(',').mapNotNull { it.toLongOrNull() }
      if (parts.size == 3) Reading(parts[0].toInt(), parts[1].toInt(), parts[2]) else null
    }

    fun dayOf(r: Reading): Int = Calendar.getInstance().run {
      timeInMillis = r.at
      get(Calendar.YEAR) * 1000 + get(Calendar.DAY_OF_YEAR)
    }
  }
}
