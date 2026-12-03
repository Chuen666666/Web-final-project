import { countBy, publicArticles, readFilters, relatedArticles, relatedCategories, searchArticles } from "./catalog.js";
import { escapeHtml as e, link, returnUrl, selectOptions, timeTag, webUrl } from "./view-utils.js";

const pageSize = 8;
const currentLocation = () => window.location.search || "?";

function originalHref(article, back = currentLocation()) {
  if (article.original?.kind === "sample") return link({ view: "original", id: article.id, back });
  return e(webUrl(article.original?.url));
}

function articleRow(article, catalog) {
  const source = catalog.sources.find(({ id }) => id === article.sourceId);
  const category = catalog.categories.find(({ id }) => id === article.categoryId);
  const original = originalHref(article);
  return `
    <li class="result-row">
      <article>
        <div class="result-meta">
          ${source ? `<span>${e(source.name)}</span>` : ""}
          ${timeTag(article.publishedAt)}
        </div>
        <h3><a href="${link({ view: "article", id: article.id, back: currentLocation() })}">${e(article.title)}</a></h3>
        <p>${e(article.summary)}</p>
        ${category || original ? `<div class="result-actions">
          ${category ? `<a class="classification" href="${link({ view: "categories", category: category.id })}">${e(category.name)}</a>` : ""}
          ${original ? `<a class="original-link" href="${original}" aria-label="原文：${e(article.title)}">原文</a>` : ""}
        </div>` : ""}
      </article>
    </li>`;
}

function resultList(articles, catalog) {
  return `<ul class="result-list" role="list">${articles.map((article) => articleRow(article, catalog)).join("")}</ul>`;
}

function emptyState(title, body, action = "", href = "?", heading = "h2") {
  return `
    <div class="empty-state">
      <${heading}>${e(title)}</${heading}>
      <p>${e(body)}</p>
      ${action ? `<a class="text-link" href="${href}">${e(action)}</a>` : ""}
    </div>`;
}

function searchBox(value = "") {
  return `
    <div class="search-box">
      <label class="visually-hidden" for="query">搜尋文章</label>
      <div class="search-field">
        <span class="search-icon" aria-hidden="true"></span>
        <input id="query" type="search" name="q" maxlength="120" value="${e(value)}" placeholder="搜尋標題、摘要或內文">
      </div>
      <button type="submit" class="button primary">搜尋</button>
    </div>`;
}

function pageNumberLinks(page, total) {
  const nearby = new Set([1, page - 1, page, page + 1, total]);
  return [...nearby].filter((number) => number >= 1 && number <= total).sort((left, right) => left - right);
}

function pagination(page, total, options) {
  if (total <= 1) return "";
  const pageLink = (number) => link({ ...options, page: number === 1 ? "" : number });
  let last = 0;
  const pages = pageNumberLinks(page, total).map((number) => {
    const gap = number - last > 1 ? '<span class="page-gap" aria-hidden="true">…</span>' : "";
    last = number;
    return gap + (number === page
      ? `<span class="page-link is-current" aria-current="page">${number}</span>`
      : `<a class="page-link" href="${pageLink(number)}" aria-label="第 ${number} 頁">${number}</a>`);
  }).join("");
  return `<nav class="pagination" aria-label="文章分頁">
    ${page > 1 ? `<a class="page-link page-word" href="${pageLink(page - 1)}">上一頁</a>` : ""}
    ${pages}
    ${page < total ? `<a class="page-link page-word" href="${pageLink(page + 1)}">下一頁</a>` : ""}
  </nav>`;
}

function sectionHeading(title, target, action, className = "") {
  return `<div class="section-heading ${className}">
    <h2>${e(title)}</h2>
    ${action ? `<a class="text-link" href="${target}">${e(action)}</a>` : ""}
  </div>`;
}

function browseLinks(items, counts, routeFor, selectedId) {
  return `<ul class="browse-links" role="list">${items.map(({ id, name }) => `
    <li><a href="${routeFor(id)}"${id === selectedId ? ' aria-current="page"' : ""}>
      <span>${e(name)}</span><span class="number">${counts.get(id) ?? 0}<span class="visually-hidden"> 篇</span></span>
    </a></li>`).join("")}</ul>`;
}

function home(catalog) {
  const articles = searchArticles(catalog, { q: "", sort: "newest" });
  const counts = countBy(articles, (article) => article.topicIds);
  const activeTopics = catalog.topics.filter(({ id }) => counts.has(id));
  return {
    title: "探索文章",
    html: `
      <section class="home-lead" aria-labelledby="page-title">
        <div class="lead-title">
          <h1 id="page-title">探索文章</h1>
        </div>
        <div class="data-update"><span>資料更新</span>${timeTag(catalog.updatedAt)}</div>
        <form class="home-search" action="" method="get" role="search">
          <input type="hidden" name="view" value="search">
          ${searchBox()}
        </form>
        <nav class="quick-nav" aria-label="快速瀏覽分類">
          <a class="quick-link browse-all" href="?view=search">全部文章</a>
          ${catalog.categories.map(({ id, name }) => `<a class="quick-link" href="${link({ view: "search", category: id })}">${e(name)}</a>`).join("")}
        </nav>
      </section>
      <div class="editorial-grid">
        <section aria-label="最新文章">
          ${sectionHeading("最新文章", "?view=search&amp;sort=newest", "查看全部")}
          ${articles.length ? resultList(articles.slice(0, 6), catalog) : emptyState("目前沒有文章", "最新文章會在這裡顯示。")}
        </section>
        <aside class="home-rail" aria-label="瀏覽入口">
          ${activeTopics.length ? `<section>
            ${sectionHeading("依主題瀏覽")}
            ${browseLinks(activeTopics, counts, (topic) => link({ view: "search", topic }))}
          </section>` : ""}
          <section class="data-note">
            <h2>關於試閱資料</h2>
            <p>文章由本專案編寫。來源欄對應各試閱文本系列，分類為介面示範。</p>
          </section>
        </aside>
      </div>`,
  };
}

function searchPage(catalog, params) {
  const filters = readFilters(params);
  const results = searchArticles(catalog, filters);
  const totalPages = Math.ceil(results.length / pageSize);
  const page = Math.min(filters.page, totalPages || 1);
  const activeCount = [filters.category, filters.source, filters.topic, filters.from, filters.to].filter(Boolean).length;
  const invalidRange = filters.from && filters.to && filters.from > filters.to;
  const clear = link({ view: "search", q: filters.q, sort: filters.sort });
  const start = (page - 1) * pageSize;
  const { page: _page, ...paginationFilters } = filters;
  return {
    title: "搜尋結果",
    html: `
      <h1 id="page-title" class="page-title">搜尋結果</h1>
      <form action="" method="get" id="results-form">
        <input type="hidden" name="view" value="search">
        <div role="search" aria-label="搜尋文章">${searchBox(filters.q)}</div>
        <div class="editorial-grid search-layout">
          <aside class="filter-rail" aria-label="篩選結果">
            <div class="filter-heading">
              <h2>篩選條件</h2>
              <button type="button" class="filter-toggle text-button" aria-expanded="false" aria-controls="filter-fields">
                篩選條件${activeCount ? `（${activeCount}）` : ""}
              </button>
              ${activeCount ? `<a class="text-link" href="${clear}">清除篩選</a>` : ""}
            </div>
            <div id="filter-fields" class="filter-fields">
              <label for="filter-category">分類</label>
              <select id="filter-category" name="category">${selectOptions(catalog.categories, filters.category, "所有分類")}</select>
              <label for="filter-source">文章來源</label>
              <select id="filter-source" name="source">${selectOptions(catalog.sources, filters.source, "所有來源")}</select>
              <label for="filter-topic">主題</label>
              <select id="filter-topic" name="topic">${selectOptions(catalog.topics, filters.topic, "所有主題")}</select>
              <fieldset class="dates">
                <legend>發布日期區間</legend>
                <label for="filter-from">起始日期</label>
                <input id="filter-from" type="date" name="from" value="${e(filters.from)}">
                <label for="filter-to">結束日期</label>
                <input id="filter-to" type="date" name="to" value="${e(filters.to)}">
              </fieldset>
              <button class="button neutral" type="submit">套用篩選</button>
            </div>
          </aside>
          <section aria-label="文章結果">
            <div class="results-toolbar">
              <div>
                ${filters.q ? `<h2>「${e(filters.q)}」</h2>` : '<h2 class="visually-hidden">文章結果</h2>'}
                <p class="result-count">共 ${results.length} 篇${totalPages > 1 ? ` · 顯示 ${start + 1}–${Math.min(start + pageSize, results.length)} 篇` : ""} · 試閱資料</p>
              </div>
              <div class="sort-control">
                <label for="sort">排序</label>
                <select id="sort" name="sort" data-submit-on-change>
                  ${selectOptions([
                    { id: "relevance", name: "相關程度" },
                    { id: "newest", name: "發布時間（最新）" },
                    { id: "oldest", name: "發布時間（最早）" },
                  ], filters.sort)}
                </select>
              </div>
            </div>
            ${invalidRange
              ? '<p class="form-error" role="alert">起始日期須早於或等於結束日期。</p>'
              : results.length
                ? resultList(results.slice(start, start + pageSize), catalog)
                  + pagination(page, totalPages, { view: "search", ...paginationFilters })
                : emptyState("找不到符合條件的文章", "試著調整關鍵字、篩選條件或日期範圍。", "查看全部文章", "?view=search")}
          </section>
        </div>
      </form>`,
  };
}

function categoriesPage(catalog, params) {
  const articles = publicArticles(catalog);
  const counts = countBy(articles, (article) => [article.categoryId]);
  const selectedId = params.get("category") || catalog.categories[0]?.id;
  const category = catalog.categories.find(({ id }) => id === selectedId);
  const peers = category ? relatedCategories(articles, category.id) : [];
  const filtered = category ? searchArticles(catalog, { q: "", sort: "newest", category: category.id }) : [];
  const totalPages = Math.ceil(filtered.length / pageSize);
  const page = Math.min(readFilters(params).page, totalPages || 1);
  const start = (page - 1) * pageSize;
  const categoryLink = (id) => link({ view: "categories", category: id });
  return {
    title: "分類瀏覽",
    html: `
      <h1 id="page-title" class="page-title">分類瀏覽</h1>
      <p class="page-subtitle">依文章的示範分類瀏覽。</p>
      <div class="editorial-grid search-layout">
        <aside class="filter-rail" aria-label="分類導覽">
          ${sectionHeading("文章分類")}
          ${browseLinks(catalog.categories, counts, categoryLink, selectedId)}
          ${peers.length ? `<section class="related-categories">
            ${sectionHeading("相關分類")}
            ${browseLinks(peers.map((id) => catalog.categories.find((item) => item.id === id)).filter(Boolean), counts, categoryLink)}
          </section>` : ""}
        </aside>
        <section aria-label="分類文章">
          ${category ? `
            <div class="category-heading">
              <h2>${e(category.name)}</h2>
              ${category.description ? `<p>${e(category.description)}</p>` : ""}
              <p class="result-count">共 ${filtered.length} 篇</p>
            </div>
            ${filtered.length
              ? resultList(filtered.slice(start, start + pageSize), catalog)
                + pagination(page, totalPages, { view: "categories", category: category.id })
              : emptyState("此分類目前沒有文章", "有文章歸入這個分類時，就會出現在這裡。")}
          ` : emptyState("找不到這個分類", "請從分類導覽選擇現有分類。", "查看全部文章", "?view=search")}
        </section>
      </div>`,
  };
}

function articlePage(catalog, params, showOriginal) {
  const article = publicArticles(catalog).find(({ id }) => id === params.get("id"));
  if (!article || (showOriginal && article.original?.kind !== "sample")) {
    return { title: "找不到文章", html: emptyState("找不到文章", "這篇文章目前無法瀏覽。", "返回探索", "?", "h1") };
  }

  const source = catalog.sources.find(({ id }) => id === article.sourceId);
  const category = catalog.categories.find(({ id }) => id === article.categoryId);
  const topics = catalog.topics.filter(({ id }) => article.topicIds.includes(id));
  const related = relatedArticles(catalog, article);
  const browsingUrl = returnUrl(params.get("back"));
  const original = originalHref(article, browsingUrl);
  const back = showOriginal
    ? link({ view: "article", id: article.id, back: browsingUrl })
    : e(browsingUrl);
  return {
    title: article.title,
    html: `
      <div class="reading-layout">
        <a class="back-link text-link" href="${back}">${showOriginal ? "返回文章詳情" : "返回文章瀏覽"}</a>
        <article class="reading-article">
          <header>
            <div class="result-meta">
              ${source ? `<a href="${link({ view: "search", source: source.id })}">${e(source.name)}</a>` : ""}
              ${timeTag(article.publishedAt, "time")}
            </div>
            <h1 id="page-title">${e(article.title)}</h1>
          </header>
          ${showOriginal
            ? `<section class="reading-section"><h2>原始試閱文本</h2>${article.original.paragraphs.map((paragraph) => `<p>${e(paragraph)}</p>`).join("")}</section>`
            : `
              <section class="reading-section">
                <h2>文章摘要</h2>
                <p>${e(article.summary)}</p>
              </section>
              <section class="reading-section classification-detail">
                <h2>文章分類</h2>
                ${category ? `<div class="reading-labels"><a class="classification" href="${link({ view: "categories", category: category.id })}">${e(category.name)}</a><span>示範分類</span></div>` : "<p>分類尚未提供。</p>"}
                ${topics.length ? `<p class="reading-topics">主題 ${topics.map(({ id, name }) => `<a class="text-link" href="${link({ view: "search", topic: id })}">${e(name)}</a>`).join("、")}</p>` : ""}
              </section>
              ${original ? `<a class="button neutral read-original" href="${original}">閱讀原文</a>` : ""}
            `}
        </article>
        ${!showOriginal && related.length ? `<section class="related-articles" aria-label="相關文章">
          ${sectionHeading("相關文章")}
          ${resultList(related, catalog)}
        </section>` : ""}
      </div>`,
  };
}

export function renderPublic(view, catalog, params) {
  const renderers = {
    home,
    search: searchPage,
    categories: categoriesPage,
    article: articlePage,
    original: () => articlePage(catalog, params, true),
  };
  return renderers[view](catalog, params);
}
