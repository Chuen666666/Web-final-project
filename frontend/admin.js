import { countBy, saveWorkspace } from "./catalog.js";
import { getArticleEmotion, unmarkedEmotion } from "./emotions.js";
import { escapeHtml as e, link, selectOptions, timeTag, webUrl } from "./view-utils.js";

const tabs = [
  { id: "sources", name: "文章來源" },
  { id: "schedules", name: "擷取排程" },
  { id: "articles", name: "文章資料" },
  { id: "models", name: "模型與分類" },
  { id: "logs", name: "擷取紀錄" },
  { id: "evaluation", name: "模型評估" },
];

const collections = {
  source: { key: "sources", tab: "sources", name: "來源" },
  schedule: { key: "schedules", tab: "schedules", name: "排程" },
  model: { key: "models", tab: "models", name: "模型" },
  category: { key: "categories", tab: "models", name: "分類" },
};

const intervals = [
  { id: "daily", name: "每日" },
  { id: "weekly", name: "每週一" },
];

export function adminTab(params) {
  const requested = params.get("tab");
  return tabs.some(({ id }) => id === requested) ? requested : "sources";
}

function adminLink(tab, extra = {}) {
  return link({ view: "admin", tab, ...extra });
}

function table(title, headings, rows) {
  return `<div class="table-scroll" tabindex="0" role="region" aria-label="${e(title)}">
    <table><caption class="visually-hidden">${e(title)}</caption>
      <thead><tr>${headings.map((heading) => `<th scope="col">${heading}</th>`).join("")}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

function message(title, detail) {
  return `<div class="empty-state admin-empty"><h2>${e(title)}</h2><p>${e(detail)}</p></div>`;
}

function toolSearch(tab, query, placeholder) {
  return `<form class="admin-search" method="get" action="" role="search">
    <input type="hidden" name="view" value="admin"><input type="hidden" name="tab" value="${tab}">
    <label class="visually-hidden" for="admin-query">${e(placeholder)}</label>
    <input type="search" id="admin-query" name="q" maxlength="120" value="${e(query)}" placeholder="${e(placeholder)}">
    <button class="button neutral" type="submit">搜尋</button>
    ${query ? `<a class="text-link" href="${adminLink(tab)}">清除</a>` : ""}
  </form>`;
}

function editorControls(kind, id, allowedToDelete = true) {
  const { tab, name } = collections[kind];
  return `<div class="row-controls">
    <a class="text-link" href="${adminLink(tab, { kind, edit: id })}" aria-label="編輯${name}">編輯</a>
    ${allowedToDelete ? `<form data-admin-action="delete">
      <input type="hidden" name="kind" value="${kind}">
      <input type="hidden" name="id" value="${e(id)}">
      <button class="text-link text-button" type="submit" aria-label="刪除${name}">刪除</button>
    </form>` : ""}
  </div>`;
}

function field(name, label, value, extras = "") {
  return `<label for="edit-${name}">${label}</label>
    <input id="edit-${name}" name="${name}" value="${e(value)}" ${extras}>`;
}

function editor(catalog, params, tab) {
  const kind = params.get("kind");
  const edit = params.get("edit");
  if (!edit || !Object.hasOwn(collections, kind) || collections[kind].tab !== tab) return "";

  const { key, name } = collections[kind];
  const row = edit === "new" ? {} : catalog[key].find(({ id }) => id === edit);
  if (!row) return message("找不到這筆設定", "請回到表格選擇要編輯的項目。");
  const editorFields = {
    source: () => field("name", "來源名稱", row.name, 'required maxlength="70"')
      + field("url", "來源網址", row.url, 'required maxlength="400" inputmode="url"')
      + field("description", "備註", row.description, 'maxlength="160"'),
    schedule: () => `<label for="edit-source">來源</label>
      <select id="edit-source" name="sourceId" required>${selectOptions(catalog.sources, row.sourceId, "選擇來源")}</select>
      <label for="edit-interval">頻率</label>
      <select id="edit-interval" name="interval">${selectOptions(intervals, row.interval || "daily")}</select>`
      + field("time", "時間（臺灣時間）", row.time ?? "09:00", 'type="time" required'),
    model: () => field("name", "模型名稱", row.name, 'required maxlength="70"')
      + field("version", "版本", row.version, 'required maxlength="50"')
      + field("description", "備註", row.description, 'maxlength="160"'),
    category: () => field("name", "分類名稱", row.name, 'required maxlength="40"')
      + field("description", "分類說明", row.description, 'maxlength="160"'),
  };
  return `<section class="admin-editor" id="admin-editor" aria-labelledby="editor-title">
    <h2 id="editor-title">${edit === "new" ? "新增" : "編輯"}${name}</h2>
    <form data-admin-action="save">
      <input type="hidden" name="kind" value="${kind}">
      <input type="hidden" name="id" value="${e(row.id ?? "")}">
      <div class="form-fields">${editorFields[kind]()}</div>
      <div class="form-actions">
        <button class="button primary" type="submit">儲存</button>
        <a class="text-link" href="${adminLink(tab)}">取消</a>
      </div>
    </form>
  </section>`;
}

function matches(text, query) {
  return !query || text.toLocaleLowerCase("zh-Hant").includes(query.toLocaleLowerCase("zh-Hant"));
}

function sourcesPanel(catalog, params) {
  const query = (params.get("q") ?? "").slice(0, 120).trim();
  const counts = countBy(catalog.articles, (article) => [article.sourceId]);
  const scheduled = new Set(catalog.schedules.map(({ sourceId }) => sourceId));
  const rows = catalog.sources.filter(({ name, description }) => matches(`${name} ${description ?? ""}`, query));
  return `
    <div class="admin-toolbar">
      ${toolSearch("sources", query, "搜尋來源名稱或備註")}
      <a class="button neutral" href="${adminLink("sources", { kind: "source", edit: "new" })}">新增來源</a>
    </div>
    ${editor(catalog, params, "sources")}
    ${rows.length ? table("文章來源", ["來源", "來源網址", "文章數", "操作"], rows.map((source) => {
      const target = source.url.startsWith("?view=search&source=")
        ? link({ view: "search", source: source.id })
        : e(webUrl(source.url));
      return `<tr>
        <th scope="row">${e(source.name)}${source.description ? `<small>${e(source.description)}</small>` : ""}</th>
        <td>${target ? `<a class="text-link" href="${target}">${source.url.startsWith("?") ? "試閱文本系列" : e(source.url)}</a>` : "—"}</td>
        <td class="number">${counts.get(source.id) ?? 0}</td>
        <td>${editorControls("source", source.id, !counts.has(source.id) && !scheduled.has(source.id))}</td>
      </tr>`;
    }).join("")) : message("沒有符合條件的來源", "請調整搜尋條件，或新增一個來源。")}`;
}

function schedulesPanel(catalog, params) {
  return `
    <div class="admin-toolbar">
      <p>排程保存在這個瀏覽器，待擷取服務接上後才會執行。</p>
      ${catalog.sources.length ? `<a class="button neutral" href="${adminLink("schedules", { kind: "schedule", edit: "new" })}">新增排程</a>` : ""}
    </div>
    ${editor(catalog, params, "schedules")}
    ${catalog.schedules.length ? table("擷取排程", ["來源", "頻率", "臺灣時間", "操作"],
      catalog.schedules.map((schedule) => `<tr>
        <th scope="row">${e(catalog.sources.find(({ id }) => id === schedule.sourceId)?.name)}</th>
        <td>${e(intervals.find(({ id }) => id === schedule.interval)?.name)}</td>
        <td class="number">${e(schedule.time)}</td>
        <td>${editorControls("schedule", schedule.id)}</td>
      </tr>`).join("")
    ) : message("尚未設定排程", "新增一筆設定後，可在此檢查來源、頻率與時間。")}`;
}

function articlesPanel(catalog, params) {
  const query = (params.get("q") ?? "").slice(0, 120).trim();
  const categoryId = params.get("category") ?? "";
  const emotionId = params.get("emotion") ?? "";
  const visibility = params.get("visibility") ?? "";
  const filtered = catalog.articles.filter((article) => (
    matches(`${article.title} ${article.summary}`, query)
    && (!categoryId || article.categoryId === categoryId)
    && (!emotionId || getArticleEmotion(article, catalog.emotions).id === emotionId)
    && (!visibility || article.hidden === (visibility === "hidden")
      || (visibility === "public" && !article.hidden))
  ));
  const options = catalog.categories.map(({ id, name }) => ({ id: "category:" + id, name: "分類為「" + name + "」" }));
  const emotionOptions = catalog.emotions.map(({ id, name }) => ({ id: "emotion:" + id, name: "標記情緒為「" + name + "」" }));
  return `
    <div class="admin-toolbar">
      <form class="admin-search" method="get" action="" role="search" aria-label="搜尋及篩選文章">
        <input type="hidden" name="view" value="admin"><input type="hidden" name="tab" value="articles">
        <label class="visually-hidden" for="admin-query">搜尋文章標題或摘要</label>
        <input id="admin-query" name="q" type="search" maxlength="120" value="${e(query)}" placeholder="搜尋文章標題或摘要">
        <label class="visually-hidden" for="admin-category">依分類篩選</label>
        <select id="admin-category" name="category">${selectOptions(catalog.categories, categoryId, "所有分類")}</select>
        <label class="visually-hidden" for="admin-emotion">依情緒篩選</label>
        <select id="admin-emotion" name="emotion">${selectOptions([...catalog.emotions, unmarkedEmotion], emotionId, "所有情緒")}</select>
        <label class="visually-hidden" for="admin-visibility">依顯示狀態篩選</label>
        <select id="admin-visibility" name="visibility">${selectOptions([
          { id: "public", name: "顯示中" },
          { id: "hidden", name: "已隱藏" },
        ], visibility, "所有狀態")}</select>
        <button class="button neutral" type="submit">套用</button>
      </form>
      <p>共 ${filtered.length} 篇</p>
    </div>
    ${filtered.length ? `
      <form data-admin-action="articles" id="admin-articles">
        <div class="batch-tools">
          <label for="batch-action">批次操作</label>
          <select id="batch-action" name="operation" required>
            ${selectOptions([
              ...options,
              ...emotionOptions,
              { id: "uncategorize", name: "清除分類" },
              { id: "clear-emotion", name: "清除情緒標籤" },
              { id: "hide", name: "隱藏文章" },
              { id: "show", name: "顯示文章" },
            ], "", "選擇操作")}
          </select>
          <button class="button neutral">套用到所選文章</button>
        </div>
        ${table("文章資料", [
          '<input type="checkbox" id="select-all-articles" aria-label="選取所有顯示的文章">',
          "文章", "發布日期", "分類", "情緒", "狀態",
        ], filtered.map((article) => `<tr>
          <td><input type="checkbox" name="articleId" value="${e(article.id)}" aria-label="選取 ${e(article.title)}"></td>
          <th scope="row">${article.hidden ? e(article.title) : `<a class="text-link" href="${link({ view: "article", id: article.id })}">${e(article.title)}</a>`}</th>
          <td>${timeTag(article.publishedAt) || "—"}</td>
          <td>${e(catalog.categories.find(({ id }) => id === article.categoryId)?.name ?? "未分類")}</td>
          <td>${e(getArticleEmotion(article, catalog.emotions).name)}</td>
          <td>${article.hidden ? "已隱藏" : "顯示中"}</td>
        </tr>`).join(""))}
      </form>` : message("沒有符合條件的文章", "請調整關鍵字、分類或狀態。")}`;
}

function modelsPanel(catalog, params) {
  const used = countBy(catalog.articles, (article) => [article.categoryId]);
  return `
    ${editor(catalog, params, "models")}
    <section class="admin-section">
      <div class="admin-toolbar">
        <h2>模型設定</h2>
        <a class="button neutral" href="${adminLink("models", { kind: "model", edit: "new" })}">新增模型</a>
      </div>
      ${catalog.models.length ? table("模型設定", ["模型", "版本", "備註", "操作"], catalog.models.map((model) => `<tr>
        <th scope="row">${e(model.name)}</th><td>${e(model.version)}</td><td>${e(model.description)}</td>
        <td>${editorControls("model", model.id)}</td>
      </tr>`).join("")) : message("尚未設定模型", "可先記錄待評估的模型名稱與版本。")}
    </section>
    <section class="admin-section">
      <div class="admin-toolbar">
        <h2>文章分類</h2>
        <a class="button neutral" href="${adminLink("models", { kind: "category", edit: "new" })}">新增分類</a>
      </div>
      ${catalog.categories.length ? table("文章分類", ["分類", "說明", "文章數", "操作"], catalog.categories.map((category) => `<tr>
        <th scope="row">${e(category.name)}</th><td>${e(category.description)}</td>
        <td class="number">${used.get(category.id) ?? 0}</td>
        <td>${editorControls("category", category.id, !used.has(category.id))}</td>
      </tr>`).join("")) : message("尚未設定分類", "新增分類後，可在文章資料頁套用。")}
    </section>`;
}

export function renderAdmin(catalog, params, feedback) {
  const tab = adminTab(params);
  const panels = {
    sources: sourcesPanel,
    schedules: schedulesPanel,
    articles: articlesPanel,
    models: modelsPanel,
    logs: () => message("目前沒有擷取紀錄", "擷取服務執行後，這裡會顯示各次執行結果與錯誤紀錄。"),
    evaluation: () => message("目前沒有模型評估", "模型完成評估後，這裡會顯示版本、資料集與實際評估指標。"),
  };
  return {
    title: "管理後台",
    html: `
      <h1 id="page-title" class="page-title">管理後台</h1>
      <p class="page-subtitle">前端試閱。管理變更只保存在這個瀏覽器。</p>
      <nav class="admin-tabs" aria-label="管理功能">
        ${tabs.map(({ id, name }) => `<a href="${adminLink(id)}"${id === tab ? ' aria-current="page"' : ""}>${name}</a>`).join("")}
      </nav>
      <div id="admin-feedback" class="admin-feedback${feedback?.error ? " has-error" : ""}"
           role="${feedback?.error ? "alert" : "status"}" tabindex="-1">${e(feedback?.message ?? "")}</div>
      ${panels[tab](catalog, params)}`,
  };
}

function removeRecord(catalog, kind, id) {
  const { key, name } = collections[kind];
  const rows = catalog[key];
  if (!rows.some((row) => row.id === id)) throw new Error("這筆資料已不存在。");
  const categoryUsed = kind === "category" && catalog.articles.some((article) => article.categoryId === id);
  const sourceUsed = kind === "source" && (
    catalog.articles.some((article) => article.sourceId === id)
    || catalog.schedules.some((schedule) => schedule.sourceId === id)
  );
  if (categoryUsed || sourceUsed) throw new Error(`這個${name}仍在使用中。`);
  saveWorkspace(catalog, { [key]: rows.filter((row) => row.id !== id) });
  return `已刪除${name}。`;
}

function saveRecord(catalog, kind, id, read) {
  const { key, name } = collections[kind];
  const rows = catalog[key];
  const current = rows.find((row) => row.id === id);
  if (id && !current) throw new Error("這筆資料已不存在。");

  const item = { id: id || crypto.randomUUID() };
  if (kind === "schedule") {
    item.sourceId = read("sourceId");
    item.interval = read("interval");
    item.time = read("time");
    if (!catalog.sources.some((source) => source.id === item.sourceId)
        || !intervals.some((interval) => interval.id === item.interval)
        || !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time)) {
      throw new Error("請確認來源、頻率與時間均已設定。");
    }
  } else {
    item.name = read("name");
    item.description = read("description").slice(0, 160);
    if (!item.name || item.name.length > (kind === "category" ? 40 : 70)) {
      throw new Error(`請輸入有效的${name}名稱。`);
    }
    if (kind === "source") {
      const inputUrl = read("url");
      item.url = current?.url === inputUrl && inputUrl.startsWith("?view=search&source=")
        ? inputUrl : webUrl(inputUrl);
      if (!item.url) throw new Error("請輸入有效的 HTTP 或 HTTPS 來源網址。");
    }
    if (kind === "model") {
      item.version = read("version");
      if (!item.version || item.version.length > 50) throw new Error("請輸入有效的模型版本。");
    }
    const duplicate = rows.some((row) => row.id !== id
      && row.name === item.name && (kind !== "model" || row.version === item.version));
    if (duplicate) throw new Error(`已存在相同的${name}。`);
  }

  const next = current ? rows.map((row) => row.id === id ? item : row) : [...rows, item];
  saveWorkspace(catalog, { [key]: next });
  return `已儲存${name}。`;
}

function batchArticles(catalog, data, operation) {
  const selected = new Set(data.getAll("articleId"));
  const articles = catalog.articles.filter(({ id }) => selected.has(id));
  if (!articles.length) throw new Error("請先選取一篇以上的文章。");

  let changes;
  if (operation === "show" || operation === "hide") {
    changes = { hidden: operation === "hide" };
  } else if (operation === "uncategorize") {
    changes = { categoryId: "" };
  } else if (operation === "clear-emotion") {
    changes = { emotionId: "" };
  } else if (operation.startsWith("emotion:")) {
    const emotion = catalog.emotions.find(({ id }) => operation === "emotion:" + id);
    if (!emotion) throw new Error("請選擇有效的情緒。");
    changes = { emotionId: emotion.id };
  } else {
    const category = catalog.categories.find(({ id }) => operation === "category:" + id);
    if (!category) throw new Error("請選擇有效的分類。");
    changes = { categoryId: category.id };
  }

  const articleEdits = { ...catalog.articleEdits };
  for (const { id } of articles) {
    articleEdits[id] = { ...articleEdits[id], ...changes };
  }
  saveWorkspace(catalog, { articleEdits });
  return `已更新 ${articles.length} 篇文章。`;
}

export function changeWorkspace(catalog, action, data) {
  const read = (name) => String(data.get(name) ?? "").trim();
  if (action === "articles") return batchArticles(catalog, data, read("operation"));
  const kind = read("kind");
  if (!Object.hasOwn(collections, kind)) throw new Error("找不到這項管理功能。");
  if (action === "delete") return removeRecord(catalog, kind, read("id"));
  return saveRecord(catalog, kind, read("id"), read);
}
