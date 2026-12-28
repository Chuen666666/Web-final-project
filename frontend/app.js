import { createDiaryApi, isModelEmotion, readFilters, summarizeDiaries } from "./diary.js";
import { renderEntry, renderHome, renderStats } from "./diary-views.js";
import { createGoogleAuth, googleProfile, loginMessage } from "./google-auth.js";
import { browserAnalysisEnabled, modelAnalysisEnabled, persistentDiaryEnabled } from "./inference-config.js";
import { analyzeInBrowser } from "./browser-analysis.js";
import { createPersistentDiaryApi } from "./persistent-diary.js";
import { escapeHtml, route } from "./view-utils.js";

const main = document.querySelector("main");
const announcement = document.querySelector("#announcement");
const navigation = document.querySelector("#diary-nav");
const account = document.querySelector("#account");
const accountTrigger = document.querySelector("#account-trigger");
const accountPanel = document.querySelector("#account-panel");
const accountPhoto = document.querySelector("#account-photo");
const accountError = document.querySelector("#account-error");
let accountApi;
let demoApi;
let visibleApi;
let authClientPromise;
let currentUser;
let renderId = 0;
const currentParams = () => new URLSearchParams(location.search);
const isDemo = (params = currentParams()) => params.get("mode") === "demo";
const isGuest = (params) => !accountApi || isDemo(params);
const workspaceRoute = (params, demo = isGuest()) => route({ mode: demo ? "demo" : "", ...params });

async function accountToken(user) {
  const token = await user.getIdToken();
  if (user.uid !== currentUser?.uid) throw new Error("The account changed");
  return token;
}

async function analyzeWithModel(user, body) {
  const token = await accountToken(user);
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

function setAccountPanel(open) {
  accountPanel.hidden = !open;
  if (currentUser) accountTrigger.setAttribute("aria-expanded", String(open));
}

function renderProfile() {
  const profile = currentUser ? googleProfile(currentUser) : null;
  document.querySelector("#account-name").textContent = profile?.name ?? "";
  document.querySelector("#account-label").hidden = Boolean(profile);
  accountTrigger.setAttribute("aria-label", profile ? `帳號選單：${profile.name}` : "使用 Google 帳號登入");
  if (profile) {
    accountTrigger.setAttribute("aria-controls", "account-panel");
    accountTrigger.setAttribute("aria-expanded", String(!accountPanel.hidden));
  } else {
    accountTrigger.removeAttribute("aria-controls");
    accountTrigger.removeAttribute("aria-expanded");
  }
  const photo = profile?.photo;
  if (photo !== accountPhoto.getAttribute("src")) {
    accountPhoto.hidden = true;
    if (photo) accountPhoto.src = photo;
    else accountPhoto.removeAttribute("src");
  }
}

async function render({ focus = false } = {}) {
  const id = ++renderId;
  const params = currentParams();
  const demo = isGuest(params);
  const useModel = modelAnalysisEnabled && !demo;
  const api = demo ? (demoApi ??= createDiaryApi({ includeSamples: true })) : accountApi;
  const link = (page) => escapeHtml(workspaceRoute(page, demo));
  if (api !== visibleApi) {
    main.replaceChildren();
    main.setAttribute("aria-busy", "true");
  }
  visibleApi = api;
  const persistent = persistentDiaryEnabled && !demo;
  document.querySelector("#diary-notice").hidden = persistent;
  document.querySelector("#diary-notice strong").textContent = demo ? "訪客模式" : "前端試閱";
  document.querySelector(".brand").href = workspaceRoute({}, demo);

  const view = params.get("view");
  navigation.querySelectorAll("[data-section]").forEach((item) => {
    const statistics = item.dataset.section === "stats";
    item.href = workspaceRoute(statistics ? { view: "stats" } : {}, demo);
    if (!statistics) item.textContent = demo ? "訪客日記" : "我的日記";
    if (item.dataset.section === (view === "stats" ? "stats" : "home")) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
  const modeLink = document.querySelector("#mode-link");
  modeLink.hidden = !currentUser;
  modeLink.href = workspaceRoute({}, !demo);
  modeLink.textContent = demo ? "返回帳號日記" : "訪客模式";

  let html;
  try {
    if (view === "entry" || view === "edit") {
      const entry = await api.get(params.get("id"));
      html = renderEntry(entry, view === "edit", link, useModel, persistent, browserAnalysisEnabled && !demo);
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
  setAccountPanel(false);
  accountError.hidden = true;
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

function updateUser(user) {
  const previous = currentUser;
  currentUser = user;
  renderProfile();
  if (previous?.uid === user?.uid) return;
  setAccountPanel(false);
  accountError.hidden = true;
  const analyzeText = browserAnalysisEnabled ? analyzeInBrowser
    : modelAnalysisEnabled ? (body) => analyzeWithModel(user, body) : undefined;
  accountApi = user && (persistentDiaryEnabled
    ? createPersistentDiaryApi(() => accountToken(user), analyzeInBrowser)
    : createDiaryApi({ analyzeText }));
  if (isDemo()) {
    document.querySelector("#mode-link").hidden = !user;
    return;
  }
  if (previous) history.replaceState(null, "", "?");
  render();
}

function startAuth() {
  authClientPromise ??= createGoogleAuth().then((client) => {
    client.observe(updateUser);
    return client;
  }).catch((error) => {
    authClientPromise = undefined;
    throw error;
  });
  return authClientPromise;
}

function showAccountError(error) {
  setAccountPanel(false);
  accountError.textContent = loginMessage(error);
  accountError.hidden = false;
}

accountPhoto.addEventListener("load", () => { accountPhoto.hidden = !accountPhoto.naturalWidth; });
accountPhoto.addEventListener("error", () => { accountPhoto.hidden = true; });
accountTrigger.addEventListener("click", async () => {
  if (accountTrigger.getAttribute("aria-busy") === "true") return;
  accountError.hidden = true;
  if (currentUser) {
    setAccountPanel(accountPanel.hidden);
    return;
  }
  accountTrigger.setAttribute("aria-busy", "true");
  try {
    const client = await startAuth();
    const { user } = await client.signIn();
    updateUser(user);
    if (isDemo()) await go("?");
  } catch (error) {
    showAccountError(error);
  } finally {
    accountTrigger.removeAttribute("aria-busy");
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !accountPanel.hidden) {
    setAccountPanel(false);
    accountTrigger.focus();
  }
});

document.addEventListener("click", async (event) => {
  if (!account.contains(event.target)) setAccountPanel(false);
  const anchor = event.target.closest("a[data-nav]");
  if (anchor && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    await go(anchor.getAttribute("href"));
    return;
  }
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const { action, version } = button.dataset;
  if (action === "sign-out") {
    button.disabled = true;
    accountError.hidden = true;
    try {
      const client = await startAuth();
      await client.signOut();
    } catch (error) {
      showAccountError(error);
    } finally {
      button.disabled = false;
      accountTrigger.focus();
    }
    return;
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
      try {
        await Promise.all([render(), done]);
      } catch (error) {
        if (api === visibleApi && location.search === startingLocation) await render();
        throw error;
      }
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

addEventListener("popstate", () => {
  setAccountPanel(false);
  render({ focus: true });
});
render();
if (!isDemo()) startAuth().catch(() => {});
