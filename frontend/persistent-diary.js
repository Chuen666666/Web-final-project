import { withPendingAnalysis } from "./diary.js";

const errors = {
  invalid_diary: "請確認日記日期、標題和內容。",
  sign_in_required: "登入已過期。請重新登入後再試。",
  stale_diary: "日記已在其他分頁更新，請重新開啟後再試。",
  stale_analysis: "這篇日記的分析已更新，請查看最新結果後再試。",
  model_outdated: "已有新版模型。請重新整理頁面後再分析。",
  not_found: "找不到這篇日記。",
  invalid_cursor: "這個分頁連結已失效。請回到最新日記。",
};

export function createPersistentDiaryApi(getToken, infer) {
  const base = "/api/v1/diaries";
  const pending = new Map();

  async function request(path = "", { method = "GET", payload } = {}) {
    const headers = { Authorization: `Bearer ${await getToken()}` };
    if (payload) headers["Content-Type"] = "application/json";
    const response = await fetch(base + path, {
      method,
      headers,
      body: JSON.stringify(payload),
      cache: "no-store",
    });
    if (response.ok) return response.json();
    const details = await response.json().catch(() => ({}));
    const error = new Error(errors[details.code] ?? "暫時無法處理日記，請稍後再試。");
    error.status = response.status;
    throw error;
  }

  const pathFor = (id) => "/" + encodeURIComponent(id);
  const jobKey = (id, version) => `${id}:${version}`;
  const projected = (entry) => (pending.has(jobKey(entry.id, entry.version)) ? withPendingAnalysis(entry) : entry);
  return {
    async history({ from = "", to = "", emotion = "", after = "" } = {}) {
      const page = await request("/history?" + new URLSearchParams({ from, to, emotion, after }));
      return { ...page, entries: page.entries.map(projected) };
    },
    summary({ from = "", to = "" } = {}) {
      return request("/summary?" + new URLSearchParams({ from, to }));
    },
    async olderAnalyses() {
      const entries = [];
      let after = "";
      do {
        const page = await request("/older-analyses?" + new URLSearchParams({ after }));
        entries.push(...page.entries);
        after = page.after;
      } while (after);
      return entries;
    },
    async get(id) {
      if (!id) return undefined;
      try {
        return projected(await request(pathFor(id)));
      } catch (error) {
        if (error.status !== 404) throw error;
        return undefined;
      }
    },
    create(payload) {
      return request("", { method: "POST", payload });
    },
    update(id, version, payload) {
      return request(pathFor(id), {
        method: "PATCH",
        payload: { ...payload, version },
      });
    },
    remove(id, version) {
      return request(pathFor(id), { method: "DELETE", payload: { version } });
    },
    analyze(id, version, { replace = false, savedEntry } = {}) {
      const key = jobKey(id, version);
      if (pending.has(key)) return pending.get(key);
      const job = (async () => {
        const entry = savedEntry ?? (await request(pathFor(id)));
        if (entry.version !== version) throw new Error(errors.stale_diary);
        const alreadyAnalyzed = entry.analysis.status === "succeeded";
        if (alreadyAnalyzed && !replace) return entry;
        let result;
        try {
          result = await infer(entry.body, entry.title);
        } catch (error) {
          if (!alreadyAnalyzed) {
            await request(pathFor(id) + "/analyses", {
              method: "POST",
              payload: { version, failed: true },
            });
          }
          throw error;
        }
        return request(pathFor(id) + "/analyses", {
          method: "POST",
          payload: {
            version,
            emotion_id: result.emotion_id,
            model_version: result.model_version,
            taxonomy_version: result.taxonomy_version,
            model_generation: result.model_generation,
            emotion_scores: result.emotion_scores,
            ...(alreadyAnalyzed ? { previous_analysis_id: entry.analysis.analysis_id ?? null } : {}),
          },
        });
      })().finally(() => pending.delete(key));
      pending.set(key, job);
      return job;
    },
  };
}
