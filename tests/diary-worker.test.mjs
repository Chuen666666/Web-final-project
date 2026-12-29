import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { diaryWorker } from "../edge/worker.js";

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
  const worker = diaryWorker({ authorize: (request) => request.headers.get("x-test-owner") });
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
    const draft = { entry_date: "2026-12-28", title: "合成測試", body: "今天過得很平靜。" };
    const created = await call("", "alice", "POST", draft);
    assert.equal(created.status, 201);
    assert.equal(created.headers.get("Cache-Control"), "no-store");
    const { id } = await created.json();
    const path = "/" + id;
    assert.deepEqual((await (await call("", "bob")).json()).entries, []);
    assert.equal((await call(path, "bob")).status, 404);
    assert.equal((await call(path + "/analyses", "bob", "POST", { version: 1, emotion_id: "neutral" })).status, 404);
    const saved = await call(path + "/analyses", "alice", "POST", { version: 1, emotion_id: "vad-2-2" });
    assert.equal(saved.status, 200);
    const read = await (await call(path)).json();
    assert.equal(read.analysis.emotion_name, "平靜");
    assert.equal(read.analysis.diary_version, 1);
    const update = await call(path, "alice", "PATCH", { ...draft, version: 1, body: "修訂版。" });
    assert.equal((await update.json()).analysis.status, "not_requested");
    assert.equal((await call(path + "/analyses", "alice", "POST", { version: 1, emotion_id: "neutral" })).status, 409);
    assert.equal((await call(path, "alice", "DELETE", { version: 2 })).status, 200);
    assert.equal((await call(path)).status, 404);
  } finally {
    sqlite.close();
  }
});
