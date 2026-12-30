import { firebaseConfig } from "../frontend/firebase-config.js";
import { readFilters, statuses, summarizeGroups, summarizeMonths, trendMonthLimit } from "../frontend/diary.js";
import {
  emotionIds,
  modelAssets,
  modelGeneration,
  modelHeadFile,
  modelHeadSha256,
  modelResult,
  modelSha256,
  modelVersion,
  modelWeightFile,
  scoreWinner,
  taxonomyVersion,
} from "../frontend/model-metadata.js";

const pageSize = 50;
const historySize = 25;
const idPattern = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const cursorPattern = /^\d{4}-\d{2}-\d{2}\|\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z\|[a-f\d-]{36}$/i;
const legacyModelAssets = ["/models/vad-browser-q8-2/", "/models/vad-browser-q8-1/"];
const releaseAssets = "https://github.com/Chuen666666/Web-final-project/releases/download/";
const gzipFiles = new Set([modelWeightFile, "vad-macbert-q8.onnx", "ort-wasm-simd-threaded.wasm"]);
const modelFiles = new Map([
  [modelWeightFile, "application/octet-stream"],
  [modelHeadFile, "application/json"],
  ["vad-macbert-q8.onnx", "application/octet-stream"],
  ["ort.wasm.min.mjs", "text/javascript"],
  ["ort-wasm-simd-threaded.mjs", "text/javascript"],
  ["ort-wasm-simd-threaded.wasm", "application/wasm"],
  ["tokenizers.min.mjs", "text/javascript"],
  ["tokenizer.json", "application/json"],
  ["tokenizer_config.json", "application/json"],
]);
const noStore = { "Cache-Control": "no-store" };
const json = (body, status = 200) => Response.json(body, { status, headers: noStore });
const failure = (status, code) => json({ code }, status);
const groupExpression =
  "CASE WHEN analysis_status = 'succeeded' THEN COALESCE(json_extract(analysis_result, '$.emotion_id'), 'unclassified') ELSE analysis_status END";

async function firebaseOwner(request) {
  const token = /^Bearer (\S+)$/i.exec(request.headers.get("Authorization") ?? "")?.[1];
  if (!token || token.length > 8192) return null;
  const response = await fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(firebaseConfig.apiKey),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token }),
      signal: AbortSignal.timeout(8000),
    },
  );
  if (response.status === 400 || response.status === 401) return null;
  if (!response.ok) throw new Error("Firebase unavailable");
  const user = (await response.json()).users?.[0];
  if (!user?.localId || user.disabled) return null;
  try {
    // Account lookup verifies the token. The issuer and audience checks bind it to our Firebase project.
    const encoded = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0))));
    if (
      claims.sub === user.localId &&
      claims.aud === firebaseConfig.projectId &&
      claims.iss === `https://securetoken.google.com/${firebaseConfig.projectId}`
    )
      return user.localId;
  } catch {
    return null;
  }
  return null;
}

async function readBody(request) {
  if (request.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json") return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let content = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 32_768) {
        await reader.cancel();
        return null;
      }
      content += decoder.decode(value, { stream: true });
    }
    const parsed = JSON.parse(content + decoder.decode());
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function validDraft({ entry_date, title = "", body } = {}) {
  if (
    typeof entry_date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(entry_date) ||
    !Number.isFinite(Date.parse(entry_date)) ||
    new Date(entry_date).toISOString().slice(0, 10) !== entry_date ||
    typeof title !== "string" ||
    typeof body !== "string" ||
    title.trim().length > 80 ||
    !body.trim() ||
    body.trim().length > 5000
  )
    return null;
  return [entry_date, title.trim(), body.trim()];
}

function diaryJson(row) {
  const { id, title, body, entry_date, created_at, version } = row;
  const status = row.analysis_status;
  const result = status === "succeeded" ? JSON.parse(row.analysis_result) : {};
  return {
    id,
    title,
    body,
    entry_date,
    created_at,
    version,
    analysis: { diary_version: version, status, ...result },
  };
}

async function diarySummary(db, owner, { from = "", to = "9999-12-31" } = {}) {
  const { results } = await db
    .prepare(
      `SELECT ${groupExpression} AS id, COUNT(*) AS count
              FROM diaries WHERE owner_id = ? AND entry_date BETWEEN ? AND ? GROUP BY 1`,
    )
    .bind(owner, from, to || "9999-12-31")
    .all();
  return summarizeGroups(
    results.map(({ id, count }) => ({
      id,
      name: modelResult(id)?.emotion_name ?? statuses[id],
      count,
    })),
  );
}

async function diaryTrend(db, owner, { from, to }) {
  const ids = emotionIds.map(() => "?").join(",");
  const { results } = await db
    .prepare(
      `WITH groups AS (
      SELECT substr(entry_date, 1, 7) AS month, json_extract(analysis_result, '$.emotion_id') AS id, COUNT(*) AS count
      FROM diaries WHERE owner_id = ? AND entry_date BETWEEN ? AND ? AND analysis_status = 'succeeded'
      AND json_extract(analysis_result, '$.emotion_id') IN (${ids}) GROUP BY 1, 2
    ) SELECT month, id, count FROM groups WHERE month IN (SELECT DISTINCT month FROM groups ORDER BY month DESC LIMIT ?)`,
    )
    .bind(owner, from, to || "9999-12-31", ...emotionIds, trendMonthLimit)
    .all();
  return summarizeMonths(results);
}

async function diaryHistory(db, owner, filters, cursor) {
  const { from, to, emotion } = filters;
  const before = cursor ? cursor.split("|") : ["9999-12-31", "~", "~"];
  const { results } = await db
    .prepare(
      `SELECT id, title, substr(body, 1, 110) AS body, entry_date, created_at, version, analysis_status,
       json_remove(analysis_result, '$.emotion_scores') AS analysis_result
       FROM diaries WHERE owner_id = ? AND entry_date BETWEEN ? AND ?
       AND (? = '' OR ${groupExpression} = ?)
       AND (entry_date, created_at, id) < (?, ?, ?)
       ORDER BY entry_date DESC, created_at DESC, id DESC LIMIT ?`,
    )
    .bind(owner, from, to || "9999-12-31", emotion, emotion, ...before, historySize + 1)
    .all();
  const entries = results.slice(0, historySize).map(diaryJson);
  const last = entries.at(-1);
  const after = results.length > historySize ? [last.entry_date, last.created_at, last.id].join("|") : null;
  return { entries, after };
}

async function fetchReleaseAsset(name, method, ttl) {
  const response = await fetch(releaseAssets + name, {
    method,
    redirect: "manual",
    cache: "no-store",
  });
  const destination = response.headers.get("Location");
  if (response.status < 300 || response.status >= 400 || !destination) return response;
  return fetch(destination, {
    method,
    cf: {
      cacheEverything: true,
      cacheTtlByStatus: { "200-299": ttl, "300-599": 0 },
    },
  });
}

async function saveAnalysis(db, owner, row, payload) {
  const result = modelResult(payload.emotion_id);
  if (!result && payload.failed !== true) return failure(400, "invalid_analysis");
  const replacing = Object.hasOwn(payload, "previous_analysis_id");
  const currentModel =
    payload.model_version === modelVersion &&
    payload.model_generation === modelGeneration &&
    payload.taxonomy_version === taxonomyVersion;
  if (result) {
    if (!currentModel) return failure(409, "model_outdated");
    if (scoreWinner(payload.emotion_scores) !== result.emotion_id) return failure(400, "invalid_analysis");
  }
  if (replacing) {
    const previous = row.analysis_status === "succeeded" ? JSON.parse(row.analysis_result) : null;
    if (!result || !previous || (previous.analysis_id ?? null) !== payload.previous_analysis_id) {
      return failure(409, "stale_analysis");
    }
  } else if (row.analysis_status === "succeeded") {
    return json(diaryJson(row));
  }
  const analysis = result && {
    ...result,
    model_generation: modelGeneration,
    emotion_scores: payload.emotion_scores,
    analysis_id: crypto.randomUUID(),
  };
  const condition = replacing
    ? "analysis_status = 'succeeded' AND analysis_result IS ?"
    : "analysis_status != 'succeeded'";
  const saved = await db
    .prepare(
      `UPDATE diaries SET analysis_status = ?, analysis_result = ?
       WHERE owner_id = ? AND id = ? AND version = ? AND ${condition}
       RETURNING *`,
    )
    .bind(
      analysis ? "succeeded" : "failed",
      analysis ? JSON.stringify(analysis) : null,
      owner,
      row.id,
      row.version,
      ...(replacing ? [row.analysis_result] : []),
    )
    .first();
  if (saved) return json(diaryJson(saved));
  const current = await db
    .prepare("SELECT * FROM diaries WHERE owner_id = ? AND id = ? AND version = ?")
    .bind(owner, row.id, row.version)
    .first();
  if (!current) return failure(409, "stale_diary");
  return replacing ? failure(409, "stale_analysis") : json(diaryJson(current));
}

export function diaryWorker({ authorize = firebaseOwner } = {}) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const path = url.pathname;
      if (path === "/models/manifest.json" && request.method === "GET") {
        return json({
          assets: modelAssets,
          sha256: modelSha256,
          head_sha256: modelHeadSha256,
          generation: modelGeneration,
        });
      }
      const modelPrefix = [modelAssets, ...legacyModelAssets].find((prefix) => path.startsWith(prefix));
      const asset = modelPrefix ? path.slice(modelPrefix.length) : "";
      const availableAsset =
        modelPrefix === modelAssets
          ? asset !== "vad-macbert-q8.onnx"
          : asset !== modelWeightFile && asset !== modelHeadFile;
      if (availableAsset && modelFiles.has(asset) && (request.method === "GET" || request.method === "HEAD")) {
        try {
          const compressed = modelPrefix !== legacyModelAssets[1] && gzipFiles.has(asset);
          const name = asset + (compressed ? ".gz" : "");
          const ttl = modelPrefix === modelAssets ? 31536000 : 86400;
          const release = modelPrefix.split("/")[2];
          const upstream = await fetchReleaseAsset(release + "/" + name, request.method, ttl);
          if (!upstream.ok) return failure(503, "model_unavailable");
          return new Response(upstream.body, {
            headers: {
              "Content-Type": modelFiles.get(asset),
              "Cache-Control": `public, max-age=${ttl}, immutable${compressed ? ", no-transform" : ""}`,
              ...(compressed ? { "Content-Encoding": "gzip" } : {}),
            },
            ...(compressed ? { encodeBody: "manual" } : {}),
          });
        } catch {
          return failure(503, "model_unavailable");
        }
      }
      if (path === "/inference-config.js") {
        return new Response(
          `export const modelAnalysisEnabled = true;
          export const browserAnalysisEnabled = true;
          export const persistentDiaryEnabled = ${Boolean(env.DIARIES)};`,
          {
            headers: {
              ...noStore,
              "Content-Type": "text/javascript; charset=utf-8",
            },
          },
        );
      }
      if (!path.startsWith("/api/")) return env.ASSETS.fetch(request);
      const match = /^\/api\/v1\/diaries(?:\/([^/]+)(\/analyses)?)?$/.exec(path);
      if (!match) return failure(404, "not_found");
      const [, id, analysis] = match;
      const dashboard = !analysis && (id === "history" || id === "summary" || id === "older-analyses");
      if (id && !dashboard && !idPattern.test(id)) return failure(404, "not_found");
      let owner;
      try {
        owner = await authorize(request);
      } catch {
        return failure(503, "auth_unavailable");
      }
      if (typeof owner !== "string" || !owner || owner.length > 128) return failure(401, "sign_in_required");
      const db = env.DIARIES;
      if (!db) return failure(503, "storage_unavailable");
      try {
        if (dashboard) {
          if (request.method !== "GET") return failure(405, "method_not_allowed");
          const cursor = url.searchParams.get("after") ?? "";
          if (id === "older-analyses") {
            if (cursor && !idPattern.test(cursor)) return failure(400, "invalid_cursor");
            const { results } = await db
              .prepare(
                `SELECT id, version FROM diaries WHERE owner_id = ? AND id > ? AND analysis_status = 'succeeded'
                 AND COALESCE(json_extract(analysis_result, '$.model_generation'), 1) < ?
                 ORDER BY id LIMIT ?`,
              )
              .bind(owner, cursor, modelGeneration, pageSize + 1)
              .all();
            const entries = results.slice(0, pageSize);
            return json({
              entries,
              after: results.length > pageSize ? entries.at(-1).id : null,
            });
          }
          let filters;
          try {
            filters = readFilters(url.searchParams);
          } catch {
            return failure(400, "invalid_diary");
          }
          if (id === "summary") {
            const [summary, trend] = await Promise.all([
              diarySummary(db, owner, filters),
              diaryTrend(db, owner, filters),
            ]);
            return json({ ...summary, trend });
          }
          if (cursor && (!cursorPattern.test(cursor) || !idPattern.test(cursor.split("|").at(-1)))) {
            return failure(400, "invalid_cursor");
          }
          const [history, summary] = await Promise.all([
            diaryHistory(db, owner, filters, cursor),
            diarySummary(db, owner),
          ]);
          return json({ ...history, summary });
        }
        if (!id) {
          if (request.method === "GET") {
            const cursor = url.searchParams.get("after") ?? "";
            if (cursor && !idPattern.test(cursor)) return failure(400, "invalid_cursor");
            const { results } = await db
              .prepare("SELECT * FROM diaries WHERE owner_id = ? AND id > ? ORDER BY id LIMIT ?")
              .bind(owner, cursor, pageSize + 1)
              .all();
            const page = results.slice(0, pageSize);
            return json({
              entries: page.map(diaryJson),
              after: results.length > pageSize ? page.at(-1).id : null,
            });
          }
          if (request.method !== "POST") return failure(405, "method_not_allowed");
          const draft = validDraft((await readBody(request)) ?? {});
          if (!draft) return failure(400, "invalid_diary");
          const row = await db
            .prepare(
              `
            INSERT INTO diaries (owner_id, id, entry_date, title, body, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING *
          `,
            )
            .bind(owner, crypto.randomUUID(), ...draft, new Date().toISOString())
            .first();
          return json(diaryJson(row), 201);
        }
        const row = await db.prepare("SELECT * FROM diaries WHERE owner_id = ? AND id = ?").bind(owner, id).first();
        if (!row) return failure(404, "not_found");
        if (!analysis && request.method === "GET") return json(diaryJson(row));
        if (!(analysis ? request.method === "POST" : ["PATCH", "DELETE"].includes(request.method))) {
          return failure(405, "method_not_allowed");
        }
        const payload = await readBody(request);
        if (row.version !== payload?.version) return failure(409, "stale_diary");
        if (analysis) return await saveAnalysis(db, owner, row, payload);
        if (request.method === "DELETE") {
          const removed = await db
            .prepare("DELETE FROM diaries WHERE owner_id = ? AND id = ? AND version = ? RETURNING id")
            .bind(owner, id, row.version)
            .first();
          return removed ? json({ removed: true }) : failure(409, "stale_diary");
        }
        const draft = validDraft(payload);
        if (!draft) return failure(400, "invalid_diary");
        const updated = await db
          .prepare(
            `
          UPDATE diaries SET entry_date = ?, title = ?, body = ?, version = version + 1, analysis_status = 'not_requested',
            analysis_result = NULL
          WHERE owner_id = ? AND id = ? AND version = ? RETURNING *
        `,
          )
          .bind(...draft, owner, id, row.version)
          .first();
        return updated ? json(diaryJson(updated)) : failure(409, "stale_diary");
      } catch {
        return failure(503, "service_unavailable");
      }
    },
  };
}

export default diaryWorker();
