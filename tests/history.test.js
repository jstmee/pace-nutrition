const { importWeights } = require("../core/importWeights");
const { empty, validate } = require("../core/data");
const { shift } = require("../core/dates");

function setup() {
  const bridge = {
    status: jest.fn().mockResolvedValue("ready"),
    historyStatus: jest.fn().mockResolvedValue("ready"),
    requestHistory: jest.fn(),
    readWeightRange: jest.fn().mockResolvedValue("[]"),
    readWeightHistory: jest.fn().mockResolvedValue("[]"),
  };
  const store = {
    data: empty(),
    change: jest.fn((update) => {
      store.data = validate({ ...store.data, ...update });
    }),
  };
  return {
    bridge,
    store,
    run: (full = true) =>
      importWeights(
        bridge,
        () => store,
        () => true,
        full,
      ),
  };
}
test("all years, no duplicate writes and no manual replacements", async () => {
  const { bridge, store, run } = setup();
  const rows = Array.from({ length: 3650 }, (_, i) => {
    const date = shift("2010-01-01", i);
    return { date, kg: 80, time: Date.parse(date + "T08:00Z") };
  });
  store.data.days[rows[0].date] = { items: [], weight: 70 };
  bridge.historyStatus.mockResolvedValueOnce("permission");
  bridge.readWeightHistory.mockResolvedValue(JSON.stringify(rows));
  expect((await run()).message).toContain("3649 added");
  expect(store.data.days[rows[0].date].weight).toBe(70);
  expect(store.data.days[rows.at(-1).date].weight).toBe(80);
  expect((await run()).message).toContain("0 added");
  expect(store.change).toHaveBeenCalledTimes(1);
  expect(bridge.requestHistory).toHaveBeenCalledTimes(1);
  expect(bridge.readWeightRange).not.toHaveBeenCalled();
});
test.each(["permission", "unsupported", "weight"])(
  "history access %s leaves saved data alone",
  async (access) => {
    const { bridge, store, run } = setup();
    bridge.historyStatus.mockResolvedValue(access);
    expect((await run()).message).not.toContain("Full history checked");
    expect(bridge.readWeightHistory).not.toHaveBeenCalled();
    expect(store.change).not.toHaveBeenCalled();
    expect(bridge.requestHistory).toHaveBeenCalledTimes(
      access === "permission" ? 1 : 0,
    );
  },
);
test("recent mode does not ask for history", async () => {
  const { bridge, run } = setup();
  await run(false);
  expect(bridge.historyStatus).not.toHaveBeenCalled();
  expect(bridge.requestHistory).not.toHaveBeenCalled();
  expect(bridge.readWeightRange).toHaveBeenCalled();
});
