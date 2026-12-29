import { createGoogleAuth, googleProfile, loginMessage } from "./google-auth.js";
import { historyFragment, historyQuery, route } from "./view-utils.js";

const main = document.querySelector("main");
const introduction = document.querySelector("#introduction");
const guide = document.querySelector("#guide");
const diaryContent = document.querySelector("#diary-content");
const diaryNotice = document.querySelector("#diary-notice");
const modelNotice = document.querySelector("#model-notice");
const batchNotice = document.querySelector("#batch-notice");
const announcement = document.querySelector("#announcement");
const navigation = document.querySelector("#diary-nav");
const account = document.querySelector("#account");
const accountTrigger = document.querySelector("#account-trigger");
const accountPanel = document.querySelector("#account-panel");
const accountPhoto = document.querySelector("#account-photo");
const accountError = document.querySelector("#account-error");
const drafts = new Map();
const selection = new Map();
let selectingOlder = false;
let batchJob;
let modelMessage = "";
let batchMessage = "";
let accountApi;
let workspace;
let visibleApi;
let authClientPromise;
let currentUser;
let renderId = 0;
const currentParams = () => new URLSearchParams(location.search);

async function accountToken(user) {
  const token = await user.getIdToken();
  if (user.uid !== currentUser?.uid) throw new Error("The account changed");
  return token;
}

function setAccountPanel(open) {
  accountPanel.hidden = !open;
  if (currentUser) accountTrigger.setAttribute("aria-expanded", String(open));
}

function renderProfile() {
  const profile = currentUser ? googleProfile(currentUser) : null;
  document.querySelector("#account-name").textContent = profile?.name ?? "";
  document.querySelector("#account-label").hidden = Boolean(profile);
  accountTrigger.setAttribute("aria-label", profile ? `帳號選單：${profile.name}` : "登入");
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

function focusDestination() {
  const historyPanel = location.hash === historyFragment && diaryContent.querySelector(historyFragment);
  if (historyPanel) {
    historyPanel.focus({ preventScroll: true });
    historyPanel.scrollIntoView({ block: "start" });
  } else {
    main.focus();
  }
}

function updateAnalysisControls() {
  if (modelNotice.textContent !== modelMessage) modelNotice.textContent = modelMessage;
  modelNotice.hidden = !visibleApi || !modelMessage;
  if (batchNotice.textContent !== batchMessage) batchNotice.textContent = batchMessage;
  batchNotice.hidden = !visibleApi || !batchMessage;
  const locked = Boolean(batchJob || selectingOlder);
  for (const input of diaryContent.querySelectorAll("[data-select-diary]")) {
    input.checked = selection.get(input.dataset.selectDiary) === Number(input.dataset.version);
    input.disabled = locked;
  }
  for (const button of diaryContent.querySelectorAll(".analysis-tools button")) {
    button.disabled = locked || (button.dataset.action !== "select-older" && !selection.size);
  }
  const count = diaryContent.querySelector("#selection-count");
  if (count) count.textContent = `已選 ${selection.size} 篇`;
}

function isViewingEntry(api, id) {
  const params = currentParams();
  return visibleApi === api && params.get("view") === "entry" && params.get("id") === id;
}

async function refreshAfterAnalysis(api, id, job) {
  let problem;
  try {
    await job;
    if (api === accountApi) {
      modelMessage = "";
      updateAnalysisControls();
    }
  } catch (error) {
    problem = error;
  }
  if (!isViewingEntry(api, id)) return;
  await render();
  if (problem && isViewingEntry(api, id)) showError(diaryContent, problem);
}

async function handleBulkAnalysis(action, api) {
  if (batchJob || selectingOlder) return;
  if (action === "clear-selection") {
    selection.clear();
    batchMessage = "";
    updateAnalysisControls();
    return;
  }
  if (action === "select-older") {
    selectingOlder = true;
    batchMessage = "正在尋找舊世代的分析結果…";
    updateAnalysisControls();
    try {
      const entries = await api.olderAnalyses();
      if (api !== accountApi) return;
      for (const { id, version } of entries) selection.set(id, version);
      batchMessage = entries.length
        ? `已選取 ${entries.length} 篇舊世代日記，包含其他分頁。`
        : "目前沒有舊世代的分析結果。";
    } catch (error) {
      if (api === accountApi) batchMessage = error.message;
    } finally {
      if (api === accountApi) {
        selectingOlder = false;
        updateAnalysisControls();
      }
    }
    return;
  }
  const entries = [...selection];
  if (!entries.length) return;
  const job = { completed: 0, failed: 0 };
  batchJob = job;
  for (const [id, version] of entries) {
    if (api !== accountApi) return;
    batchMessage = `正在重新分析第 ${job.completed + job.failed + 1} / ${entries.length} 篇日記…`;
    updateAnalysisControls();
    try {
      const result = await api.analyze(id, version, { replace: true });
      if (api !== accountApi) return;
      if (result.analysis.status === "failed") throw new Error("Analysis failed");
      modelMessage = "";
      selection.delete(id);
      job.completed++;
    } catch {
      job.failed++;
    }
  }
  if (api !== accountApi) return;
  batchJob = undefined;
  batchMessage = `已重新分析 ${job.completed} 篇。${job.failed ? `另外 ${job.failed} 篇未完成，仍可重試。` : ""}`;
  if (api === visibleApi && !currentParams().get("view")) await render();
  updateAnalysisControls();
}

async function render({ focus = false } = {}) {
  const id = ++renderId;
  let params = currentParams();
  if (params.get("mode") === "demo") {
    history.replaceState(null, "", route({ view: "guide" }));
    params = currentParams();
  }
  const view = params.get("view");
  const showGuide = view === "guide";
  const api = showGuide ? undefined : accountApi;
  if (api !== visibleApi) diaryContent.replaceChildren();
  visibleApi = api;
  introduction.hidden = showGuide || Boolean(api);
  guide.hidden = !showGuide;
  diaryContent.hidden = !api;
  diaryNotice.hidden = !api || workspace.persistentDiaryEnabled;
  updateAnalysisControls();
  const activeSection = showGuide ? "guide" : api && (view === "stats" ? "stats" : "home");
  navigation.querySelectorAll("[data-section]").forEach((item) => {
    const section = item.dataset.section;
    item.hidden = !accountApi && section !== "guide";
    if (section === activeSection) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
  main.setAttribute("aria-busy", String(Boolean(api)));
  if (!api) {
    document.title = showGuide ? "使用說明｜日記與情緒" : "日記與情緒";
    if (focus) main.focus();
    return;
  }
  let html;
  try {
    html = await workspace.renderDiary(api, params, drafts);
  } catch {
    html = '<h1>暫時無法開啟日記</h1><button class="secondary" data-action="retry">再試一次</button>';
  }
  if (id !== renderId) return;
  diaryContent.innerHTML = html;
  updateAnalysisControls();
  main.setAttribute("aria-busy", "false");
  document.title = (diaryContent.querySelector("h1")?.textContent ?? "日記") + "｜日記與情緒";
  if (focus) focusDestination();
}

function go(url, message) {
  setAccountPanel(false);
  accountError.hidden = true;
  history.pushState(null, "", url);
  if (location.hash !== historyFragment) scrollTo(0, 0);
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

async function updateUser(user) {
  const previous = currentUser;
  currentUser = user;
  renderProfile();
  if (previous?.uid === user?.uid) return;
  drafts.clear();
  selection.clear();
  selectingOlder = false;
  batchJob = undefined;
  modelMessage = "";
  batchMessage = "";
  setAccountPanel(false);
  accountError.hidden = true;
  accountApi = undefined;
  if (previous) history.replaceState(null, "", "?");
  render();
  if (!user) return;
  try {
    const module = await import("./workspace.js");
    if (currentUser?.uid !== user.uid) return;
    workspace = module;
    const api = module.createAccountApi(() => accountToken(user));
    accountApi = api;
    if (module.browserAnalysisEnabled) {
      modelMessage = "正在準備情緒分析模型，首次下載約 94 MB。";
      module.prepareBrowserModel().then(
        () => {
          if (api !== accountApi) return;
          modelMessage = "";
          updateAnalysisControls();
        },
        (error) => {
          if (api !== accountApi) return;
          modelMessage =
            error.code === "model_outdated" ? error.message : "模型暫時無法準備。儲存後會再試，也可以在日記詳情重試。";
          updateAnalysisControls();
        },
      );
    }
    render({ focus: location.hash === historyFragment });
  } catch {
    if (currentUser?.uid !== user.uid) return;
    accountError.textContent = "暫時無法載入日記。請重新整理後再試。";
    accountError.hidden = false;
  }
}

function startAuth() {
  authClientPromise ??= createGoogleAuth()
    .then((client) => {
      client.observe(updateUser);
      return client;
    })
    .catch((error) => {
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

accountPhoto.addEventListener("load", () => {
  accountPhoto.hidden = !accountPhoto.naturalWidth;
});
accountPhoto.addEventListener("error", () => {
  accountPhoto.hidden = true;
});
async function signIn() {
  if (accountTrigger.getAttribute("aria-busy") === "true") return;
  accountError.hidden = true;
  accountTrigger.setAttribute("aria-busy", "true");
  try {
    const client = await startAuth();
    const { user } = await client.signIn();
    updateUser(user);
    if (currentParams().get("view") === "guide") await go(route());
  } catch (error) {
    showAccountError(error);
  } finally {
    accountTrigger.removeAttribute("aria-busy");
  }
}

accountTrigger.addEventListener("click", () => {
  if (currentUser) setAccountPanel(accountPanel.hidden);
  else signIn();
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
    if (anchor.hasAttribute("data-discard-draft")) drafts.delete(anchor.closest("form")?.dataset.draft);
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
  if (["select-older", "clear-selection", "reanalyze-selection"].includes(action)) {
    await handleBulkAnalysis(action, api);
    return;
  }
  const entryId = currentParams().get("id");
  const startingLocation = location.search;
  button.disabled = true;
  try {
    if (action === "retry") return await render();
    if (action === "delete") {
      await api.remove(entryId, Number(version));
      if (api === visibleApi && location.search === startingLocation) {
        await go(route(historyQuery(currentParams())) + historyFragment, "已刪除日記。");
      }
    } else if (action === "analyze") {
      const job = api.analyze(entryId, Number(version), { replace: true });
      await Promise.all([render(), refreshAfterAnalysis(api, entryId, job)]);
    }
  } catch (error) {
    if (api === visibleApi && location.search === startingLocation) showError(diaryContent, error);
  } finally {
    button.disabled = false;
  }
});

function rememberDraft(event) {
  const form = event.target.form;
  const key = form?.dataset.draft;
  if (key) drafts.set(key, { version: form.dataset.version, values: Object.fromEntries(new FormData(form)) });
}

main.addEventListener("input", rememberDraft);
main.addEventListener("change", rememberDraft);
main.addEventListener("change", (event) => {
  const input = event.target;
  const id = input.dataset.selectDiary;
  if (!id) return;
  if (input.checked) selection.set(id, Number(input.dataset.version));
  else selection.delete(id);
  updateAnalysisControls();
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
      const filters = workspace.readFilters(values);
      const stats = params.get("view") === "stats";
      await go(route({ view: stats ? "stats" : "", ...filters }) + (stats ? "" : historyFragment));
      return;
    }
    const key = form.dataset.draft;
    const draftAtSubmit = drafts.get(key);
    const fields = form.querySelector("fieldset");
    fields.disabled = true;
    const payload = Object.fromEntries(values);
    const id = params.get("id");
    try {
      const entry = form.dataset.version
        ? await api.update(id, Number(form.dataset.version), payload)
        : await api.create(payload);
      if (drafts.get(key) === draftAtSubmit) drafts.delete(key);
      if (api === accountApi && workspace.modelAnalysisEnabled) {
        refreshAfterAnalysis(api, entry.id, api.analyze(entry.id, entry.version, { savedEntry: entry }));
      }
      if (api === visibleApi && form.isConnected && location.search === startingLocation) {
        await go(route({ view: "entry", id: entry.id, ...historyQuery(params) }), "日記已儲存。");
      }
    } finally {
      fields.disabled = false;
    }
  } catch (error) {
    showError(form, error);
  } finally {
    if (submitter) submitter.disabled = false;
  }
});

addEventListener("popstate", () => {
  setAccountPanel(false);
  render({ focus: true });
});
render();
startAuth().catch(() => {});
