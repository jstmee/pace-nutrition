const { checkStatus, readWeights } = require("../core/readWeights");
const active = () => true;
const day = 86400000,
  now = day * 100;
test("reconnect with smaller pages and contiguous time windows", async () => {
  const pause = jest.fn();
  const readWeightRange = jest
    .fn()
    .mockResolvedValueOnce("error:RemoteRecordsService")
    .mockResolvedValueOnce("error:RemoteRecordsDisconnected")
    .mockResolvedValue("[]");
  const r = await readWeights({ readWeightRange }, active, now, pause);
  expect(pause.mock.calls).toEqual([[600], [1200]]);
  const calls = readWeightRange.mock.calls;
  expect(calls.slice(0, 3)).toEqual([
    [now - 7 * day, now, 50],
    [now - 3 * day, now, 10],
    [now - day, now, 10],
  ]);
  expect(calls.at(-1)[0]).toBe(now - 30 * day);
  for (let i = 3; i < calls.length; i++)
    expect(calls[i][1]).toBe(calls[i - 1][0]);
  expect(r.chunks).toHaveLength(calls.length - 2);
});
test("distinguish partial service failure from complete history", async () => {
  const readWeightRange = jest
    .fn()
    .mockResolvedValueOnce("[]")
    .mockResolvedValue("error:RemoteRecordsService");
  expect(
    await readWeights({ readWeightRange }, active, now, jest.fn()),
  ).toMatchObject({
    chunks: ["[]"],
    missingUntil: now - 7 * day,
    code: "RemoteRecordsService",
  });
  expect(readWeightRange).toHaveBeenCalledTimes(4);
});
test.each([
  ["RemoteRecordsQuota", 1],
  ["WeightPermission", 1],
  ["RemoteRecordsService", 3],
])("bound retries for %s", async (code, count) => {
  const readWeightRange = jest.fn().mockResolvedValue("error:" + code);
  await expect(
    readWeights({ readWeightRange }, active, now, jest.fn()),
  ).rejects.toMatchObject({ code });
  expect(readWeightRange).toHaveBeenCalledTimes(count);
});
test("never repeat the faulty legacy reader after a RemoteException", async () => {
  const readWeightsLegacy = jest
    .fn()
    .mockResolvedValueOnce("error:RemoteException")
    .mockResolvedValue("[]");
  await expect(
    readWeights({ readWeights: readWeightsLegacy }, active, now, jest.fn()),
  ).rejects.toMatchObject({ code: "RemoteException" });
  expect(readWeightsLegacy).toHaveBeenCalledTimes(1);
});
test("status retry avoids another prompt", async () => {
  const status = jest
    .fn()
    .mockResolvedValueOnce("error:RemoteStatusTimeout")
    .mockResolvedValue("ready");
  expect(await checkStatus({ status }, active, jest.fn())).toBe("ready");
});
