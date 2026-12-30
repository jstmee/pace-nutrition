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

class PaceHealthModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext)
  private val readWeight get() = HealthPermission.getReadPermission(WeightRecord::class)

  override fun definition() = ModuleDefinition {
    Name("PaceHealth")

    AsyncFunction("status") Coroutine { ->
      when (HealthConnectClient.getSdkStatus(context)) {
        HealthConnectClient.SDK_AVAILABLE -> {
          val client = HealthConnectClient.getOrCreate(context)
          if (readWeight in client.permissionController.getGrantedPermissions()) "ready" else "permission"
        }
        HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update"
        else -> "unavailable"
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
      val client = HealthConnectClient.getOrCreate(context)
      check(readWeight in client.permissionController.getGrantedPermissions())
      val end = Instant.now()
      val interval = TimeRangeFilter.between(end.minus(30, ChronoUnit.DAYS), end)
      val rows = mutableListOf<Map<String, Any>>()
      var token: String? = null
      do {
        val page = client.readRecords(ReadRecordsRequest(
          recordType = WeightRecord::class, timeRangeFilter = interval, pageToken = token
        ))
        for (record in page.records) {
          val zone = record.zoneOffset ?: ZoneId.systemDefault()
          rows.add(mapOf(
            "date" to record.time.atZone(zone).toLocalDate().toString(),
            "time" to record.time.toEpochMilli().toDouble(),
            "kg" to record.weight.inKilograms
          ))
        }
        token = page.pageToken
      } while (token != null)
      rows
    }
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
