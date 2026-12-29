import { emotionLabel, emotions, groupOf, statuses, today } from "./diary.js";
import { escapeHtml as e, selectOptions, timeTag } from "./view-utils.js";

const percent = new Intl.NumberFormat("zh-TW", { style: "percent", maximumFractionDigits: 1 });

function badge(entry) {
  const id = groupOf(entry);
  return `<span class="tag" data-emotion="${e(id)}">${e(emotionLabel(entry))}</span>`;
}

function heading(title, subtitle) {
  return `<header class="page-heading"><h1>${title}</h1><p>${subtitle}</p></header>`;
}

function journalForm(entry, link) {
  return `<section class="panel editor" aria-labelledby="editor-title">
    <div class="panel-heading"><h2 id="editor-title">${entry ? "編輯內容" : "寫一篇日記"}</h2></div>
    <form data-submit="save" ${entry ? `data-version="${entry.version}"` : ""}>
      <div class="editor-fields">
        <label>日記日期<input type="date" name="entry_date" required value="${e(entry?.entry_date ?? today())}"></label>
        <label>標題 <span class="muted">選填</span><input name="title" maxlength="80" placeholder="替這一天留個標題" value="${e(entry?.title)}"></label>
      </div>
      <label class="body-label">日記內容<textarea name="body" required maxlength="5000" rows="7" placeholder="今天發生了什麼？當時有什麼感受？">${e(entry?.body)}</textarea></label>
      <p class="form-error" role="alert" hidden></p>
      <div class="form-actions"><button class="primary">儲存日記</button>${entry ? `<a data-nav href="${link({ view: "entry", id: entry.id })}">取消</a>` : ""}</div>
    </form>
  </section>`;
}

function bars(summary) {
  if (!summary.analyzed_count) return '<p class="empty">這段期間還沒有可統計的情緒結果。</p>';
  return `<ul class="bars" role="list">${summary.distribution
    .map(
      ({ id, name, count, ratio }) => `
    <li data-emotion="${e(id)}"><span>${e(name)}</span><div class="track" aria-hidden="true"><span style="width:${ratio * 100}%"></span></div>
      <span class="bar-number">${count} 篇 · ${percent.format(ratio)}</span></li>`,
    )
    .join("")}</ul>`;
}

function hasFilters(values) {
  return ["from", "to", "emotion"].some((key) => values.get(key));
}

function filters(values, link, { stats = false, labels = emotions } = {}) {
  const options = [...labels, ...Object.entries(statuses).map(([id, name]) => ({ id, name }))];
  return `<form class="filters" data-submit="filter" aria-label="${stats ? "統計期間" : "日記篩選"}">
    <label>起始日期<input type="date" name="from" value="${e(values.get("from"))}"></label>
    <label>結束日期<input type="date" name="to" value="${e(values.get("to"))}"></label>
    ${stats ? "" : `<div class="emotion-filter"><label for="emotion-filter">情緒</label><select id="emotion-filter" name="emotion">${selectOptions(options, values.get("emotion"), "全部情緒")}</select></div>`}
    <button class="secondary">套用${stats ? "期間" : "篩選"}</button>
    ${hasFilters(values) ? `<a data-nav href="${link(stats ? { view: "stats" } : {})}">清除</a>` : ""}
    <p class="form-error" role="alert" hidden></p>
  </form>`;
}

export function renderHome(entries, summary, values, error, link, { demo, useModel }) {
  return `${heading(demo ? "訪客日記" : "我的日記", "寫下今天發生的事，回顧自己在文字中表達的情緒。")}
    <div class="home-grid">${journalForm(undefined, link)}
      <section class="panel snapshot" aria-labelledby="snapshot-title">
        <div class="panel-heading"><h2 id="snapshot-title">情緒概覽</h2><a data-nav href="${link({ view: "stats" })}">查看統計</a></div>
        <p class="coverage"><strong>${summary.analyzed_count}</strong><span> / ${summary.total_diaries} 篇有情緒結果</span></p>
        ${bars(summary)}
        <p class="caption">以有有效情緒結果的日記為分母。</p>
      </section>
    </div>
    <section class="panel history" aria-labelledby="history-title">
      <div class="panel-heading"><h2 id="history-title">日記歷史</h2><span class="caption">${entries.length} 篇</span></div>
      ${filters(values, link, { labels: useModel ? summary.distribution : emotions })}
      ${error ? `<p class="form-error padded" role="alert">${e(error)}</p>` : ""}
      ${
        entries.length
          ? `<ul class="entries" role="list">${entries
              .map(
                (entry) => `
        <li><a data-nav class="entry-row" href="${link({ view: "entry", id: entry.id })}">
          <div class="entry-copy"><h3>${e(entry.title || "未命名日記")}</h3><p>${e(entry.body.slice(0, 110))}</p></div>
          <div class="entry-meta">${badge(entry)}${timeTag(entry.entry_date)}</div>
        </a></li>`,
              )
              .join("")}</ul>`
          : `<p class="empty padded">${hasFilters(values) ? "沒有符合條件的日記。" : "還沒有日記。可以從上方寫下第一篇。"}</p>`
      }
    </section>`;
}

export function renderStats(summary, values, error, link) {
  return `${heading("情緒統計", "依日記日期回顧這段期間的情緒分布。")}
    <section class="panel stats" aria-labelledby="stats-title">
      <div class="panel-heading"><h2 id="stats-title">情緒分布</h2></div>
      ${filters(values, link, { stats: true })}
      ${error ? `<p class="form-error padded" role="alert">${e(error)}</p>` : ""}
      <div class="stats-body">
        <p class="coverage"><strong>${summary.analyzed_count}</strong><span> / ${summary.total_diaries} 篇有情緒結果</span></p>
        ${bars(summary)}
        <p class="caption">依日記日期計算。每篇日記只計一次，以有有效情緒結果的篇數作為分母。</p>
        <dl class="status-counts">${Object.entries(statuses)
          .map(([id, label]) => `<div><dt>${label}</dt><dd>${summary.statuses[id]} 篇</dd></div>`)
          .join("")}</dl>
      </div>
    </section>`;
}

export function renderEntry(entry, edit, link, useModel, persistent = false, browserModel = false) {
  if (!entry)
    return `${heading("找不到這篇日記", persistent ? "請從日記列表選擇要開啟的日記。" : "試閱日記的異動在重新整理後會清除。")}<a data-nav href="${link()}">返回日記列表</a>`;
  const group = groupOf(entry);
  const canAnalyze = group === "not_requested" || group === "failed";
  const message =
    {
      not_requested: "這個版本尚未分析。",
      pending: "正在分析這個版本…",
      failed: "分析暫時失敗，可以重試。",
      unclassified: "這篇日記目前沒有可採用的情緒標籤。",
    }[group] ?? (useModel ? "這是目前日記版本的模型結果。" : "此標籤為目前日記版本的示範結果。");
  const caption = browserModel
    ? "在這台裝置執行 MacBERT。首次分析需下載約 120 MB 的模型和執行檔。"
    : useModel
      ? "由 MacBERT 模型分析日記中的情緒，可供個人回顧。"
      : "試閱以簡單的情緒詞規則示範分析流程，情緒標籤可供回顧與就診討論。";
  const analyzeLabel = group === "failed" ? "重試分析" : useModel ? "開始模型分析" : "開始示範分析";

  return `<a class="back" data-nav href="${link()}">返回日記列表</a>
    ${
      edit
        ? heading("編輯日記", "儲存新版後，可重新執行情緒分析。") + journalForm(entry, link)
        : `
      <header class="page-heading"><h1>${e(entry.title || "未命名日記")}</h1><p>${timeTag(entry.entry_date)}${entry.sample ? " · 示例日記" : ""}</p></header>
      <div class="detail-grid">
        <article class="panel detail"><div class="panel-heading"><h2>日記內容</h2><a data-nav href="${link({ view: "edit", id: entry.id })}">編輯</a></div>
          <p class="entry-body">${e(entry.body)}</p>
          <details class="delete"><summary>刪除日記</summary><p>${persistent ? "這篇日記和情緒結果將從帳號移除。" : "刪除後，這篇日記和分析會從本次試閱移除。"}</p>
            <button class="secondary" data-action="delete" data-version="${entry.version}">確認刪除</button></details>
        </article>
        <section class="panel detail-analysis" aria-labelledby="analysis-title">
          <div class="panel-heading"><h2 id="analysis-title">情緒結果</h2>${badge(entry)}</div>
          <p role="status">${message}</p>
          <p class="caption">${caption}</p>
          ${canAnalyze ? `<button class="primary" data-action="analyze" data-version="${entry.version}">${analyzeLabel}</button>` : ""}
        </section>
      </div><p class="form-error" role="alert" hidden></p>`
    }`;
}
