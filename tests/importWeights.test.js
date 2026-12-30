const { importWeights } = require("../core/importWeights");
const { empty, validate } = require("../core/data");
const records = JSON.stringify([
  { date: "2025-01-01", time: 1735722000000, kg: 78.9 },
]);
function setup() {
  const bridge = {
    status: jest.fn().mockResolvedValue("ready"),
    requestWeight: jest.fn(),
    readWeights: jest.fn().mockResolvedValue(records),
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
    run: () =>
      importWeights(
        bridge,
        () => store,
        () => true,
      ),
  };
}
test("recheck Android grant even when the prompt callback returns false", async () => {
  const { bridge, store, run } = setup();
  bridge.status.mockResolvedValueOnce("permission");
  bridge.requestWeight.mockResolvedValue(false);
  expect((await run()).message).toContain("1 added");
  expect(store.data.days["2025-01-01"].weight).toBe(78.9);
  await run();
  expect(store.change).toHaveBeenCalledTimes(1);
});
test("denied weight access never triggers reads", async () => {
  const { bridge, run } = setup();
  bridge.status.mockResolvedValue("permission");
  expect((await run()).message).toContain("App permissions");
  expect(bridge.readWeights).not.toHaveBeenCalled();
});
test.each([
  ["error:SecurityException", "HC-READ-SecurityException"],
  ["not json", "HC-DECODE"],
  ["error:WindowInactive", "Keep Pace visible"],
])("reports failure for %s without saving", async (raw, message) => {
  const { bridge, store, run } = setup();
  bridge.readWeights.mockResolvedValue(raw);
  expect((await run()).message).toContain(message);
  expect(store.change).not.toHaveBeenCalled();
});
test("storage failures do not expose measurements or suggest permission issues", async () => {
  const { store, run } = setup();
  store.change.mockImplementation(() => {
    throw Error(records);
  });
  const { message } = await run();
  expect(message).toContain("HC-SAVE");
  expect(message).not.toContain("78.9");
});
