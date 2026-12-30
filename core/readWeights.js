const DAY = 86400000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function checkNative(value) {
  if (typeof value === "string" && value.startsWith("error:")) {
    throw Object.assign(new Error(), { code: value.slice(6) });
  }
  return value;
}

function retryable(error) {
  const code = error?.code;
  return (
    typeof code === "string" &&
    /^(Remote(Records|Status)(Service|Disconnected|TooLarge|Timeout|Pagination)|RemoteException|DeadObjectException|TransactionTooLargeException|IOException)$/.test(
      code,
    )
  );
}

async function checkStatus(bridge, active, pause = wait) {
  try {
    return checkNative(await bridge.status());
  } catch (error) {
    if (!retryable(error)) throw error;
    await pause(600);
    if (!active()) return;
    return checkNative(await bridge.status());
  }
}

// Fetch newest first. Only move the cursor once the whole window has succeeded.
// A failed range is retried from page one and never contributes partial pages.
async function readWeights(bridge, active, now = Date.now(), pause = wait) {
  const chunks = [];
  const since = now - 30 * DAY;
  let end = now;
  let retries = 0;
  let width = 7;
  const legacy = typeof bridge.readWeightRange !== "function";
  while (end > since && active()) {
    const start = legacy ? since : Math.max(since, end - width * DAY);
    try {
      const raw = legacy
        ? await bridge.readWeights()
        : await bridge.readWeightRange(start, end, retries ? 10 : 50);
      chunks.push(checkNative(raw));
      end = start;
      width = 7;
      retries = 0;
    } catch (error) {
      // The old native method loops internally. Never repeat that entire call.
      if (legacy || !retryable(error)) throw error;
      if (retries === 2) {
        if (!chunks.length) throw error;
        return { chunks, missingUntil: end, code: error.code };
      }
      await pause(600 * 2 ** retries);
      retries++;
      width = retries === 1 ? 3 : 1;
    }
  }
  return { chunks };
}

// No lower date bound. Android pages through all records it still holds.
async function readHistory(bridge, active, pause = wait) {
  let access = checkNative(await bridge.historyStatus());
  if (!active()) return;
  if (access === "permission") {
    await bridge.requestHistory();
    if (!active()) return;
    access = checkNative(await bridge.historyStatus());
  }
  if (access !== "ready") {
    const code =
      access === "unsupported"
        ? "HistoryUnavailable"
        : access === "weight"
          ? "WeightPermission"
          : "HistoryPermission";
    throw Object.assign(new Error(), { code });
  }
  for (const size of [100, 50, 10]) {
    if (!active()) return;
    try {
      return { chunks: [checkNative(await bridge.readWeightHistory(size))] };
    } catch (error) {
      if (!retryable(error) || size === 10) throw error;
      await pause(size === 100 ? 600 : 1200);
    }
  }
}

module.exports = { checkStatus, readWeights, readHistory };
