import { emotionLabel, groupOf, statuses, today, trendMonthLimit } from "./diary.js";
import { emotionIds, modelGeneration, modelResult, olderAnalysis, scoreWinner } from "./model-metadata.js";
import { escapeHtml as e, historyFragment, selectOptions, timeTag } from "./view-utils.js";

const percent = new Intl.NumberFormat("zh-TW", {
  style: "percent",
  maximumFractionDigits: 1,
});

function badge(entry) {
  const id = groupOf(entry);
  return `<span class="tag" data-emotion="${e(id)}">${e(emotionLabel(entry))}</span>`;
}

function heading(title, subtitle) {
  return `<header class="page-heading"><h1>${title}</h1><p>${subtitle}</p></header>`;
}

function backToHistory(link) {
  return `<a class="back" data-nav href="${link()}${historyFragment}">返回日記列表</a>`;
}

function journalForm(entry, link, drafts) {
  const key = entry?.id ?? "new";
  const draft = drafts.get(key);
  const version = entry ? String(entry.version) : undefined;
  const fields = draft && draft.version === version ? draft.values : entry;
  return `<form class="panel editor" aria-label="${entry ? "編輯日記" : "撰寫新日記"}" data-submit="save" data-draft="${e(key)}" ${entry ? `data-version="${version}"` : ""}>
    <fieldset class="journal-fields">
      <div class="editor-fields">
        <label>日記日期<input type="date" name="entry_date" required value="${e(fields?.entry_date ?? today())}"></label>
        <label>標題 <span class="muted">選填</span><input name="title" maxlength="80" placeholder="替這一天留個標題" value="${e(fields?.title)}"></label>
      </div>
      <label class="body-label">日記內容<textarea name="body" required maxlength="5000" rows="7" placeholder="今天發生了什麼？當時有什麼感受？">\n${e(fields?.body)}</textarea></label>
    </fieldset>
    <p class="form-error" role="alert" hidden></p>
    <div class="form-actions"><button class="primary">儲存日記</button>${entry ? `<a data-nav data-discard-draft href="${link({ view: "entry", id: entry.id })}">取消</a>` : ""}</div>
  </form>`;
}

function bars(summary, limit = summary.distribution.length) {
  if (!summary.analyzed_count) return '<p class="empty">這段期間還沒有可統計的情緒結果。</p>';
  return `<ul class="bars" role="list">${summary.distribution
    .slice(0, limit)
    .map(
      ({ id, name, count, ratio }) => `
    <li data-emotion="${e(id)}"><span>${e(name)}</span><div class="track" aria-hidden="true"><span style="width:${ratio * 100}%"></span></div>
      <span class="bar-number">${count} 篇 · ${percent.format(ratio)}</span></li>`,
    )
    .join("")}</ul>`;
}

function modelScores(analysis) {
  const scores = analysis.emotion_scores;
  if (analysis.status !== "succeeded" || !scoreWinner(scores)) return "";
  const ranked = emotionIds.map((id, index) => ({ id, score: scores[index] })).sort((a, b) => b.score - a.score);
  return `<details class="model-scores"><summary>各情緒的模型分數</summary>
    <p class="caption">分數反映模型對文字的相對判斷，合計 100%。</p>
    <ul class="bars" role="list">${ranked
      .map(
        ({ id, score }) => `
      <li data-emotion="${id}"><span>${modelResult(id).emotion_name}</span>
        <div class="track" aria-hidden="true"><span style="width:${score * 100}%"></span></div>
        <span class="bar-number">${percent.format(score)}</span></li>`,
      )
      .join("")}</ul></details>`;
}

function moodTrend(trend = []) {
  if (!trend.length) return "";
  return `<section class="trend" aria-labelledby="trend-title"><h3 id="trend-title">每月情緒趨勢</h3>
    <p class="caption">先顯示每月篇數最多的情緒。展開月份可查看完整分布。${trend.length === trendMonthLimit ? "顯示期間內最近 24 個有結果的月份。" : ""}</p>
    ${trend
      .map((period) => {
        const first = period.distribution[0];
        const leading = period.distribution.filter(({ count }) => count === first.count);
        return `<details class="trend-month"><summary><span class="trend-label">
        <time datetime="${e(period.month)}">${e(period.month)}</time>
        <span>${leading.length > 1 ? `${leading.length} 類並列` : e(first.name)} · ${percent.format(first.ratio)}</span>
        <span class="bar-number">${period.analyzed_count} 篇</span></span></summary>
        ${bars(period)}</details>`;
      })
      .join("")}</section>`;
}

function hasFilters(values) {
  return ["from", "to", "emotion"].some((key) => values.get(key));
}

function filters(values, link, { stats = false, labels = [] } = {}) {
  const options = [...labels, ...Object.entries(statuses).map(([id, name]) => ({ id, name }))];
  return `<form class="filters" data-submit="filter" aria-label="${stats ? "統計期間" : "日記篩選"}">
    <label>起始日期<input type="date" name="from" value="${e(values.get("from"))}"></label>
    <label>結束日期<input type="date" name="to" value="${e(values.get("to"))}"></label>
    ${stats ? "" : `<div class="emotion-filter"><label for="emotion-filter">情緒</label><select id="emotion-filter" name="emotion">${selectOptions(options, values.get("emotion"), "全部情緒")}</select></div>`}
    <button class="secondary">套用${stats ? "期間" : "篩選"}</button>
    ${hasFilters(values) ? `<a data-nav href="${link(stats ? { view: "stats" } : {})}${stats ? "" : historyFragment}">清除</a>` : ""}
    <p class="form-error" role="alert" hidden></p>
  </form>`;
}

function generationText(analysis) {
  return `第 ${analysis.model_generation ?? 1} 代`;
}

export function renderHome({ entries, summary, after }, values, error, link, conditions, useModel) {
  const previewLimit = 3;
  const historyContext = { ...conditions, after: values.get("after") ?? "" };
  return `<header class="page-heading dashboard-heading">
      <h1>我的日記</h1>
      <a class="primary action-link" data-nav href="${link({ view: "new", ...historyContext })}">撰寫新日記</a>
    </header>
    <div class="dashboard-grid">
      <section class="panel snapshot" aria-labelledby="snapshot-title">
        <div class="panel-heading"><h2 id="snapshot-title">情緒概覽</h2><a data-nav href="${link({ view: "stats" })}">查看統計</a></div>
        <p class="coverage"><strong>${summary.analyzed_count}</strong><span> / ${summary.total_diaries} 篇有情緒結果</span></p>
        ${bars(summary, previewLimit)}
        ${summary.distribution.length > previewLimit ? `<p class="caption">顯示篇數最多的 ${previewLimit} 種情緒。</p>` : ""}
        ${useModel ? `<p class="caption">目前模型為第 ${modelGeneration} 代。</p>` : ""}
      </section>
    <section class="panel history" id="diary-history" tabindex="-1" aria-labelledby="history-title">
      <div class="panel-heading"><h2 id="history-title">日記列表</h2><span class="caption">本頁 ${entries.length} 篇</span></div>
      ${filters(values, link, { labels: summary.distribution })}
      ${
        useModel && summary.total_diaries
          ? `<div class="analysis-tools" role="group" aria-label="批次重新分析">
        <button type="button" class="secondary" data-action="select-older">全選舊模型結果</button>
        <button type="button" class="secondary" data-action="reanalyze-selection" disabled>重新分析所選</button>
        <button type="button" class="secondary" data-action="clear-selection" disabled>清除選取</button>
        <span class="caption" id="selection-count" role="status">已選 0 篇</span>
      </div>`
          : ""
      }
      ${error ? `<p class="form-error padded" role="alert">${e(error)}</p>` : ""}
      ${
        entries.length
          ? `<ul class="entries" role="list">${entries
              .map(
                (entry) => `
        <li${useModel ? ' class="selectable-entry"' : ""}>
          ${useModel ? `<label class="diary-select"><input type="checkbox" aria-label="選取 ${e(entry.title || "未命名日記")}" data-select-diary="${e(entry.id)}" data-version="${entry.version}"></label>` : ""}
          <a data-nav class="entry-row" href="${link({ view: "entry", id: entry.id, ...historyContext })}">
          <div class="entry-copy"><h3>${e(entry.title || "未命名日記")}</h3><p>${e(entry.body.slice(0, 110))}</p></div>
          <div class="entry-meta">${badge(entry)}${entry.analysis?.status === "succeeded" ? `<span class="caption">${e(generationText(entry.analysis))}</span>` : ""}${timeTag(entry.entry_date)}</div>
        </a></li>`,
              )
              .join("")}</ul>`
          : `<p class="empty padded">${hasFilters(values) || values.get("after") ? "本頁沒有符合條件的日記。" : "還沒有日記。點「撰寫新日記」開始記錄。"}</p>`
      }
      ${
        after || values.get("after")
          ? `<nav class="history-pages" aria-label="日記分頁">
        ${values.get("after") ? `<a data-nav href="${link(conditions)}${historyFragment}">回到最新日記</a>` : ""}
        ${after ? `<a data-nav href="${link({ ...conditions, after })}${historyFragment}">較早的日記</a>` : ""}
      </nav>`
          : ""
      }
    </section>
    </div>`;
}

export function renderNewDiary(link, drafts) {
  return `${backToHistory(link)}
    <header class="page-heading"><h1>撰寫新日記</h1></header>
    ${journalForm(undefined, link, drafts)}`;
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
        ${moodTrend(summary.trend)}
      </div>
    </section>`;
}

export function renderEntry(entry, edit, link, useModel, persistent, browserModel, drafts) {
  const back = backToHistory(link);
  if (!entry)
    return (
      heading("找不到這篇日記", persistent ? "請從日記列表選擇要開啟的日記。" : "試閱日記的異動在重新整理後會清除。") +
      back
    );
  const group = groupOf(entry);
  const hasResult = entry.analysis.status === "succeeded";
  const busy = group === "pending" || entry.analysis_pending;
  const canAnalyze = useModel && !busy;
  const message = entry.analysis_pending
    ? "正在重新分析，完成前會保留上一次的結果。"
    : ({
        not_requested: "這個版本尚未分析。",
        pending: browserModel ? "正在準備模型並分析這篇日記…" : "正在分析這個版本…",
        failed: "分析暫時失敗，可以重試。",
        unclassified: "這篇日記目前沒有可採用的情緒標籤。",
      }[group] ?? (olderAnalysis(entry.analysis) ? "這是舊世代的模型結果。" : "這是目前日記版本的模型結果。"));
  const caption = !useModel
    ? "此環境尚未啟用模型分析。"
    : hasResult
      ? `本篇使用${generationText(entry.analysis)}模型，目前為第 ${modelGeneration} 代。`
      : `目前模型為第 ${modelGeneration} 代。`;
  const analyzeLabel = hasResult ? "重新分析" : group === "failed" ? "重試分析" : "開始模型分析";

  return `${back}
    ${
      edit
        ? heading("編輯日記", useModel ? "儲存新版後會自動分析。" : "") + journalForm(entry, link, drafts)
        : `
      <header class="page-heading"><h1>${e(entry.title || "未命名日記")}</h1><p>${timeTag(entry.entry_date)}</p></header>
      <div class="detail-grid">
        <section class="panel detail-analysis" aria-labelledby="analysis-title">
          <div class="panel-heading"><h2 id="analysis-title">情緒結果</h2>${badge(entry)}</div>
          <p role="status">${message}</p>
          ${caption ? `<p class="caption">${caption}</p>` : ""}
          ${canAnalyze ? `<button class="primary" data-action="analyze" data-version="${entry.version}">${analyzeLabel}</button>` : ""}
          ${modelScores(entry.analysis)}
          <p class="form-error" role="alert" hidden></p>
        </section>
        <article class="panel detail"><div class="panel-heading"><h2>日記內容</h2><a data-nav href="${link({ view: "edit", id: entry.id })}">編輯</a></div>
          <p class="entry-body">${e(entry.body)}</p>
          <details class="delete"><summary>刪除日記</summary><p>${persistent ? "這篇日記和情緒結果將從帳號移除。" : "刪除後，這篇日記和分析會從本次試閱移除。"}</p>
            <button class="secondary" data-action="delete" data-version="${entry.version}">確認刪除</button></details>
        </article>
      </div>`
    }`;
}
