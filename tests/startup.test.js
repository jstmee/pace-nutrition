jest.mock("react-native", () => ({
  Platform: { OS: "android" },
  AppState: {
    currentState: "active",
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  },
}));
jest.mock("expo", () => ({ requireOptionalNativeModule: jest.fn() }));
jest.mock("../storage/store", () => ({
  useStore: { getState: () => ({ data: { days: {} } }) },
}));
beforeEach(() => {
  jest.resetModules();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

test("dashboard startup does not load the Android bridge synchronously", async () => {
  const { requireOptionalNativeModule: load } = require("expo");
  load.mockImplementation(() => {
    throw Error("unavailable");
  });
  const { watchWeights } = require("../storage/autoSync");
  const dispose = watchWeights();
  expect(load).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(2000);
  expect(load).toHaveBeenCalledTimes(1);
  dispose();
  await jest.advanceTimersByTimeAsync(300000);
  expect(load).toHaveBeenCalledTimes(1);
});

test("a failing sync service leaves the app available", async () => {
  const { requireOptionalNativeModule: load } = require("expo");
  load.mockReturnValue({
    syncSnapshot: jest.fn().mockRejectedValue(Error("service unavailable")),
  });
  const { watchWeights, useSyncState } = require("../storage/autoSync");
  const dispose = watchWeights();
  await jest.advanceTimersByTimeAsync(2000);
  expect(useSyncState.getState().notice).toContain("retry");
  dispose();
});
