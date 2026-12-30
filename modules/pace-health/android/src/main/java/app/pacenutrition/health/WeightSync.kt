package app.pacenutrition.health

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import android.content.ComponentName
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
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
  private const val jobId = 74023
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
    // Schedule only on opt-in. No work database or startup provider.
    if (mode == "background") {
      val scheduler = requireNotNull(context.getSystemService(JobScheduler::class.java))
      val job = JobInfo.Builder(jobId, ComponentName(context, WeightSyncService::class.java))
        .setPeriodic(TimeUnit.MINUTES.toMillis(15))
        .setPersisted(true)
        .build()
      check(scheduler.schedule(job) == JobScheduler.RESULT_SUCCESS)
    }
    val edit = prefs(context).edit()
    if (mode == "off") edit.clear()
    edit.putString("mode", mode).putString("session", UUID.randomUUID().toString()).apply()
    if (mode != "background") {
      // The new session already invalidated in-flight reads.
      runCatching { context.getSystemService(JobScheduler::class.java)?.cancel(jobId) }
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

class WeightSyncService : JobService() {
  private var running: Job? = null

  override fun onStartJob(params: JobParameters): Boolean {
    running?.cancel()
    running = CoroutineScope(Dispatchers.Main).launch {
      try {
        withContext(Dispatchers.IO) { collectWeights() }
      } catch (e: CancellationException) {
        throw e
      } catch (e: Exception) {
        // A later periodic run will retry without launching UI.
      }
      jobFinished(params, false)
    }
    return true
  }

  override fun onStopJob(params: JobParameters): Boolean {
    running?.cancel()
    running = null
    return false
  }

  private suspend fun collectWeights() {
    val context = applicationContext
    val session = WeightSync.session(context) ?: return
    if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE) return
    val client = HealthConnectClient.getOrCreate(context)
    if (WeightSync.access(client) != "ready") return
    val end = Instant.now()
    val interval = TimeRangeFilter.between(end.minus(30, ChronoUnit.DAYS), end)
    WeightSync.stage(context, session, client.readPages(interval, 100))
  }
}
