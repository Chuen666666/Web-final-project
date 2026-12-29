import { createDiaryApi, isModelEmotion, readFilters, summarizeGroups } from "./diary.js";
import { renderEntry, renderHome, renderNewDiary, renderStats } from "./diary-views.js";
import { browserAnalysisEnabled, modelAnalysisEnabled, persistentDiaryEnabled } from "./inference-config.js";
import { createPersistentDiaryApi } from "./persistent-diary.js";
import { escapeHtml, historyQuery, route } from "./view-utils.js";

export { browserAnalysisEnabled, modelAnalysisEnabled, persistentDiaryEnabled, readFilters };

async function analyzeWithModel(getToken, body, title) {
  const token = await getToken();
  const response = await fetch("/api/v1/analysis", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ body, title }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Model analysis failed");
  const { emotion_id, emotion_name, model_version, model_generation, taxonomy_version } = await response.json();
  const validEmotion =
    emotion_id === null || (isModelEmotion(emotion_id) && typeof emotion_name === "string" && emotion_name.trim());
  if (
    !validEmotion ||
    typeof model_version !== "string" ||
    !model_version ||
    !Number.isInteger(model_generation) ||
    typeof taxonomy_version !== "string" ||
    !taxonomy_version
  )
    throw new Error("Invalid model response");
  return { emotion_id, emotion_name, model_version, model_generation, taxonomy_version };
}

async function analyzeInBrowser(body, title) {
  const { analyzeInBrowser: analyze } = await import("./browser-analysis.js");
  return analyze(body, title);
}

export async function prepareBrowserModel() {
  const { preloadBrowserModel } = await import("./browser-analysis.js");
  return preloadBrowserModel();
}

export function createAccountApi(getToken) {
  if (persistentDiaryEnabled) return createPersistentDiaryApi(getToken, analyzeInBrowser);
  const analyzeText = browserAnalysisEnabled
    ? analyzeInBrowser
    : modelAnalysisEnabled
      ? (body, title) => analyzeWithModel(getToken, body, title)
      : undefined;
  return createDiaryApi({ analyzeText });
}

export async function renderDiary(api, params, drafts) {
  const view = params.get("view");
  const link = (page) => escapeHtml(route(page));
  const historyLink = (page) => link({ ...historyQuery(params), ...page });
  if (view === "new") return renderNewDiary(historyLink, drafts);
  if (view === "entry" || view === "edit") {
    const entry = await api.get(params.get("id"));
    return renderEntry(
      entry,
      view === "edit",
      historyLink,
      modelAnalysisEnabled,
      persistentDiaryEnabled,
      browserAnalysisEnabled,
      drafts,
    );
  }
  let filters;
  let error;
  try {
    filters = readFilters(params);
  } catch (problem) {
    error = problem.message;
  }
  if (view === "stats") {
    const summary = error ? summarizeGroups([]) : await api.summary(filters);
    return renderStats(summary, params, error, link);
  }
  const history = error
    ? { entries: [], summary: await api.summary() }
    : await api.history({ ...filters, after: params.get("after") ?? "" });
  return renderHome(history, params, error, link, filters, modelAnalysisEnabled);
}
