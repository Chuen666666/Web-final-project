import { createGoogleAuth, googleProfile, loginMessage } from "./google-auth.js";
import { historyFragment, historyQuery, route } from "./view-utils.js";

const main = document.querySelector("main");
const guide = document.querySelector("#guide");
const guideSignIn = document.querySelector("#guide-sign-in");
const guideError = document.querySelector("#guide-error");
const diaryContent = document.querySelector("#diary-content");
const diaryNotice = document.querySelector("#diary-notice");
const announcement = document.querySelector("#announcement");
const navigation = document.querySelector("#diary-nav");
const account = document.querySelector("#account");
const accountTrigger = document.querySelector("#account-trigger");
const accountPanel = document.querySelector("#account-panel");
const accountPhoto = document.querySelector("#account-photo");
const accountError = document.querySelector("#account-error");
const drafts = new Map();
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

function focusDestination() {
  const historyPanel = location.hash === historyFragment && diaryContent.querySelector(historyFragment);
  if (historyPanel) {
    historyPanel.focus({ preventScroll: true });
    historyPanel.scrollIntoView({ block: "start" });
  } else {
    main.focus();
  }
}

async function render({ focus = false } = {}) {
  const id = ++renderId;
  let params = currentParams();
  if (params.get("mode") === "demo") {
    history.replaceState(null, "", route({ view: "guide" }));
    params = currentParams();
  }
  const view = params.get("view");
  const showGuide = !accountApi || view === "guide";
  const api = showGuide ? undefined : accountApi;
  if (api !== visibleApi) diaryContent.replaceChildren();
  visibleApi = api;
  guide.hidden = !showGuide;
  guideSignIn.hidden = Boolean(currentUser);
  diaryContent.hidden = showGuide;
  diaryNotice.hidden = showGuide || workspace.persistentDiaryEnabled;
  const activeSection = showGuide ? "guide" : view === "stats" ? "stats" : "home";
  navigation.querySelectorAll("[data-section]").forEach((item) => {
    const section = item.dataset.section;
    item.hidden = !accountApi && section !== "guide";
    if (section === activeSection) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
  main.setAttribute("aria-busy", String(Boolean(api)));
  if (!api) {
    document.title = "使用說明｜日記與情緒";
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
  main.setAttribute("aria-busy", "false");
  document.title = (diaryContent.querySelector("h1")?.textContent ?? "日記") + "｜日記與情緒";
  if (focus) focusDestination();
}

function go(url, message) {
  setAccountPanel(false);
  accountError.hidden = true;
  guideError.hidden = true;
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
    accountApi = module.createAccountApi(() => accountToken(user));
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
async function signIn(errorTarget) {
  if (accountTrigger.getAttribute("aria-busy") === "true") return;
  accountError.hidden = true;
  guideError.hidden = true;
  accountTrigger.setAttribute("aria-busy", "true");
  guideSignIn.disabled = true;
  try {
    const client = await startAuth();
    const { user } = await client.signIn();
    updateUser(user);
    if (currentParams().get("view") === "guide") await go(route());
  } catch (error) {
    errorTarget.textContent = loginMessage(error);
    errorTarget.hidden = false;
  } finally {
    accountTrigger.removeAttribute("aria-busy");
    guideSignIn.disabled = false;
  }
}

accountTrigger.addEventListener("click", () => {
  if (currentUser) setAccountPanel(accountPanel.hidden);
  else signIn(accountError);
});
guideSignIn.addEventListener("click", () => signIn(guideError));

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
