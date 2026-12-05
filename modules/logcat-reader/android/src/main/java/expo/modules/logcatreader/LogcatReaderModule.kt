package expo.modules.logcatreader

import android.os.Build
import android.os.Process
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.cancel
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.job
import kotlinx.coroutines.launch
import java.io.BufferedReader
import java.io.InputStreamReader

/**
 * Streams the app's own Android logcat lines into JS via an EventEmitter.
 *
 * Spawns: `logcat -v threadtime --pid=<this pid> --dividers`
 *
 * The `--pid` filter restricts output to lines originating from this
 * process (and child threads). An app can read its own process's logcat
 * lines without any permission on every Android version since 4.1;
 * READ_LOGS (needed for other apps'/system logs) is privileged-only and
 * not grantable to ordinary apps, so the reader is scoped to our PID.
 *
 * Lines are delivered to JS in batches as `{ lines: ["<threadtime> ...", ...] }`
 * — flushed every FLUSH_INTERVAL_MS or BATCH_MAX lines, whichever comes
 * first, so a logcat storm costs one bridge crossing per ~200 ms instead of
 * one per line. JS parses the severity letter (V/D/I/W/E/F) and forwards
 * the lines into the shared ring buffer (client/lib/logStore.ts) with
 * source="native".
 *
 * The reader keeps running for the lifetime of the JS bundle and restarts if
 * the subprocess exits unexpectedly. Calling stop() closes the subprocess
 * stream so a blocked read can finish promptly.
 */
class LogcatReaderModule : Module() {
  companion object {
    private const val TAG = "LogcatReader"

    private const val EVENT_NAME = "logcatLines"

    /** Flush a pending batch once it grows to this many lines. */
    private const val BATCH_MAX = 50

    /** ...or once this many ms have passed since the last flush. */
    private const val FLUSH_INTERVAL_MS = 200L

    /** Back off briefly when logcat exits or is temporarily unavailable. */
    private const val RESTART_DELAY_MS = 1_000L
  }

  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val readerLock = Any()
  private var readerJob: Job? = null
  private var logcatProcess: java.lang.Process? = null

  override fun definition() = ModuleDefinition {
    Name("LogcatReader")

    Events(EVENT_NAME)

    AsyncFunction("start") { promise: Promise ->
      try {
        promise.resolve(startReader())
      } catch (e: Exception) {
        android.util.Log.w(TAG, "Unable to start logcat reader", e)
        promise.resolve(false)
      }
    }

    AsyncFunction("stop") { promise: Promise ->
      try {
        stopReader()
        promise.resolve(Unit)
      } catch (e: Exception) {
        android.util.Log.w(TAG, "Unable to stop logcat reader cleanly", e)
        promise.resolve(Unit)
      }
    }

    OnStartObserving {
      // Trigger an initial reader start when the JS listener attaches,
      // so callers that only addListener don't need to remember start().
      try {
        startReader()
      } catch (e: Exception) {
        android.util.Log.w(TAG, "Unable to start logcat reader for observer", e)
      }
    }

    OnDestroy {
      stopReader()
      scope.cancel()
    }
  }

  /** Begin streaming logcat lines from the current process. */
  private fun startReader(): Boolean = synchronized(readerLock) {
    if (readerJob?.isActive == true) return@synchronized true

    // Any app can read its own process's logcat lines without permission
    // since Android 4.1 (API 16); READ_LOGS is only for other apps'/system
    // logs and isn't grantable to ordinary apps anyway. So `--pid` works on
    // every supported Android version. Some OEM ROMs (notably MIUI) further
    // restrict logcat, in which case the stream just stays empty — the JS
    // side degrades gracefully.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) {
      android.util.Log.i(
        TAG,
        "logcat reading needs Android 7+; skipping on API ${Build.VERSION.SDK_INT}",
      )
      return@synchronized false
    }

    val proc = createLogcatProcess()
    logcatProcess = proc
    val job = scope.launch(start = CoroutineStart.LAZY) {
      var currentProcess: java.lang.Process? = proc
      try {
        while (isActive) {
          val activeProcess = currentProcess ?: try {
            createLogcatProcess()
          } catch (e: Exception) {
            android.util.Log.w(TAG, "Logcat process exited; retrying", e)
            delay(RESTART_DELAY_MS)
            continue
          }

          synchronized(readerLock) {
            if (!isActive) {
              activeProcess.destroy()
              return@launch
            }
            logcatProcess = activeProcess
          }

          try {
            readLogcatProcess(activeProcess)
          } catch (e: Exception) {
            if (isActive) {
              android.util.Log.w(TAG, "Logcat stream ended; retrying", e)
            }
          } finally {
            activeProcess.destroy()
            synchronized(readerLock) {
              if (logcatProcess === activeProcess) logcatProcess = null
            }
          }

          currentProcess = null
          if (isActive) delay(RESTART_DELAY_MS)
        }
      } finally {
        val currentJob = currentCoroutineContext().job
        synchronized(readerLock) {
          if (readerJob === currentJob) {
            readerJob = null
            logcatProcess?.destroy()
            logcatProcess = null
          }
        }
      }
    }
    readerJob = job
    job.start()
    true
  }

  private fun createLogcatProcess(): java.lang.Process {
    return ProcessBuilder(
      "logcat",
      "-v", "threadtime",
      "--pid", Process.myPid().toString(),
      "--dividers",
    )
      .redirectErrorStream(true)
      .start()
  }

  private suspend fun readLogcatProcess(proc: java.lang.Process) {
    val context = currentCoroutineContext()
    BufferedReader(InputStreamReader(proc.inputStream)).use { reader ->
      val batch = ArrayList<String>(BATCH_MAX)
      var lastFlushAt = System.currentTimeMillis()

      fun flushBatch() {
        if (batch.isEmpty()) return
        try {
          sendEvent(EVENT_NAME, mapOf("lines" to batch.toList()))
        } catch (e: Exception) {
          android.util.Log.w(TAG, "Unable to deliver logcat batch", e)
        }
        batch.clear()
        lastFlushAt = System.currentTimeMillis()
      }

      while (context.isActive) {
        val line = reader.readLine() ?: break
        batch.add(line)
        if (batch.size >= BATCH_MAX ||
          System.currentTimeMillis() - lastFlushAt >= FLUSH_INTERVAL_MS
        ) {
          flushBatch()
        }
      }
      flushBatch()
    }
  }

  private fun stopReader() {
    val (job, proc) = synchronized(readerLock) {
      val currentJob = readerJob
      val currentProcess = logcatProcess
      readerJob = null
      logcatProcess = null
      currentJob to currentProcess
    }
    job?.cancel()
    proc?.let {
      try {
        it.destroy()
        it.inputStream.close()
      } catch (e: Exception) {
        android.util.Log.w(TAG, "Unable to close logcat process stream", e)
      }
    }
  }
}