import { adminTab, changeWorkspace, renderAdmin } from "./admin.js";
import { loadCatalog } from "./catalog.js";
import { renderPublic } from "./public-views.js";
import { route } from "./view-utils.js";

const main = document.querySelector("main");
const views = new Set(["home", "search", "categories", "article", "original", "admin"]);
let saving = false;

async function render(feedback) {
  const params = new URLSearchParams(window.location.search);
  const view = params.get("view") || "home";
  const section = view === "admin" ? view : view === "categories" ? view : "home";

  for (const item of document.querySelectorAll("[data-section]")) {
    if (item.dataset.section === section) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  }

  try {
    if (!views.has(view)) {
      document.title = "找不到頁面｜文章索引";
      main.innerHTML = `<div class="empty-state">
        <h1>找不到頁面</h1><a class="text-link" href="?">返回探索</a>
      </div>`;
      return;
    }
    const catalog = await loadCatalog();
    const page = view === "admin" ? renderAdmin(catalog, params, feedback) : renderPublic(view, catalog, params);
    document.title = page.title + "｜文章索引";
    main.innerHTML = page.html;
    if (feedback) document.querySelector("#admin-feedback")?.focus();
  } catch (error) {
    document.title = "資料載入失敗｜文章索引";
    main.innerHTML = `<div class="empty-state" role="alert">
      <h1>暫時無法載入文章索引</h1>
      <p>請檢查連線後再試一次。</p>
      <button type="button" class="button neutral" id="retry-load">重新載入</button>
    </div>`;
    console.error(error);
  } finally {
    main.setAttribute("aria-busy", "false");
  }
}

main.addEventListener("click", (event) => {
  const filterToggle = event.target.closest(".filter-toggle");
  if (filterToggle) {
    const expanded = filterToggle.closest(".filter-rail").classList.toggle("is-expanded");
    filterToggle.setAttribute("aria-expanded", String(expanded));
  }
  if (event.target.closest("#retry-load")) {
    main.setAttribute("aria-busy", "true");
    main.innerHTML = '<p class="loading" role="status">正在載入文章索引…</p>';
    render();
  }
});

main.addEventListener("change", (event) => {
  const field = event.target;
  if (field.matches("[data-submit-on-change]")) field.form.requestSubmit();

  if (field.id === "select-all-articles" || field.name === "articleId") {
    const form = field.form;
    const rows = [...form.querySelectorAll('input[name="articleId"]')];
    const selectAll = form.querySelector("#select-all-articles");
    if (field === selectAll) {
      for (const row of rows) row.checked = selectAll.checked;
    }
    const selected = rows.filter((row) => row.checked).length;
    selectAll.checked = selected === rows.length;
    selectAll.indeterminate = selected > 0 && selected < rows.length;
  }
});

main.addEventListener("submit", async (event) => {
  const action = event.target.dataset.adminAction;
  if (!action) return;

  event.preventDefault();
  if (saving) return;
  saving = true;
  const submitter = event.submitter;
  if (submitter) submitter.disabled = true;

  try {
    const data = new FormData(event.target);
    const catalog = await loadCatalog();
    const message = changeWorkspace(catalog, action, data);
    if (action === "save") {
      const tab = adminTab(new URLSearchParams(window.location.search));
      history.replaceState(null, "", route({ view: "admin", tab }));
    }
    await render({ message });
  } catch (error) {
    const feedback = document.querySelector("#admin-feedback");
    feedback.classList.add("has-error");
    feedback.setAttribute("role", "alert");
    feedback.textContent = error.message;
    feedback.focus();
  } finally {
    if (submitter) submitter.disabled = false;
    saving = false;
  }
});

render();
