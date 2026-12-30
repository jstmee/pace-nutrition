package app.pacenutrition.health

import android.app.Activity
import android.os.Bundle
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.time.Instant
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import java.util.UUID
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

class PaceHealthModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext).applicationContext
  private val client by lazy { HealthConnectClient.getOrCreate(context) }
  private val readWeight get() = HealthPermission.getReadPermission(WeightRecord::class)

  // The permission callback can run before Android resumes the window.
  private suspend fun awaitWindow(): Boolean = withContext(Dispatchers.Main) {
    repeat(50) {
      if (appContext.currentActivity?.hasWindowFocus() == true) return@withContext true
      delay(100)
    }
    false
  }

  // Send only exception types to the UI. Exception messages can include record data.
  private suspend fun guarded(block: suspend () -> String): String {
    return try {
      block()
    } catch (e: CancellationException) {
      throw e
    } catch (e: Exception) {
      "error:" + e.javaClass.simpleName
    }
  }

  override fun definition() = ModuleDefinition {
    Name("PaceHealth")

    AsyncFunction("status") Coroutine { ->
      guarded {
        when (HealthConnectClient.getSdkStatus(context)) {
          HealthConnectClient.SDK_AVAILABLE -> {
            if (readWeight in client.permissionController.getGrantedPermissions()) "ready" else "permission"
          }
          HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update"
          else -> "unavailable"
        }
      }
    }

    AsyncFunction("requestWeight") { promise: Promise ->
      val activity = appContext.currentActivity as ComponentActivity
      activity.runOnUiThread {
        var launcher: ActivityResultLauncher<Set<String>>? = null
        try {
          val contract = PermissionController.createRequestPermissionResultContract()
          val request = activity.activityResultRegistry.register(
            "pace-weight-" + UUID.randomUUID(), contract
          ) { granted ->
            launcher?.unregister()
            promise.resolve(readWeight in granted)
          }
          launcher = request
          request.launch(setOf(readWeight))
        } catch (e: Exception) {
          launcher?.unregister()
          promise.reject("E_WEIGHT_PERMISSION", "Could not open Health Connect", e)
        }
      }
    }

    AsyncFunction("readWeights") Coroutine { ->
      guarded {
        if (!awaitWindow()) return@guarded "error:WindowInactive"
        if (readWeight !in client.permissionController.getGrantedPermissions()) {
          return@guarded "error:WeightPermission"
        }
        try {
          readRecentWeights()
        } catch (e: SecurityException) {
          // Allow a just-granted permission to propagate. Never request extra access.
          delay(500)
          if (!awaitWindow()) return@guarded "error:WindowInactive"
          readRecentWeights()
        }
      }
    }
  }

  private suspend fun readRecentWeights(): String {
      val end = Instant.now()
      val interval = TimeRangeFilter.between(end.minus(30, ChronoUnit.DAYS), end)
      val rows = JSONArray()
      var token: String? = null
      do {
        val page = client.readRecords(ReadRecordsRequest(
          recordType = WeightRecord::class, timeRangeFilter = interval, pageToken = token
        ))
        for (record in page.records) {
          val zone = record.zoneOffset ?: ZoneId.systemDefault()
          rows.put(JSONObject()
            .put("date", record.time.atZone(zone).toLocalDate().toString())
            .put("time", record.time.toEpochMilli())
            .put("kg", record.weight.inKilograms))
        }
        token = page.pageToken
      } while (token != null)
      return rows.toString()
  }
}

class WeightPrivacyActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val content = TextView(this).apply {
      textSize = 18f
      setPadding(48, 120, 48, 120)
      text = """
        Pace Nutrition · Weight privacy

        When you tap Import, Pace reads the last 30 days of weight measurements and timestamps for your weight history, trend and nutrition reviews. It never writes to Health Connect.

        Imported readings stay on this device until you edit, delete or clear them. Pace does not send them to a server. Backups you export include readings in plain text. Protect or delete those files separately.

        Revoke access in Health Connect app permissions. This stops future reads. Remove imported readings in Pace under More → Health Connect. Manual edits and past reviews are kept.
      """.trimIndent()
    }
    setContentView(ScrollView(this).apply { addView(content) })
  }
}
