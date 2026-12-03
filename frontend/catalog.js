import { getArticleEmotion } from "./emotions.js";

const sampleFile = new URL("./data/samples.json", import.meta.url);
const storageKey = "article-index-workspace-v1";

export async function loadCatalog() {
  const response = await fetch(sampleFile);
  if (!response.ok) throw new Error("無法讀取文章資料。");

  const sample = await response.json();
  let saved;
  let writable = true;
  try {
    const stored = localStorage.getItem(storageKey);
    saved = stored ? JSON.parse(stored) : null;
  } catch {
    writable = false;
  }

  const workspace = {
    sources: saved?.sources ?? sample.sources,
    categories: saved?.categories ?? sample.categories,
    articleEdits: saved?.articleEdits ?? {},
    schedules: saved?.schedules ?? [],
    models: saved?.models ?? [],
  };
  const articles = sample.articles.map((article) => ({
    ...article,
    ...workspace.articleEdits[article.id],
  }));
  return { ...sample, emotions: sample.emotions ?? [], ...workspace, articles, workspace, writable };
}

export function saveWorkspace(catalog, change) {
  if (!catalog.writable) throw new Error("瀏覽器目前無法儲存本機設定。");
  localStorage.setItem(storageKey, JSON.stringify({ ...catalog.workspace, ...change }));
}

export function publicArticles(catalog) {
  return catalog.articles.filter((article) => !article.hidden);
}

export function countBy(articles, getValues) {
  const counts = new Map();
  for (const article of articles) {
    for (const value of getValues(article)) {
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return counts;
}

const normalize = (value) => String(value ?? "").normalize("NFKC").toLocaleLowerCase("zh-Hant");
const published = (article) => Date.parse(article.publishedAt) || 0;
const publishedDay = (article) => article.publishedAt?.slice(0, 10) ?? "";
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value) {
  if (!datePattern.test(value) || !Number.isFinite(Date.parse(value))) return false;
  return new Date(value).toISOString().startsWith(value);
}

export function readFilters(params) {
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const sort = params.get("sort");
  const page = Number(params.get("page"));
  return {
    q: (params.get("q") ?? "").slice(0, 120).trim(),
    emotion: params.get("emotion") ?? "",
    category: params.get("category") ?? "",
    source: params.get("source") ?? "",
    topic: params.get("topic") ?? "",
    from: validDate(from) ? from : "",
    to: validDate(to) ? to : "",
    sort: ["newest", "oldest", "relevance"].includes(sort) ? sort : "relevance",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
}

export function searchArticles(catalog, filters) {
  if (filters.from && filters.to && filters.from > filters.to) return [];
  const terms = [...new Set(normalize(filters.q).split(/\s+/).filter(Boolean))];
  const matches = [];

  for (const article of publicArticles(catalog)) {
    if (filters.emotion && getArticleEmotion(article, catalog.emotions).id !== filters.emotion) continue;
    if (filters.category && article.categoryId !== filters.category) continue;
    if (filters.source && article.sourceId !== filters.source) continue;
    if (filters.topic && !article.topicIds.includes(filters.topic)) continue;
    const day = publishedDay(article);
    if ((filters.from || filters.to) && !day) continue;
    if (filters.from && day < filters.from) continue;
    if (filters.to && day > filters.to) continue;

    const title = normalize(article.title);
    const summary = normalize(article.summary);
    const body = normalize(article.original?.paragraphs?.join(" "));
    const scores = terms.map((term) => (
      (title.includes(term) ? 5 : 0)
      + (summary.includes(term) ? 3 : 0)
      + (body.includes(term) ? 1 : 0)
    ));
    if (scores.some((score) => score === 0)) continue;
    matches.push({ article, score: scores.reduce((total, score) => total + score, 0) });
  }

  return matches.sort((left, right) => {
    const byDate = published(right.article) - published(left.article);
    const byScore = filters.sort === "relevance" ? right.score - left.score : 0;
    return byScore || (filters.sort === "oldest" ? -byDate : byDate)
      || left.article.id.localeCompare(right.article.id);
  }).map(({ article }) => article);
}

export function relatedArticles(catalog, article) {
  const related = publicArticles(catalog).filter(({ id }) => id !== article.id);
  return related.map((candidate) => ({
    candidate,
    score: (article.categoryId && candidate.categoryId === article.categoryId ? 2 : 0)
      + candidate.topicIds.filter((id) => article.topicIds.includes(id)).length,
  })).filter(({ score }) => score > 0).sort((left, right) => (
    right.score - left.score || published(right.candidate) - published(left.candidate)
  )).slice(0, 3).map(({ candidate }) => candidate);
}

export function relatedCategories(articles, categoryId) {
  const topics = new Set(
    articles.filter((article) => article.categoryId === categoryId).flatMap((article) => article.topicIds),
  );
  const peers = articles.filter(
    (article) => article.categoryId !== categoryId && article.topicIds.some((id) => topics.has(id)),
  );
  return [...countBy(peers, (article) => [article.categoryId])]
    .sort((left, right) => right[1] - left[1]).slice(0, 3).map(([id]) => id);
}
