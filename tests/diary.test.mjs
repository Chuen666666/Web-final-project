import assert from "node:assert/strict";
import test from "node:test";
import { createDiaryApi, groupOf, readFilters, summarizeDiaries } from "../frontend/diary.js";

const now = () => new Date("2026-12-10T04:00:00Z");
const newApi = (wait = async () => {}) => createDiaryApi({ now, makeId: () => "created", wait });
const payload = { entry_date: "2026-12-10", body: "今天很開心。" };

test("a new account starts empty and samples belong to a separate demo", async () => {
  const account = newApi();
  const demo = createDiaryApi({ includeSamples: true, now });
  assert.deepEqual(await account.list(), []);
  assert.equal((await account.summary()).total_diaries, 0);
  assert.equal(await account.get("sample-0"), undefined);
  const samples = await demo.list();
  assert.ok(samples.length > 0 && samples.every((entry) => entry.sample));
  assert.ok((await demo.summary()).analyzed_count > 0);
  const { id } = await account.create(payload);
  assert.equal(await demo.get(id), undefined);
  await demo.remove(samples[0].id, samples[0].version);
  assert.equal((await account.list()).length, 1);
  assert.deepEqual(await newApi().list(), []);
});

test("model labels reach filters and statistics without falling back to demo rules", async () => {
  let calls = 0;
  const model = {
    emotion_id: "vad-0-1",
    emotion_name: "焦慮",
    model_version: "test",
    taxonomy_version: "mood-meter-1",
  };
  const api = createDiaryApi({
    now,
    makeId: () => "model-diary",
    analyzeText: async (text) => {
      assert.equal(text, payload.body);
      if (++calls === 1) throw new Error("offline");
      return model;
    },
  });
  const { id, version } = await api.create(payload);
  await api.analyze(id, version);
  assert.equal(groupOf(await api.get(id)), "failed");
  await api.analyze(id, version);
  const entry = await api.get(id);
  assert.deepEqual(entry.analysis, { ...model, status: "succeeded", diary_version: version });
  assert.equal((await api.list(readFilters(new URLSearchParams("emotion=vad-0-1")))).length, 1);
  assert.deepEqual((await api.summary()).distribution, [{ id: "vad-0-1", name: "焦慮", count: 1, ratio: 1 }]);
});

test("statistics use eligible current results and count other statuses separately", () => {
  const entries = [
    { entry_date: "2026-12-10", version: 2, analysis: { diary_version: 2, status: "succeeded", emotion_id: "joy" } },
    { entry_date: "2026-12-10", version: 2, analysis: { diary_version: 1, status: "succeeded", emotion_id: "joy" } },
    { entry_date: "2026-12-10", version: 1, analysis: { diary_version: 1, status: "succeeded", emotion_id: null } },
    { entry_date: "2026-12-10", version: 1, analysis: { diary_version: 1, status: "failed" } },
    { entry_date: "2026-12-11", version: 1, analysis: { diary_version: 1, status: "pending" } },
  ].map((entry) => ({ ...entry, created_at: "2026-12-10T04:00:00Z" }));
  const summary = summarizeDiaries(entries, { from: "2026-12-10", to: "2026-12-10" });
  assert.equal(summary.total_diaries, 4);
  assert.equal(summary.analyzed_count, 1);
  assert.deepEqual(
    summary.distribution.map(({ ratio }) => ratio),
    [1],
  );
  assert.deepEqual(summary.statuses, { not_requested: 1, pending: 0, failed: 1, unclassified: 1 });
});

test("an edit during analysis discards the stale result and a delete removes it from statistics", async () => {
  let complete;
  const api = newApi(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );
  const { id, version } = await api.create(payload);
  const pending = api.analyze(id, version);
  assert.equal(groupOf(await api.get(id)), "pending");
  await api.update(id, version, { ...payload, body: "還在整理文字。" });
  complete();
  await pending;
  assert.equal(groupOf(await api.get(id)), "not_requested");
  await api.remove(id, 2);
  assert.equal((await api.summary({ from: payload.entry_date })).total_diaries, 0);
});

test("validation and failed, retry, ambiguous analysis states", async () => {
  let attempts = 0;
  const api = newApi(async () => {
    if (attempts++ === 0) throw new Error("simulated failure");
  });
  await assert.rejects(api.create({ ...payload, body: "  " }), /日記內容/);
  assert.throws(() => readFilters(new URLSearchParams("from=2026-12-11&to=2026-12-10")), /起始日期/);
  const { id, version } = await api.create({ ...payload, body: "有點開心，也有點擔心。" });
  await api.analyze(id, version);
  assert.equal(groupOf(await api.get(id)), "failed");
  await api.analyze(id, version);
  assert.equal(groupOf(await api.get(id)), "unclassified");
  assert.equal((await api.list({ emotion: "unclassified" })).length, 1);
});
