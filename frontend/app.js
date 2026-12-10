import { createDemoDiaryApi, readFilters, summarizeDiaries } from "./diary.js";
import { renderEntry, renderHome, renderStats } from "./diary-views.js";
import { route } from "./view-utils.js";

const api = createDemoDiaryApi();
const main = document.querySelector("main");
const announcement = document.querySelector("#announcement");
let renderId = 0;
const currentParams = () => new URLSearchParams(location.search);

async function render({ focus = false } = {}) {
  const id = ++renderId;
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
  const entryId = currentParams().get("id");
  const startingLocation = location.search;
  button.disabled = true;
  try {
    if (action === "retry") return await render();
    if (action === "delete") {
      await api.remove(entryId, Number(version));
      await go("?", "已刪除日記。");
    } else if (action === "analyze") {
      const done = api.analyze(entryId, Number(version));
      await render();
      await done;
      if (location.search === startingLocation) await render();
    }
  } catch (error) {
    if (location.search === startingLocation) showError(main, error);
  } finally { button.disabled = false; }
});

main.addEventListener("submit", async (event) => {
  const form = event.target;
  if (!form.dataset.submit) return;
  event.preventDefault();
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
    await go(route({ view: "entry", id: entry.id }), "日記已儲存。");
  } catch (error) {
    showError(form, error);
  } finally { if (submitter) submitter.disabled = false; }
});

addEventListener("popstate", () => render({ focus: true }));
render();
