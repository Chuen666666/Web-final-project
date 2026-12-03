import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { readFilters, searchArticles } from "../frontend/catalog.js";

const fixture = JSON.parse(await readFile(new URL("../frontend/data/samples.json", import.meta.url), "utf8"));

test("sample articles use unique IDs and existing sources, categories and topics", () => {
  const ids = new Set();
  for (const article of fixture.articles) {
    assert(!ids.has(article.id), `duplicate article ID: ${article.id}`);
    ids.add(article.id);
    assert(fixture.sources.some(({ id }) => id === article.sourceId), article.id);
    assert(fixture.categories.some(({ id }) => id === article.categoryId), article.id);
    assert(article.topicIds.every((topic) => fixture.topics.some(({ id }) => id === topic)), article.id);
  }
  assert(ids.size > 0);
});

test("search combines a normalized keyword, source and inclusive date range", () => {
  const catalog = {
    articles: [
      { id: "a", title: "閱讀 ＡＢＣ", sourceId: "journals", publishedAt: "2026-11-01" },
      { id: "b", title: "ABC", sourceId: "journals", publishedAt: "2026-11-30" },
      { id: "c", title: "ABC", sourceId: "others", publishedAt: "2026-11-01" },
      { id: "d", title: "ABC", sourceId: "journals", publishedAt: "2026-12-01" },
      { id: "e", title: "ABC", sourceId: "journals", publishedAt: "2026-11-05", hidden: true },
      { id: "f", title: "日記", sourceId: "journals", publishedAt: "2026-11-05" },
    ],
  };
  const filters = readFilters(new URLSearchParams("q=abc&source=journals&from=2026-11-01&to=2026-11-30&sort=oldest"));
  assert.deepEqual(searchArticles(catalog, filters).map(({ id }) => id), ["a", "b"]);
  assert.deepEqual(searchArticles(catalog, { ...filters, from: "2026-12-01" }), []);
});

test("search can use the original text when the title and summary do not match", () => {
  const catalog = {
    articles: [
      { id: "original", title: "日記", summary: "摘要", original: { paragraphs: ["展覽紀錄"] } },
      { id: "other", title: "日記", summary: "其他", original: { paragraphs: ["閱讀筆記"] } },
    ],
  };
  assert.deepEqual(searchArticles(catalog, { q: "展覽" }).map(({ id }) => id), ["original"]);
});
