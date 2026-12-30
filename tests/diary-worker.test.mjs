import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { diaryWorker } from "../edge/worker.js";
import { emotionIds, modelGeneration, modelVersion, taxonomyVersion } from "../frontend/model-metadata.js";

const migration = readFileSync(new URL("../migrations/0001_diaries.sql", import.meta.url), "utf8");

test("saved diaries and client model results stay with their owner and current version", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(migration);
  const DIARIES = {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      return {
        bind: (...values) => ({
          first: async () => statement.get(...values),
          all: async () => ({ results: statement.all(...values) }),
        }),
      };
    },
  };
  const worker = diaryWorker({
    authorize: (request) => request.headers.get("x-test-owner"),
  });
  const call = (path = "", owner = "alice", method = "GET", payload) =>
    worker.fetch(
      new Request("https://diary.test/api/v1/diaries" + path, {
        method,
        headers: { "x-test-owner": owner, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }),
      { DIARIES },
    );

  try {
    assert.equal((await call("", "")).status, 401);
    const draft = {
      entry_date: "2026-12-28",
      title: "合成測試",
      body: "今天過得很平靜。",
    };
    assert.equal((await call("", "alice", "POST", { ...draft, body: " " })).status, 400);
    assert.equal((await call("", "alice", "POST", { ...draft, body: "測".repeat(5001) })).status, 400);
    const fullLength = await call("", "alice", "POST", {
      ...draft,
      body: "測".repeat(5000),
    });
    assert.equal(fullLength.status, 201);
    const fullLengthEntry = await fullLength.json();
    assert.equal(fullLengthEntry.body.length, 5000);
    assert.equal((await call("/" + fullLengthEntry.id, "alice", "DELETE", { version: 1 })).status, 200);
    const created = await call("", "alice", "POST", draft);
    assert.equal(created.status, 201);
    assert.equal(created.headers.get("Cache-Control"), "no-store");
    const { id } = await created.json();
    const path = "/" + id;
    assert.deepEqual((await (await call("", "bob")).json()).entries, []);
    assert.equal((await call(path, "bob")).status, 404);
    assert.equal(
      (
        await call(path + "/analyses", "bob", "POST", {
          version: 1,
          emotion_id: "neutral",
        })
      ).status,
      404,
    );
    const outdated = await call(path + "/analyses", "alice", "POST", {
      version: 1,
      emotion_id: "vad-2-2",
    });
    assert.equal(outdated.status, 409);
    sqlite
      .prepare("UPDATE diaries SET analysis_status = 'succeeded', analysis_result = ? WHERE id = ?")
      .run(JSON.stringify({ emotion_id: "vad-2-2", emotion_name: "平靜" }), id);
    const read = await (await call(path)).json();
    assert.equal(read.analysis.emotion_name, "平靜");
    assert.equal(read.analysis.diary_version, 1);
    assert.equal(read.analysis.model_generation, undefined);
    assert.equal((await call("/older-analyses", "")).status, 401);
    assert.deepEqual((await (await call("/older-analyses", "bob")).json()).entries, []);
    assert.deepEqual((await (await call("/older-analyses")).json()).entries, [{ id, version: 1 }]);
    const updatedResult = {
      version: 1,
      emotion_id: "vad-2-2",
      model_version: modelVersion,
      taxonomy_version: taxonomyVersion,
      model_generation: modelGeneration,
      emotion_scores: emotionIds.map((id) => Number(id === "vad-2-2")),
      previous_analysis_id: null,
    };
    const end = path + "/analyses";
    assert.equal(
      (
        await call(end, "alice", "POST", {
          ...updatedResult,
          model_generation: 1,
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await call(end, "alice", "POST", {
          ...updatedResult,
          emotion_id: "neutral",
        })
      ).status,
      400,
    );
    assert.equal((await call(end, "alice", "POST", { version: 1, failed: true })).status, 200);
    assert.equal((await (await call(path)).json()).analysis.emotion_name, "平靜");
    const firstReanalysis = await (await call(end, "alice", "POST", updatedResult)).json();
    assert.equal(firstReanalysis.analysis.model_generation, modelGeneration);
    assert.deepEqual(firstReanalysis.analysis.emotion_scores, updatedResult.emotion_scores);
    assert.ok(firstReanalysis.analysis.analysis_id);
    assert.deepEqual((await (await call("/older-analyses")).json()).entries, []);
    assert.equal((await call(end, "alice", "POST", updatedResult)).status, 409);
    const repeated = await (
      await call(end, "alice", "POST", {
        ...updatedResult,
        previous_analysis_id: firstReanalysis.analysis.analysis_id,
      })
    ).json();
    assert.notEqual(repeated.analysis.analysis_id, firstReanalysis.analysis.analysis_id);
    assert.equal((await call("/history", "")).status, 401);
    assert.equal((await call("/summary", "")).status, 401);
    assert.equal((await call("/history?after=invalid")).status, 400);
    assert.deepEqual((await (await call("/history", "bob")).json()).entries, []);
    const add = sqlite.prepare(
      "INSERT INTO diaries (owner_id, id, entry_date, title, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    );
    for (let index = 0; index < 26; index++) {
      add.run(
        "alice",
        `00000000-0000-0000-0000-${String(index).padStart(12, "0")}`,
        "2026-12-20",
        "較早的測試日記",
        "長".repeat(5000),
        "2026-12-29T00:00:00.000Z",
      );
    }
    const history = await (await call("/history")).json();
    assert.equal(history.entries.length, 25);
    assert.equal(history.entries[0].id, id);
    assert.equal(history.entries[0].analysis.emotion_scores, undefined);
    assert.equal(history.entries[1].body.length, 110);
    assert.equal(history.summary.total_diaries, 27);
    assert.deepEqual(history.summary.distribution, [{ id: "vad-2-2", name: "平靜", count: 1, ratio: 1 }]);
    const previous = await (await call("/history?after=" + encodeURIComponent(history.after))).json();
    assert.equal(previous.entries.length, 2);
    assert.equal(previous.after, null);
    assert.equal(new Set([...history.entries, ...previous.entries].map((entry) => entry.id)).size, 27);
    const filtered = await (await call("/history?from=2026-12-28&emotion=vad-2-2")).json();
    assert.deepEqual(
      filtered.entries.map((entry) => entry.id),
      [id],
    );
    assert.equal(filtered.summary.total_diaries, 27);
    const earlierSummary = await (await call("/summary?to=2026-12-20")).json();
    assert.equal(earlierSummary.total_diaries, 26);
    assert.equal(earlierSummary.statuses.not_requested, 26);
    assert.deepEqual(earlierSummary.distribution, []);
    assert.deepEqual(earlierSummary.trend, []);
    const period = await (await call("/summary")).json();
    assert.deepEqual(
      period.trend.map(({ month, analyzed_count }) => [month, analyzed_count]),
      [["2026-12", 1]],
    );
    assert.deepEqual((await (await call("/summary", "bob")).json()).trend, []);
    const update = await call(path, "alice", "PATCH", {
      ...draft,
      version: 1,
      body: "修訂版。",
    });
    assert.equal((await update.json()).analysis.status, "not_requested");
    assert.equal(
      (
        await call(path + "/analyses", "alice", "POST", {
          version: 1,
          emotion_id: "neutral",
        })
      ).status,
      409,
    );
    assert.equal((await call(path, "alice", "DELETE", { version: 2 })).status, 200);
    assert.equal((await call(path)).status, 404);
  } finally {
    sqlite.close();
  }
});
