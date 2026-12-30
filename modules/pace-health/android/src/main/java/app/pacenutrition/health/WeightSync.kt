package app.pacenutrition.health

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.time.Instant
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import java.util.UUID
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CancellationException
import org.json.JSONArray
import org.json.JSONObject

internal suspend fun HealthConnectClient.readPages(interval: TimeRangeFilter, batch: Int): String {
  val rows = JSONArray()
  val pages = WeightPages()
  do {
    val page = readRecords(ReadRecordsRequest(
      recordType = WeightRecord::class, timeRangeFilter = interval,
      pageSize = batch.coerceIn(1, 100), pageToken = pages.token()
    ))
    for (record in page.records) {
      val zone = record.zoneOffset ?: ZoneId.systemDefault()
      rows.put(JSONObject()
        .put("date", record.time.atZone(zone).toLocalDate().toString())
        .put("time", record.time.toEpochMilli())
        .put("kg", record.weight.inKilograms))
    }
  } while (pages.advance(page.pageToken))
  return rows.toString()
}

// Keep background reads separate from the live food log. JS applies the same
// manual-entry and deduplication rules as foreground imports before acknowledging.
internal object WeightSync {
  const val background = HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND
  private const val name = "pace-weight-sync"
  private fun prefs(context: Context) = context.getSharedPreferences(name, Context.MODE_PRIVATE)

  suspend fun access(client: HealthConnectClient): String {
    val feature = HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND
    if (client.features.getFeatureStatus(feature) != HealthConnectFeatures.FEATURE_STATUS_AVAILABLE)
      return "unsupported"
    val grants = client.permissionController.getGrantedPermissions()
    if (HealthPermission.getReadPermission(WeightRecord::class) !in grants) return "weight"
    return if (background in grants) "ready" else "permission"
  }

  @Synchronized
  fun configure(context: Context, mode: String) {
    require(mode in setOf("off", "foreground", "background"))
    val edit = prefs(context).edit()
    if (mode == "off") edit.clear()
    edit.putString("mode", mode).putString("session", UUID.randomUUID().toString()).apply()
    val manager = WorkManager.getInstance(context)
    if (mode == "background") {
      val work = PeriodicWorkRequestBuilder<WeightSyncWorker>(15, TimeUnit.MINUTES)
        .setInitialDelay(15, TimeUnit.MINUTES).build()
      manager.enqueueUniquePeriodicWork(name, ExistingPeriodicWorkPolicy.UPDATE, work)
    } else {
      manager.cancelUniqueWork(name)
    }
  }

  @Synchronized
  fun snapshot(context: Context): String {
    val store = prefs(context)
    return JSONObject()
      .put("mode", store.getString("mode", "off"))
      .put("revision", store.getString("revision", ""))
      .put("rows", JSONArray(store.getString("rows", "[]") ?: "[]"))
      .toString()
  }

  @Synchronized
  fun acknowledge(context: Context, revision: String) {
    val store = prefs(context)
    if (revision.isNotEmpty() && store.getString("revision", "") == revision)
      store.edit().remove("rows").remove("revision").apply()
  }

  @Synchronized
  fun session(context: Context): String? {
    val store = prefs(context)
    return if (store.getString("mode", "") == "background") store.getString("session", null) else null
  }

  @Synchronized
  fun stage(context: Context, expected: String, raw: String) {
    if (session(context) != expected) return
    val store = prefs(context)
    val latest = mutableMapOf<String, JSONObject>()
    for (source in listOf(store.getString("rows", "[]") ?: "[]", raw)) {
      val rows = JSONArray(source)
      for (i in 0 until rows.length()) {
        val row = rows.getJSONObject(i)
        val date = row.getString("date")
        if (row.getDouble("kg") in 20.0..500.0 &&
          row.getLong("time") >= (latest[date]?.getLong("time") ?: 0L)) latest[date] = row
      }
    }
    if (latest.isNotEmpty()) store.edit()
      .putString("rows", JSONArray(latest.values).toString())
      .putString("revision", UUID.randomUUID().toString()).apply()
  }
}

class WeightSyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
  override suspend fun doWork(): Result {
    val context = applicationContext
    val session = WeightSync.session(context) ?: return Result.success()
    return try {
      if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE)
        return Result.success()
      val client = HealthConnectClient.getOrCreate(context)
      if (WeightSync.access(client) != "ready") return Result.success()
      val end = Instant.now()
      val interval = TimeRangeFilter.between(end.minus(30, ChronoUnit.DAYS), end)
      WeightSync.stage(context, session, client.readPages(interval, 100))
      Result.success()
    } catch (e: CancellationException) {
      throw e
    } catch (e: Exception) {
      // The next scheduled run retries. Never launch permission prompts here.
      Result.success()
    }
  }
}
