import { firebaseConfig } from "../frontend/firebase-config.js";
import { modelAssets, modelResult } from "../frontend/model-metadata.js";

const pageSize = 50;
const idPattern = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const releaseAssets = "https://github.com/Chuen666666/Web-final-project/releases/download/vad-browser-q8-1/";
const modelFiles = new Map([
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
  return { id, title, body, entry_date, created_at, version, analysis: { diary_version: version, status, ...result } };
}

export function diaryWorker({ authorize = firebaseOwner } = {}) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const path = url.pathname;
      const asset = path.startsWith(modelAssets) ? path.slice(modelAssets.length) : "";
      if (modelFiles.has(asset) && (request.method === "GET" || request.method === "HEAD")) {
        try {
          const upstream = await fetch(releaseAssets + asset, {
            method: request.method,
            cf: { cacheEverything: true, cacheTtl: 86400 },
          });
          if (!upstream.ok) return failure(503, "model_unavailable");
          return new Response(upstream.body, {
            headers: {
              "Content-Type": modelFiles.get(asset),
              "Cache-Control": "public, max-age=86400",
            },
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
            headers: { ...noStore, "Content-Type": "text/javascript; charset=utf-8" },
          },
        );
      }
      if (!path.startsWith("/api/")) return env.ASSETS.fetch(request);
      const match = /^\/api\/v1\/diaries(?:\/([^/]+)(\/analyses)?)?$/.exec(path);
      if (!match || (match[1] && !idPattern.test(match[1]))) return failure(404, "not_found");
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
        const [, id, analysis] = match;
        if (!id) {
          if (request.method === "GET") {
            const cursor = url.searchParams.get("after") ?? "";
            if (cursor && !idPattern.test(cursor)) return failure(400, "invalid_cursor");
            const { results } = await db
              .prepare("SELECT * FROM diaries WHERE owner_id = ? AND id > ? ORDER BY id LIMIT ?")
              .bind(owner, cursor, pageSize + 1)
              .all();
            const page = results.slice(0, pageSize);
            return json({ entries: page.map(diaryJson), after: results.length > pageSize ? page.at(-1).id : null });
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
        if (analysis) {
          const result = modelResult(payload.emotion_id);
          if (!result && payload.failed !== true) return failure(400, "invalid_analysis");
          if (row.analysis_status === "succeeded") return json(diaryJson(row));
          const saved = await db
            .prepare(
              `
            UPDATE diaries SET analysis_status = ?, analysis_result = ?
            WHERE owner_id = ? AND id = ? AND version = ? AND analysis_status != 'succeeded' RETURNING *
          `,
            )
            .bind(result ? "succeeded" : "failed", result ? JSON.stringify(result) : null, owner, id, row.version)
            .first();
          if (saved) return json(diaryJson(saved));
          const current = await db
            .prepare("SELECT * FROM diaries WHERE owner_id = ? AND id = ? AND version = ?")
            .bind(owner, id, row.version)
            .first();
          return current ? json(diaryJson(current)) : failure(409, "stale_diary");
        }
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
