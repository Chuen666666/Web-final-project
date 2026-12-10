import { createDemoDiaryApi, readFilters, summarizeDiaries } from "./diary.js";
import { renderEntry, renderHome, renderStats } from "./diary-views.js";
import { createGoogleAuth, loginMessage } from "./google-auth.js";
import { escapeHtml, route } from "./view-utils.js";

const main = document.querySelector("main");
const announcement = document.querySelector("#announcement");
const privateElements = ["diary-nav", "account", "diary-notice"].map((id) => document.getElementById(id));
let diaryApi;
let authClient;
let currentUser;
let authState = "loading";
let authError = "";
let renderId = 0;
const currentParams = () => new URLSearchParams(location.search);

function signInPage() {
  if (authState === "loading") return '<p role="status">正在確認登入狀態…</p>';
  return `<section class="panel sign-in" aria-labelledby="sign-in-title">
    <h1 id="sign-in-title">登入日記與情緒</h1>
    <p>使用 Google 帳號開啟日記與情緒統計。</p>
    ${authState === "ready" ? '<button class="secondary" type="button" data-action="sign-in">使用 Google 帳號登入</button>' : ""}
    ${authState === "error" ? '<button class="secondary" type="button" data-action="retry-sign-in">重新載入登入服務</button>' : ""}
    <p class="form-error" role="alert" ${authError ? "" : "hidden"}>${escapeHtml(authError)}</p>
  </section>`;
}

async function render({ focus = false } = {}) {
  const id = ++renderId;
  const api = diaryApi;
  const signedIn = Boolean(api);
  document.body.toggleAttribute("data-signed-in", signedIn);
  for (const element of privateElements) element.hidden = !signedIn;
  document.querySelector("#account-name").textContent = currentUser?.displayName || "Google 帳號";

  if (!signedIn) {
    main.innerHTML = signInPage();
    main.setAttribute("aria-busy", String(authState === "loading"));
    document.title = "登入｜日記與情緒";
    if (focus) main.focus();
    return;
  }
  const params = currentParams();
  const view = params.get("view");
  document.querySelectorAll("[data-section]").forEach((item) => {
    if (item.dataset.section === (view === "stats" ? "stats" : "home")) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });

  let html;
  try {
    if (view === "entry" || view === "edit") {
      html = renderEntry(await api.get(params.get("id")), view === "edit");
    } else {
      let filters;
      let error;
      try { filters = readFilters(params); } catch (problem) { error = problem.message; }
      if (view === "stats") {
        const summary = error ? summarizeDiaries([]) : await api.summary({ from: filters.from, to: filters.to });
        html = renderStats(summary, params, error);
      } else {
        const [entries, summary] = await Promise.all([error ? [] : api.list(filters), api.summary()]);
        html = renderHome(entries, summary, params, error);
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
  await render();
  try {
    authClient = await createGoogleAuth();
    authClient.observe((user) => {
      const previousUser = currentUser;
      if (previousUser?.uid !== user?.uid) diaryApi = user ? createDemoDiaryApi() : undefined;
      currentUser = user;
      authState = "ready";
      authError = "";
      if (previousUser && previousUser.uid !== user?.uid) history.replaceState(null, "", "?");
      render({ focus: Boolean(previousUser) });
    });
  } catch (error) {
    authState = error.code === "auth/configuration-missing" ? "unconfigured" : "error";
    authError = loginMessage(error);
    await render();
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
        await render();
        main.querySelector('[data-action="sign-in"]')?.focus();
      } else {
        accountError.textContent = message;
        accountError.hidden = false;
      }
    } finally { button.disabled = false; }
    return;
  }
  if (action === "retry-sign-in") return startAuth();
  const api = diaryApi;
  if (!api) return;
  const entryId = currentParams().get("id");
  const startingLocation = location.search;
  button.disabled = true;
  try {
    if (action === "retry") return await render();
    if (action === "delete") {
      await api.remove(entryId, Number(version));
      if (api === diaryApi) await go("?", "已刪除日記。");
    } else if (action === "analyze") {
      const done = api.analyze(entryId, Number(version));
      await render();
      await done;
      if (api === diaryApi && location.search === startingLocation) await render();
    }
  } catch (error) {
    if (api === diaryApi && location.search === startingLocation) showError(main, error);
  } finally { button.disabled = false; }
});

main.addEventListener("submit", async (event) => {
  const form = event.target;
  if (!form.dataset.submit) return;
  event.preventDefault();
  const api = diaryApi;
  if (!api) return;
  const values = new FormData(form);
  const submitter = event.submitter;
  if (submitter?.disabled) return;
  if (submitter) submitter.disabled = true;
  try {
    const params = currentParams();
    if (form.dataset.submit === "filter") {
      const filters = readFilters(values);
      await go(route({ view: params.get("view") === "stats" ? "stats" : "", ...filters }));
      return;
    }
    const payload = Object.fromEntries(values);
    const id = params.get("id");
    const entry = form.dataset.version
      ? await api.update(id, Number(form.dataset.version), payload)
      : await api.create(payload);
    if (api === diaryApi) await go(route({ view: "entry", id: entry.id }), "日記已儲存。");
  } catch (error) {
    showError(form, error);
  } finally { if (submitter) submitter.disabled = false; }
});

addEventListener("popstate", () => render({ focus: true }));
startAuth();
