export const emotions = [
  { id: "joy", name: "喜悅", terms: ["高興", "開心", "喜悅", "欣喜"] },
  { id: "calm", name: "平靜", terms: ["平靜", "放鬆", "安心", "踏實"] },
  { id: "concern", name: "擔憂", terms: ["擔心", "擔憂", "不安", "焦慮"] },
  { id: "sadness", name: "難過", terms: ["難過", "失落", "傷心", "沮喪"] },
  { id: "neutral", name: "中性", terms: [] },
];
export const statuses = { not_requested: "待分析", pending: "分析中", failed: "分析失敗", unclassified: "未判定" };
export const emotionById = (id) => emotions.find((item) => item.id === id);
export const isModelEmotion = (id) => typeof id === "string" && /^vad-[0-3]-[0-3]$/.test(id);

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
  const { emotion_id: id, emotion_name: name } = analysis;
  return emotionById(id) || (isModelEmotion(id) && name) ? id : "unclassified";
}

export function emotionLabel(entry) {
  const id = groupOf(entry);
  return statuses[id] ?? entry.analysis.emotion_name ?? emotionById(id)?.name;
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
    emotion: emotionById(emotion) || isModelEmotion(emotion) || Object.hasOwn(statuses, emotion) ? emotion : "",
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
  const labels = new Map(emotions.map(({ id, name }) => [id, name]));
  for (const entry of selected) {
    const group = groupOf(entry);
    counts.set(group, (counts.get(group) ?? 0) + 1);
    if (isModelEmotion(group)) labels.set(group, emotionLabel(entry));
  }
  const distribution = [...labels]
    .map(([id, name]) => ({ id, name, count: counts.get(id) ?? 0 }))
    .filter(({ count }) => count)
    .sort((a, b) => b.count - a.count);
  const analyzed_count = distribution.reduce((total, { count }) => total + count, 0);
  for (const item of distribution) item.ratio = item.count / analyzed_count;
  const stateCounts = Object.fromEntries(Object.keys(statuses).map((key) => [key, counts.get(key) ?? 0]));
  return { total_diaries: selected.length, analyzed_count, distribution, statuses: stateCounts };
}

function analysisFor(version, status, result) {
  return { emotion_id: null, ...result, diary_version: version, status };
}

function demoAnalysis(emotion_id) {
  return { emotion_id, model_version: "demo-rules-1", taxonomy_version: "demo-1" };
}

function validate({ entry_date, title = "", body }) {
  const clean = { entry_date, title: title.trim(), body: body.trim() };
  if (!validDate(entry_date)) throw new Error("請選擇有效的日記日期。");
  if (!clean.body) throw new Error("請填寫日記內容。");
  if (clean.title.length > 80 || clean.body.length > 5000) throw new Error("標題或內文超過字數限制。");
  return clean;
}

function sampleDiaries(day) {
  return [
    [1, "練習把步調放慢", "傍晚散步回來，心情很平靜。路旁的店還亮著燈，我買了一個麵包，坐在窗邊慢慢吃完。", "calm"],
    [2, "收到一封讓我開心的信", "之前寄出的稿子今天有了回覆。我真的很開心，想把這一刻記下來。", "joy"],
    [4, "為明天的簡報做準備", "投影片整理好了，還是有點擔心自己會忘詞。晚一點打算再練習一次。", "concern"],
    [5, "下雨的午後", "下午去圖書館還了兩本書。回家路上開始下雨，便改搭公車。", "neutral"],
    [7, "還在整理今天的感受", "今天發生了幾件出乎預期的事。我想等有空再把細節寫下來。", null],
  ].map(([days, title, body, emotion], index) => {
    const date = new Date(day);
    date.setUTCDate(date.getUTCDate() - days);
    const entry_date = date.toISOString().slice(0, 10);
    return {
      id: "sample-" + index,
      title,
      body,
      entry_date,
      version: 1,
      sample: true,
      created_at: entry_date + "T12:00:00.000Z",
      analysis: emotion ? analysisFor(1, "succeeded", demoAnalysis(emotion)) : analysisFor(1, "not_requested"),
    };
  });
}

export function createDiaryApi({
  includeSamples = false,
  now = () => new Date(),
  makeId = () => crypto.randomUUID(),
  wait = () => new Promise((resolve) => setTimeout(resolve, 600)),
  analyzeText = async (body) => {
    await wait();
    const hits = emotions.filter(({ terms }) => terms.some((term) => body.includes(term)));
    return demoAnalysis(hits.length === 1 ? hits[0].id : null);
  },
} = {}) {
  const samples = includeSamples ? sampleDiaries(today(now())) : [];
  const entries = new Map(samples.map((entry) => [entry.id, entry]));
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
