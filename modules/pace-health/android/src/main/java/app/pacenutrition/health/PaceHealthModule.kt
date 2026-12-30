package app.pacenutrition.health

import android.app.Activity
import android.os.Bundle
import android.os.RemoteException
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.time.TimeRangeFilter
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

class PaceHealthModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext).applicationContext
  private var connection: HealthConnectClient? = null
  private val client: HealthConnectClient
    get() = connection ?: HealthConnectClient.getOrCreate(context).also { connection = it }
  private val readWeight get() = HealthPermission.getReadPermission(WeightRecord::class)
  private val history = HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY

  private suspend fun historyStatus(): String {
    if (client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_HISTORY)
        != HealthConnectFeatures.FEATURE_STATUS_AVAILABLE) return "unsupported"
    val grants = client.permissionController.getGrantedPermissions()
    return when {
      readWeight !in grants -> "weight"
      history !in grants -> "permission"
      else -> "ready"
    }
  }

  // The permission callback can run before Android resumes the window.
  private suspend fun awaitWindow(): Boolean = withContext(Dispatchers.Main) {
    repeat(50) {
      if (appContext.currentActivity?.hasWindowFocus() == true) return@withContext true
      delay(100)
    }
    false
  }

  // Send only exception types to the UI. Exception messages can include record data.
  private suspend fun guarded(phase: String, block: suspend () -> String): String {
    return try {
      block()
    } catch (e: CancellationException) {
      throw e
    } catch (e: WeightPages.RepeatedPageException) {
      "error:RemoteRecordsPagination"
    } catch (e: RemoteException) {
      connection = null
      val reason = when {
        e is android.os.DeadObjectException -> "Disconnected"
        e is android.os.TransactionTooLargeException -> "TooLarge"
        e.message?.contains("permission", true) == true -> "Access"
        e.message?.contains("quota", true) == true -> "Quota"
        e.message?.contains("rate limit", true) == true -> "Quota"
        e.message?.contains("timeout", true) == true -> "Timeout"
        else -> "Service"
      }
      "error:Remote" + phase + reason
    } catch (e: Exception) {
      "error:" + e.javaClass.simpleName
    }
  }

  override fun definition() = ModuleDefinition {
    Name("PaceHealth")

    AsyncFunction("status") Coroutine { ->
      guarded("Status") {
        when (HealthConnectClient.getSdkStatus(context)) {
          HealthConnectClient.SDK_AVAILABLE -> {
            if (readWeight in client.permissionController.getGrantedPermissions()) "ready" else "permission"
          }
          HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update"
          else -> "unavailable"
        }
      }
    }

    AsyncFunction("backgroundStatus") Coroutine { ->
      guarded("Status") { if (awaitWindow()) WeightSync.access(client) else "error:WindowInactive" }
    }

    AsyncFunction("requestBackground") { promise: Promise ->
      requestAccess(WeightSync.background, promise)
    }

    AsyncFunction("configureSync") { mode: String -> WeightSync.configure(context, mode) }
    AsyncFunction("syncSnapshot") { WeightSync.snapshot(context) }
    AsyncFunction("acknowledgeSync") { revision: String -> WeightSync.acknowledge(context, revision) }

    AsyncFunction("historyStatus") Coroutine { ->
      guarded("Status") { if (awaitWindow()) historyStatus() else "error:WindowInactive" }
    }

    AsyncFunction("requestWeight") { promise: Promise ->
      requestAccess(readWeight, promise)
    }

    AsyncFunction("requestHistory") { promise: Promise ->
      requestAccess(history, promise)
    }

    AsyncFunction("readWeightHistory") Coroutine { batch: Int ->
      guarded("Records") {
        if (!awaitWindow()) return@guarded "error:WindowInactive"
        when (historyStatus()) {
          "ready" -> client.readPages(TimeRangeFilter.before(Instant.now()), batch)
          "weight" -> "error:WeightPermission"
          else -> "error:HistoryPermission"
        }
      }
    }

    AsyncFunction("readWeightRange") Coroutine { startMs: Double, endMs: Double, batch: Int ->
      guarded("Records") {
        if (!awaitWindow()) return@guarded "error:WindowInactive"
        val end = Instant.ofEpochMilli(endMs.toLong())
        val start = Instant.ofEpochMilli(startMs.toLong())
        require(start < end && start >= end.minus(30, ChronoUnit.DAYS))
        val interval = TimeRangeFilter.between(start, end)
        try {
          client.readPages(interval, batch)
        } catch (e: SecurityException) {
          delay(500)
          if (!awaitWindow()) return@guarded "error:WindowInactive"
          if (readWeight !in client.permissionController.getGrantedPermissions()) {
            return@guarded "error:WeightPermission"
          }
          client.readPages(interval, batch)
        }
      }
    }
  }

  private fun requestAccess(permission: String, promise: Promise) {
    val activity = appContext.currentActivity as ComponentActivity
    activity.runOnUiThread {
      var launcher: ActivityResultLauncher<Set<String>>? = null
      try {
        val contract = PermissionController.createRequestPermissionResultContract()
        val request = activity.activityResultRegistry.register(
          "pace-weight-" + UUID.randomUUID(), contract
        ) { granted ->
          launcher?.unregister()
          promise.resolve(permission in granted)
        }
        launcher = request
        request.launch(setOf(permission))
      } catch (e: Exception) {
        launcher?.unregister()
        promise.reject("E_WEIGHT_PERMISSION", "Could not open Health Connect", e)
      }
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

        Pace reads weight measurements and timestamps for your trend and nutrition reviews. Choose the last 30 days or grant history access to import all available weigh-ins. Pace never writes to Health Connect.

        Optional auto-sync checks recent weights when Pace opens and while in use. With separate background permission, Android can also collect recent weigh-ins while Pace is closed. Turn off auto-sync to stop these checks and clear pending readings.

        Imported readings stay on this device until you edit, delete or clear them. Pace does not send them to a server. Backups you export include readings in plain text. Protect or delete those files separately.

        Revoke access in Health Connect app permissions. This stops future reads. Remove imported readings in Pace under More → Health Connect. Manual edits and past reviews are kept.
      """.trimIndent()
    }
    setContentView(ScrollView(this).apply { addView(content) })
  }
}
