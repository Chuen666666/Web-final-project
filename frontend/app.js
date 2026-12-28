import { createDiaryApi, isModelEmotion, readFilters, summarizeDiaries } from "./diary.js";
import { renderEntry, renderHome, renderStats } from "./diary-views.js";
import { createGoogleAuth, loginMessage } from "./google-auth.js";
import { modelAnalysisEnabled } from "./inference-config.js";
import { escapeHtml, route } from "./view-utils.js";

const main = document.querySelector("main");
const announcement = document.querySelector("#announcement");
const navigation = document.querySelector("#diary-nav");
const account = document.querySelector("#account");
const notice = document.querySelector("#diary-notice");
let accountApi;
let demoApi;
let visibleApi;
let authClient;
let currentUser;
let authState = "idle";
let authError = "";
let renderId = 0;
const currentParams = () => new URLSearchParams(location.search);
const isDemo = (params = currentParams()) => params.get("mode") === "demo";
const workspaceRoute = (params, demo = isDemo()) => route({ mode: demo ? "demo" : "", ...params });

async function analyzeWithModel(user, body) {
  const token = await user.getIdToken();
  if (user.uid !== currentUser?.uid) throw new Error("The account changed");
  const response = await fetch("/api/v1/analysis", {
    method: "POST",
    headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ body }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Model analysis failed");
  const { emotion_id, emotion_name, model_version, taxonomy_version } = await response.json();
  const validEmotion = emotion_id === null || (
    (emotion_id === "neutral" || isModelEmotion(emotion_id)) && typeof emotion_name === "string" && emotion_name.trim()
  );
  if (!validEmotion || typeof model_version !== "string" || !model_version
    || typeof taxonomy_version !== "string" || !taxonomy_version) throw new Error("Invalid model response");
  return { emotion_id, emotion_name, model_version, taxonomy_version };
}

function signInPage() {
  return `<section class="panel sign-in" aria-labelledby="sign-in-title">
    <h1 id="sign-in-title">登入日記與情緒</h1>
    <p>使用 Google 帳號開啟日記與情緒統計。</p>
    ${authState === "loading" ? '<p role="status">正在確認登入狀態…</p>' : ""}
    <div class="sign-in-actions">
      ${authState === "ready" ? '<button class="secondary" type="button" data-action="sign-in">使用 Google 帳號登入</button>' : ""}
      ${authState === "error" ? '<button class="secondary" type="button" data-action="retry-sign-in">重新載入登入服務</button>' : ""}
      <a data-nav href="?mode=demo">免登入試用示範模式</a>
    </div>
    <p class="form-error" role="alert" ${authError ? "" : "hidden"}>${escapeHtml(authError)}</p>
  </section>`;
}

async function render({ focus = false } = {}) {
  const id = ++renderId;
  const params = currentParams();
  const demo = isDemo(params);
  const useModel = modelAnalysisEnabled && !demo;
  if (!demo && authState === "idle") startAuth();
  const api = demo ? (demoApi ??= createDiaryApi({ includeSamples: true })) : accountApi;
  const link = (page) => escapeHtml(workspaceRoute(page, demo));
  if (api && api !== visibleApi) {
    main.replaceChildren();
    main.setAttribute("aria-busy", "true");
  }
  visibleApi = api;
  document.body.toggleAttribute("data-workspace", Boolean(api));
  navigation.hidden = !api;
  notice.hidden = !api;
  account.hidden = demo || !api;
  document.querySelector("#account-name").textContent = account.hidden ? "" : currentUser.displayName || "Google 帳號";
  document.querySelector("#diary-notice strong").textContent = demo ? "示範模式" : "前端試閱";
  document.querySelector(".brand").href = workspaceRoute({}, demo);

  if (!api) {
    main.innerHTML = signInPage();
    main.setAttribute("aria-busy", "false");
    document.title = "登入｜日記與情緒";
    if (focus) main.focus();
    return;
  }
  const view = params.get("view");
  navigation.querySelectorAll("[data-section]").forEach((item) => {
    const statistics = item.dataset.section === "stats";
    item.href = workspaceRoute(statistics ? { view: "stats" } : {}, demo);
    if (!statistics) item.textContent = demo ? "示範日記" : "我的日記";
    if (item.dataset.section === (view === "stats" ? "stats" : "home")) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
  const modeLink = document.querySelector("#mode-link");
  modeLink.href = workspaceRoute({}, !demo);
  modeLink.textContent = demo ? "離開示範模式" : "示範模式";

  let html;
  try {
    if (view === "entry" || view === "edit") {
      html = renderEntry(await api.get(params.get("id")), view === "edit", link, useModel);
    } else {
      let filters;
      let error;
      try { filters = readFilters(params); } catch (problem) { error = problem.message; }
      if (view === "stats") {
        const summary = error ? summarizeDiaries([]) : await api.summary({ from: filters.from, to: filters.to });
        html = renderStats(summary, params, error, link);
      } else {
        const [entries, summary] = await Promise.all([error ? [] : api.list(filters), api.summary()]);
        html = renderHome(entries, summary, params, error, link, { demo, useModel });
      }
    }
  } catch {
    html = '<h1>暫時無法開啟日記</h1><button class="secondary" data-action="retry">再試一次</button>';
  }
  if (id !== renderId) return;
  main.innerHTML = html;
  main.setAttribute("aria-busy", "false");
  document.title = (main.querySelector("h1")?.textContent ?? "日記") + "｜日記與情緒";
  if (focus) main.focus();
}

function go(url, message) {
  history.pushState(null, "", url);
  scrollTo(0, 0);
  if (message) announcement.textContent = message;
  return render({ focus: true });
}

function showError(container, error) {
  const target = container.querySelector(".form-error");
  if (target) {
    target.textContent = error.message;
    target.hidden = false;
  }
}

async function startAuth() {
  authState = "loading";
  authError = "";
  try {
    authClient = await createGoogleAuth();
    authClient.observe((user) => {
      const previousUser = currentUser;
      if (previousUser?.uid !== user?.uid) {
        const analyzeText = modelAnalysisEnabled ? (body) => analyzeWithModel(user, body) : undefined;
        accountApi = user ? createDiaryApi({ analyzeText }) : undefined;
      }
      currentUser = user;
      authState = "ready";
      authError = "";
      if (isDemo()) return;
      if (previousUser && previousUser.uid !== user?.uid) history.replaceState(null, "", "?");
      render({ focus: Boolean(previousUser) });
    });
  } catch (error) {
    authState = error.code === "auth/configuration-missing" ? "unconfigured" : "error";
    authError = loginMessage(error);
    if (!isDemo()) await render();
  }
}

document.addEventListener("click", async (event) => {
  const anchor = event.target.closest("a[data-nav]");
  if (anchor && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    await go(anchor.getAttribute("href"));
    return;
  }
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const { action, version } = button.dataset;
  if (action === "sign-in" || action === "sign-out") {
    button.disabled = true;
    const accountError = document.querySelector("#account-error");
    accountError.hidden = true;
    try {
      if (action === "sign-in") await authClient.signIn();
      else await authClient.signOut();
    } catch (error) {
      const message = loginMessage(error);
      if (action === "sign-in") {
        authError = message;
        if (!isDemo()) {
          await render();
          main.querySelector('[data-action="sign-in"]')?.focus();
        }
      } else {
        accountError.textContent = message;
        accountError.hidden = false;
      }
    } finally { button.disabled = false; }
    return;
  }
  if (action === "retry-sign-in") {
    authState = "idle";
    return render();
  }
  const api = visibleApi;
  if (!api) return;
  const entryId = currentParams().get("id");
  const startingLocation = location.search;
  button.disabled = true;
  try {
    if (action === "retry") return await render();
    if (action === "delete") {
      await api.remove(entryId, Number(version));
      if (api === visibleApi && location.search === startingLocation) await go(workspaceRoute(), "已刪除日記。");
    } else if (action === "analyze") {
      const done = api.analyze(entryId, Number(version));
      await render();
      await done;
      if (api === visibleApi && location.search === startingLocation) await render();
    }
  } catch (error) {
    if (api === visibleApi && location.search === startingLocation) showError(main, error);
  } finally { button.disabled = false; }
});

main.addEventListener("submit", async (event) => {
  const form = event.target;
  if (!form.dataset.submit) return;
  event.preventDefault();
  const api = visibleApi;
  if (!api) return;
  const startingLocation = location.search;
  const values = new FormData(form);
  const submitter = event.submitter;
  if (submitter?.disabled) return;
  if (submitter) submitter.disabled = true;
  try {
    const params = currentParams();
    if (form.dataset.submit === "filter") {
      const filters = readFilters(values);
      await go(workspaceRoute({ view: params.get("view") === "stats" ? "stats" : "", ...filters }));
      return;
    }
    const payload = Object.fromEntries(values);
    const id = params.get("id");
    const entry = form.dataset.version
      ? await api.update(id, Number(form.dataset.version), payload)
      : await api.create(payload);
    if (api === visibleApi && location.search === startingLocation) {
      await go(workspaceRoute({ view: "entry", id: entry.id }), "日記已儲存。");
    }
  } catch (error) {
    showError(form, error);
  } finally { if (submitter) submitter.disabled = false; }
});

addEventListener("popstate", () => render({ focus: true }));
render();
