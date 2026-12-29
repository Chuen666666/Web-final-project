import { modelResult } from "./model-metadata.js";

export const statuses = { not_requested: "待分析", pending: "分析中", failed: "分析失敗", unclassified: "未判定" };
export const isModelEmotion = (id) => id === "neutral" || (typeof id === "string" && /^vad-[0-3]-[0-3]$/.test(id));

const taipeiCalendar = new Intl.DateTimeFormat("en", {
  timeZone: "Asia/Taipei",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function today(now = new Date()) {
  const parts = Object.fromEntries(taipeiCalendar.formatToParts(now).map(({ type, value }) => [type, value]));
  return [parts.year, parts.month, parts.day].join("-");
}

function validDate(value) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

export function groupOf(entry) {
  const analysis = entry.analysis;
  if (analysis?.diary_version !== entry.version) return "not_requested";
  if (analysis.status !== "succeeded") return analysis.status;
  return isModelEmotion(analysis.emotion_id) ? analysis.emotion_id : "unclassified";
}

export function emotionLabel(entry) {
  const id = groupOf(entry);
  return statuses[id] ?? entry.analysis.emotion_name ?? modelResult(id)?.emotion_name;
}

export function readFilters(values) {
  const from = values.get("from") ?? "";
  const to = values.get("to") ?? "";
  if ((from && !validDate(from)) || (to && !validDate(to))) throw new Error("請輸入有效的日期。");
  if (from && to && from > to) throw new Error("起始日期須早於或等於結束日期。");
  const emotion = values.get("emotion") ?? "";
  return {
    from,
    to,
    emotion: isModelEmotion(emotion) || Object.hasOwn(statuses, emotion) ? emotion : "",
  };
}

export function filterDiaries(entries, { from = "", to = "", emotion = "" } = {}) {
  return entries
    .filter(
      (entry) =>
        (!from || entry.entry_date >= from) &&
        (!to || entry.entry_date <= to) &&
        (!emotion || groupOf(entry) === emotion),
    )
    .sort((a, b) => b.entry_date.localeCompare(a.entry_date) || b.created_at.localeCompare(a.created_at));
}

export function summarizeDiaries(entries, range) {
  const selected = filterDiaries(entries, range);
  const counts = new Map();
  const labels = new Map();
  for (const entry of selected) {
    const group = groupOf(entry);
    counts.set(group, (counts.get(group) ?? 0) + 1);
    if (isModelEmotion(group)) labels.set(group, emotionLabel(entry));
  }
  const distribution = [...labels]
    .map(([id, name]) => ({ id, name, count: counts.get(id) ?? 0 }))
    .sort((a, b) => b.count - a.count);
  const analyzed_count = distribution.reduce((total, { count }) => total + count, 0);
  for (const item of distribution) item.ratio = item.count / analyzed_count;
  const stateCounts = Object.fromEntries(Object.keys(statuses).map((key) => [key, counts.get(key) ?? 0]));
  return { total_diaries: selected.length, analyzed_count, distribution, statuses: stateCounts };
}

function analysisFor(version, status, result) {
  return { emotion_id: null, ...result, diary_version: version, status };
}

function validate({ entry_date, title = "", body }) {
  const clean = { entry_date, title: title.trim(), body: body.trim() };
  if (!validDate(entry_date)) throw new Error("請選擇有效的日記日期。");
  if (!clean.body) throw new Error("請填寫日記內容。");
  if (clean.title.length > 80 || clean.body.length > 5000) throw new Error("標題或內文超過字數限制。");
  return clean;
}

export function createDiaryApi({ now = () => new Date(), makeId = () => crypto.randomUUID(), analyzeText } = {}) {
  const entries = new Map();
  function current(id, version) {
    const entry = entries.get(id);
    if (!entry || entry.version !== version) throw new Error("日記已更新或刪除，請重新開啟後再試。");
    return entry;
  }

  return {
    async list(filters) {
      return structuredClone(filterDiaries([...entries.values()], filters));
    },
    async get(id) {
      return structuredClone(entries.get(id));
    },
    async summary(range) {
      return summarizeDiaries([...entries.values()], range);
    },
    async create(payload) {
      const entry = {
        ...validate(payload),
        id: makeId(),
        version: 1,
        created_at: now().toISOString(),
        analysis: analysisFor(1, "not_requested"),
      };
      entries.set(entry.id, entry);
      return structuredClone(entry);
    },
    async update(id, version, payload) {
      const previous = current(id, version);
      const entry = {
        ...previous,
        ...validate(payload),
        version: version + 1,
        analysis: analysisFor(version + 1, "not_requested"),
      };
      entries.set(id, entry);
      return structuredClone(entry);
    },
    async remove(id, version) {
      current(id, version);
      entries.delete(id);
    },
    async analyze(id, version) {
      if (!analyzeText) throw new Error("此環境尚未啟用模型分析。");
      const entry = current(id, version);
      if (["pending", "succeeded"].includes(entry.analysis.status)) return;
      entry.analysis = analysisFor(version, "pending");
      let result;
      try {
        result = analysisFor(version, "succeeded", await analyzeText(entry.body));
      } catch {
        result = analysisFor(version, "failed");
      }
      if (entries.get(id) === entry) entry.analysis = result;
    },
  };
}
