import {
  modelAssets,
  modelCacheName,
  modelGeneration,
  modelHeadFile,
  modelHeadSha256,
  modelSha256,
  modelWeightFile,
} from "./model-metadata.js";
import { classifyChunks, combinePredictions, tokenizeArticle } from "./context-classification.js";

const batchSize = 8;
let model;
let queued = Promise.resolve();
const weightUrl = new URL(modelAssets + modelWeightFile, self.location.origin).href;
async function fetchFile(name) {
  const response = await fetch(modelAssets + name);
  if (!response.ok) throw new Error("Model download failed");
  return response;
}

async function verifiedBytes(response, expected) {
  const bytes = await response.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const checksum = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (checksum !== expected) throw new Error("Model checksum did not match");
  return bytes;
}

async function loadWeights(cache) {
  const saved = await cache?.match(weightUrl).catch(() => null);
  if (saved) {
    try {
      return await verifiedBytes(saved, modelSha256);
    } catch {
      await cache.delete(weightUrl).catch(() => {});
    }
  }
  return verifiedBytes(await fetchFile(modelWeightFile), modelSha256);
}

async function loadModel() {
  const cache = await self.caches?.open(modelCacheName).catch(() => null);
  const [ort, { Tokenizer }, config, tokenizerFile, weights, profile] = await Promise.all([
    import(modelAssets + "ort.wasm.min.mjs"),
    import(modelAssets + "tokenizers.min.mjs"),
    fetchFile("tokenizer_config.json").then((response) => response.json()),
    fetchFile("tokenizer.json").then((response) => response.json()),
    loadWeights(cache),
    fetchFile(modelHeadFile)
      .then((response) => verifiedBytes(response, modelHeadSha256))
      .then((bytes) => JSON.parse(new TextDecoder().decode(bytes))),
  ]);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = self.location.origin + modelAssets;
  const session = await ort.InferenceSession.create(weights, {
    executionProviders: ["wasm"],
  });
  const tokenizer = new Tokenizer(tokenizerFile, config);
  if (await pruneOldWeights(cache)) {
    if (cache && !(await cache.match(weightUrl).catch(() => null))) {
      await cache.put(weightUrl, new Response(weights)).catch(() => {});
    }
  }
  return { session, ort, tokenizer, profile };
}
function currentModel() {
  model ??= loadModel().catch((error) => {
    model = undefined;
    throw error;
  });
  return model;
}

async function pruneOldWeights(cache) {
  const response = await fetch("/models/manifest.json", {
    cache: "no-store",
  }).catch(() => null);
  if (!response?.ok) return false;
  const active = await response.json();
  if (
    active.assets !== modelAssets ||
    active.sha256 !== modelSha256 ||
    active.generation !== modelGeneration ||
    active.head_sha256 !== modelHeadSha256
  ) {
    throw Object.assign(new Error("A newer model is available"), {
      code: "model_outdated",
    });
  }
  for (const request of (await cache?.keys().catch(() => [])) ?? []) {
    const url = new URL(request.url);
    if (request.url !== weightUrl && url.origin === self.location.origin && /^\/models\/.*\.onnx$/.test(url.pathname)) {
      await cache.delete(request).catch(() => {});
    }
  }
  return true;
}

async function prepareModel() {
  await currentModel();
  const cache = await self.caches?.open(modelCacheName).catch(() => null);
  await pruneOldWeights(cache);
  return true;
}

async function analyze(body, title) {
  const { session, ort, tokenizer, profile } = await currentModel();
  const bodyChunks = tokenizeArticle(body, tokenizer);
  if (!bodyChunks.length) throw new Error("No tokens to analyze");
  const titleChunks = tokenizeArticle(title, tokenizer);

  async function encode(batch) {
    const width = Math.max(...batch.map((ids) => ids.length + 2));
    const ids = new BigInt64Array(batch.length * width);
    const attention = new BigInt64Array(ids.length);
    const content = new BigInt64Array(ids.length);
    batch.forEach((chunk, index) => {
      const start = index * width;
      ids.set([101n, ...chunk.map(BigInt), 102n], start);
      attention.fill(1n, start, start + chunk.length + 2);
      content.fill(1n, start + 1, start + chunk.length + 1);
    });
    const tensor = (data) => new ort.Tensor("int64", data, [batch.length, width]);
    const { pooled_sums: sums } = await session.run({
      input_ids: tensor(ids),
      attention_mask: tensor(attention),
      content_mask: tensor(content),
    });
    const data = sums.data;
    sums.dispose();
    return data;
  }

  const bodyScores = await classifyChunks(bodyChunks, profile, encode, batchSize);
  const titleScores = titleChunks.length ? await classifyChunks(titleChunks, profile, encode, batchSize) : undefined;
  return combinePredictions(bodyScores, titleScores);
}
self.addEventListener("message", ({ data }) => {
  queued = queued.then(async () => {
    try {
      const result = data.prepare ? await prepareModel() : await analyze(data.body ?? data.text, data.title ?? "");
      self.postMessage({ id: data.id, result });
    } catch (error) {
      self.postMessage({
        id: data.id,
        code: error?.code === "model_outdated" ? error.code : undefined,
      });
    }
  });
});
