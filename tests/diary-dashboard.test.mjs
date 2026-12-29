import assert from "node:assert/strict";
import test from "node:test";
import { renderDiary } from "../frontend/workspace.js";

test("the dashboard shows history and statistics with a separate compose link", async () => {
  const summary = {
    total_diaries: 1,
    analyzed_count: 1,
    distribution: [{ id: "neutral", name: "中性", count: 1, ratio: 1 }],
  };
  const api = {
    async history(filters) {
      assert.deepEqual(filters, { from: "2026-12-28", to: "", emotion: "", after: "previous" });
      return {
        summary,
        entries: [
          {
            id: "diary-1",
            title: "合成日記",
            body: "合成摘要。",
            version: 1,
            entry_date: "2026-12-29",
            analysis: { status: "succeeded", diary_version: 1, emotion_id: "neutral" },
          },
        ],
      };
    },
  };
  const html = await renderDiary(api, new URLSearchParams("from=2026-12-28&after=previous"), new Map());
  assert.match(html, /<h1>我的日記<\/h1>/);
  assert.match(html, /情緒概覽/);
  assert.match(html, /合成日記/);
  assert.match(html, /\?view=new&amp;from=2026-12-28&amp;after=previous">撰寫新日記/);
  assert.doesNotMatch(html, /<textarea|data-submit="save"/);
});

test("the dedicated composer restores a draft and links back to the same list", async () => {
  const drafts = new Map([["new", { values: { title: "草稿標題", body: "\n草稿內容", entry_date: "2026-12-29" } }]]);
  const params = new URLSearchParams("view=new&from=2026-12-28&after=previous");
  const html = await renderDiary({}, params, drafts);
  assert.match(html, /<h1>撰寫新日記<\/h1>/);
  assert.match(html, /data-submit="save" data-draft="new"/);
  assert.match(html, /草稿標題/);
  assert.match(html, /草稿內容/);
  assert.match(html, /\?from=2026-12-28&amp;after=previous#diary-history">返回日記列表/);
  assert.doesNotMatch(html, /情緒概覽|日記篩選/);
});
