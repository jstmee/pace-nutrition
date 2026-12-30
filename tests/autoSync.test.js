const { createAutoSync } = require("../core/autoSync");
const { empty, validate } = require("../core/data");
const reading = {
  date: "2025-01-02",
  time: Date.parse("2025-01-02T10:00Z"),
  kg: 72,
};
function setup(mode = "foreground") {
  const state = { mode };
  const store = {
    data: empty(),
    change: jest.fn((update) => {
      store.data = validate({ ...store.data, ...update });
    }),
  };
  const bridge = {
    syncSnapshot: jest.fn(async () =>
      JSON.stringify({ mode, rows: [], revision: "" }),
    ),
    configureSync: jest.fn(async (next) => {
      mode = next;
    }),
    acknowledgeSync: jest.fn(),
    status: jest.fn().mockResolvedValue("ready"),
    backgroundStatus: jest.fn().mockResolvedValue("ready"),
    requestWeight: jest.fn(),
    requestBackground: jest.fn(),
    readWeightRange: jest.fn().mockResolvedValue(JSON.stringify([reading])),
  };
  const sync = createAutoSync(
    bridge,
    () => store,
    (update) => Object.assign(state, update),
    () => true,
    () => reading.time + 100,
  );
  return { bridge, sync, store, state };
}
test("auto-sync is opt-in and never prompts during refresh", async () => {
  const { sync, bridge } = setup("off");
  await sync.refresh();
  expect(bridge.status).not.toHaveBeenCalled();
  await sync.enable(false);
  expect(bridge.requestBackground).not.toHaveBeenCalled();
  bridge.status.mockResolvedValue("permission");
  await sync.refresh();
  expect(bridge.requestWeight).not.toHaveBeenCalled();
  expect(bridge.readWeightRange).toHaveBeenCalledTimes(1);
});
test("reads on resume and ignores duplicates and manual edits", async () => {
  const { sync, store } = setup();
  await sync.refresh();
  expect(store.data.days[reading.date].weight).toBe(72);
  await sync.refresh();
  store.data.days[reading.date] = { items: [], weight: 77, healthTime: null };
  await sync.refresh();
  expect(store.change).toHaveBeenCalledTimes(1);
  expect(store.data.days[reading.date].weight).toBe(77);
});
test("background readings saved before acknowledgement even when current service fails", async () => {
  const { bridge, sync, store } = setup("background");
  bridge.syncSnapshot.mockResolvedValue(
    JSON.stringify({ mode: "background", revision: "a", rows: [reading] }),
  );
  bridge.status.mockRejectedValue(new Error("offline"));
  await sync.refresh();
  expect(store.data.days[reading.date].weight).toBe(72);
  expect(bridge.acknowledgeSync).toHaveBeenCalledWith("a");
});
test("failed storage does not discard queued weights", async () => {
  const { bridge, sync, store } = setup("background");
  bridge.syncSnapshot.mockResolvedValue(
    JSON.stringify({ mode: "background", revision: "b", rows: [reading] }),
  );
  store.change.mockImplementation(() => {
    throw Error("disk");
  });
  await sync.refresh();
  expect(bridge.acknowledgeSync).not.toHaveBeenCalled();
});
test.each(["unsupported", "permission"])(
  "foreground fallback when background is %s",
  async (access) => {
    const { bridge, sync, state } = setup("off");
    bridge.backgroundStatus.mockResolvedValue(access);
    expect(await sync.enable(true)).toBe("foreground");
    expect(state.mode).toBe("foreground");
    expect(bridge.requestBackground).toHaveBeenCalledTimes(
      access === "permission" ? 1 : 0,
    );
  },
);
test("turning off cancels in-flight data and overlapping reads", async () => {
  const { bridge, sync, store } = setup();
  let release;
  const started = new Promise((start) =>
    bridge.readWeightRange.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve;
          start();
        }),
    ),
  );
  const result = sync.refresh();
  await started;
  await sync.refresh();
  await sync.disable();
  release(JSON.stringify([reading]));
  await result;
  expect(bridge.readWeightRange).toHaveBeenCalledTimes(1);
  expect(store.change).not.toHaveBeenCalled();
});
test("opt in once and fall back on permission revocation", async () => {
  const { bridge, sync, state } = setup("off");
  bridge.backgroundStatus.mockResolvedValueOnce("permission");
  expect(await sync.enable(true)).toBe("background");
  expect(bridge.requestBackground).toHaveBeenCalledTimes(1);
  bridge.backgroundStatus.mockResolvedValue("permission");
  await sync.refresh();
  expect(state.mode).toBe("foreground");
  expect(bridge.requestBackground).toHaveBeenCalledTimes(1);
});
