import { filterDiaries, summarizeDiaries } from "./diary.js";

const errors = {
  invalid_diary: "請確認日記日期、標題和內容。",
  sign_in_required: "登入已過期。請重新登入後再試。",
  stale_diary: "日記已在其他分頁更新，請重新開啟後再試。",
  not_found: "找不到這篇日記。",
  model_unavailable: "模型服務目前無法連線，請稍後再試。",
};

export function createPersistentDiaryApi(getToken, infer) {
  const base = "/api/v1/diaries";
  let reading;
  const pending = new Map();

  async function request(path = "", { method = "GET", payload } = {}) {
    const headers = { Authorization: `Bearer ${await getToken()}` };
    if (payload) headers["Content-Type"] = "application/json";
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(payload), cache: "no-store" });
    if (response.ok) return response.json();
    const details = await response.json().catch(() => ({}));
    const error = new Error(errors[details.code] ?? "暫時無法處理日記，請稍後再試。");
    error.status = response.status;
    throw error;
  }

  async function readPages() {
    const entries = [];
    let after = null;
    do {
      const page = await request(after ? "?after=" + encodeURIComponent(after) : "");
      entries.push(...page.entries);
      after = page.after;
    } while (after);
    return entries;
  }

  function all() {
    reading ??= readPages().finally(() => {
      reading = undefined;
    });
    return reading;
  }

  const pathFor = (id) => "/" + encodeURIComponent(id);
  return {
    async list(filters) {
      return filterDiaries(await all(), filters);
    },
    async summary(range) {
      return summarizeDiaries(await all(), range);
    },
    async get(id) {
      if (!id) return undefined;
      try {
        const entry = await request(pathFor(id));
        if (pending.get(id) === entry.version && entry.analysis.status !== "succeeded") {
          entry.analysis.status = "pending";
        }
        return entry;
      } catch (error) {
        if (error.status !== 404) throw error;
        return undefined;
      }
    },
    create(payload) {
      return request("", { method: "POST", payload });
    },
    update(id, version, payload) {
      return request(pathFor(id), { method: "PATCH", payload: { ...payload, version } });
    },
    remove(id, version) {
      return request(pathFor(id), { method: "DELETE", payload: { version } });
    },
    async analyze(id, version) {
      if (pending.has(id)) return;
      pending.set(id, version);
      try {
        const entry = await request(pathFor(id));
        if (entry.version !== version) throw new Error(errors.stale_diary);
        if (entry.analysis.status === "succeeded") return;
        let result;
        try {
          result = await infer(entry.body);
        } catch (error) {
          await request(pathFor(id) + "/analyses", { method: "POST", payload: { version, failed: true } });
          throw error;
        }
        await request(pathFor(id) + "/analyses", {
          method: "POST",
          payload: { version, emotion_id: result.emotion_id },
        });
      } finally {
        pending.delete(id);
      }
    },
  };
}
