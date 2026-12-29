import assert from "node:assert/strict";
import test from "node:test";
import { createDiaryApi, groupOf, readFilters, summarizeDiaries } from "../frontend/diary.js";
import { blendTitleScore } from "../frontend/model-metadata.js";

const now = () => new Date("2026-12-10T04:00:00Z");
const newApi = (analyzeText) => createDiaryApi({ now, makeId: () => "created", analyzeText });
const payload = { entry_date: "2026-12-10", body: "今天很開心。" };

test("new diary stores start empty and changes stay in the original store", async () => {
  const account = newApi();
  assert.deepEqual(await account.list(), []);
  assert.equal((await account.summary()).total_diaries, 0);
  await account.create(payload);
  assert.equal((await account.list()).length, 1);
  assert.deepEqual(await newApi().list(), []);
});

test("analysis requires a configured model", async () => {
  const api = newApi();
  const { id, version } = await api.create(payload);
  await assert.rejects(api.analyze(id, version), /尚未啟用模型分析/);
  assert.equal(groupOf(await api.get(id)), "not_requested");
});

test("the title adds only 15 percent to the score", () => {
  assert.equal(blendTitleScore(4, undefined), 4);
  assert.equal(blendTitleScore(4, 0), 3.4);
});

test("manual reanalysis of an existing diary leaves its result intact on failure", async () => {
  let attempts = 0;
  const api = newApi(async (body, title) => {
    assert.equal(body, payload.body);
    assert.equal(title, "心情");
    if (++attempts === 2) throw new Error("model offline");
    return { emotion_id: attempts === 1 ? "neutral" : "vad-2-2", model_generation: 2 };
  });
  const { id, version } = await api.create({ ...payload, title: "心情" });
  await api.analyze(id, version);
  await api.analyze(id, version);
  assert.equal(attempts, 1);
  await assert.rejects(api.analyze(id, version, { replace: true }), /model offline/);
  assert.equal(groupOf(await api.get(id)), "neutral");
  await api.analyze(id, version, { replace: true });
  assert.equal(groupOf(await api.get(id)), "vad-2-2");
});

test("model labels reach filters and statistics", async () => {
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
    {
      entry_date: "2026-12-10",
      version: 2,
      analysis: { diary_version: 2, status: "succeeded", emotion_id: "neutral" },
    },
    {
      entry_date: "2026-12-10",
      version: 2,
      analysis: { diary_version: 1, status: "succeeded", emotion_id: "vad-1-3" },
    },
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
  complete({ emotion_id: "neutral" });
  await pending;
  assert.equal(groupOf(await api.get(id)), "not_requested");
  await api.remove(id, 2);
  assert.equal((await api.summary({ from: payload.entry_date })).total_diaries, 0);
});

test("validation and failed, retry, ambiguous analysis states", async () => {
  let attempts = 0;
  const api = newApi(async () => {
    if (attempts++ === 0) throw new Error("simulated failure");
    return { emotion_id: null };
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
