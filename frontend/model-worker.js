import {
  blendTitleScore,
  modelAssets,
  modelCacheName,
  modelGeneration,
  modelResult,
  modelSha256,
  modelWeightFile,
} from "./model-metadata.js";

const sentencePattern = /[^。！？!?；;]*[。！？!?；;]+[」』”’）)]*|[^。！？!?；;]+/g;
const chunkSize = 254;
const batchSize = 8;
let model;
let queued = Promise.resolve();
const weightUrl = new URL(modelAssets + modelWeightFile, self.location.origin).href;

async function fetchFile(name) {
  const response = await fetch(modelAssets + name);
  if (!response.ok) throw new Error("Model download failed");
  return response;
}

async function loadWeights() {
  const cache = await self.caches?.open(modelCacheName).catch(() => null);
  const saved = await cache?.match(weightUrl).catch(() => null);
  const response = saved ?? (await fetchFile(modelWeightFile));
  const writing = saved
    ? undefined
    : cache?.put(weightUrl, response.clone()).then(
        () => true,
        () => false,
      );
  const weights = await response.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", weights);
  const checksum = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const stored = await writing;
  if (checksum !== modelSha256) {
    await cache?.delete(weightUrl).catch(() => {});
    throw new Error("Model checksum did not match");
  }
  if (stored === false && (await pruneOldWeights(cache))) {
    await cache.put(weightUrl, new Response(weights)).catch(() => {});
  }
  return weights;
}

async function loadModel() {
  const [ort, { Tokenizer }, config, tokenizerFile, weights] = await Promise.all([
    import(modelAssets + "ort.wasm.min.mjs"),
    import(modelAssets + "tokenizers.min.mjs"),
    fetchFile("tokenizer_config.json").then((response) => response.json()),
    fetchFile("tokenizer.json").then((response) => response.json()),
    loadWeights(),
  ]);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = self.location.origin + modelAssets;
  const session = await ort.InferenceSession.create(weights, { executionProviders: ["wasm"] });
  return { session, ort, tokenizer: new Tokenizer(tokenizerFile, config) };
}

function currentModel() {
  model ??= loadModel().catch((error) => {
    model = undefined;
    throw error;
  });
  return model;
}

async function pruneOldWeights(cache) {
  const response = await fetch("/models/manifest.json", { cache: "no-store" }).catch(() => null);
  if (!response?.ok) return false;
  const active = await response.json();
  if (active.assets !== modelAssets || active.sha256 !== modelSha256 || active.generation !== modelGeneration) {
    throw Object.assign(new Error("A newer model is available"), { code: "model_outdated" });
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

function addChunks(text, tokenizer, chunks) {
  const normalized = text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]*\n[ \t\n]*/g, "\n")
    .replace(/([a-zA-Z0-9])\n(?=[a-zA-Z0-9])/g, "$1 ")
    .replaceAll("\n", "")
    .trim();
  const sentences = [];
  for (const sentence of normalized.match(sentencePattern) ?? []) {
    const ids = tokenizer.encode(sentence, { add_special_tokens: false }).ids;
    if (!ids.length) continue;
    const score = { count: ids.length, valence: 0, arousal: 0 };
    sentences.push(score);
    for (let offset = 0; offset < ids.length; offset += chunkSize) {
      chunks.push({ ids: ids.slice(offset, offset + chunkSize), score });
    }
  }
  return sentences;
}

async function analyze(body, title) {
  const { session, ort, tokenizer } = await currentModel();
  const chunks = [];
  const bodySentences = addChunks(body, tokenizer, chunks);
  if (!bodySentences.length) throw new Error("No tokens to analyze");
  const titleSentences = addChunks(title, tokenizer, chunks);
  for (let offset = 0; offset < chunks.length; offset += batchSize) {
    const batch = chunks.slice(offset, offset + batchSize);
    const width = Math.max(...batch.map(({ ids }) => ids.length + 2));
    const ids = new BigInt64Array(batch.length * width);
    const mask = new BigInt64Array(ids.length);
    batch.forEach(({ ids: chunk }, index) => {
      ids.set([101n, ...chunk.map(BigInt), 102n], index * width);
      mask.fill(1n, index * width, index * width + chunk.length + 2);
    });
    const tensor = (data) => new ort.Tensor("int64", data, [batch.length, width]);
    const { logits } = await session.run({
      input_ids: tensor(ids),
      attention_mask: tensor(mask),
      token_type_ids: tensor(new BigInt64Array(ids.length)),
    });
    batch.forEach(({ ids: chunk, score }, index) => {
      score.valence += logits.data[index * 3] * chunk.length;
      score.arousal += logits.data[index * 3 + 1] * chunk.length;
    });
  }
  const mean = (sentences, axis) =>
    sentences.reduce((total, sentence) => total + sentence[axis] / sentence.count, 0) / sentences.length;
  const combined = (axis) =>
    blendTitleScore(mean(bodySentences, axis), titleSentences.length ? mean(titleSentences, axis) : undefined);
  const clamp = (value) => Math.max(-2, Math.min(2, value));
  const valence = clamp((combined("valence") - 3.0911) * 1.5865);
  const arousal = clamp((combined("arousal") - 3.2706) * 1.8126);
  if (!Number.isFinite(valence) || !Number.isFinite(arousal)) throw new Error("Invalid model result");
  const column = [-0.8, 0, 0.8].filter((boundary) => valence >= boundary).length;
  const row = 3 - [-0.4, 0, 0.5].filter((boundary) => arousal >= boundary).length;
  const result = modelResult(Math.hypot(valence, arousal) <= 0.25 ? "neutral" : `vad-${row}-${column}`);
  return { ...result, model_generation: modelGeneration };
}

self.addEventListener("message", ({ data }) => {
  queued = queued.then(async () => {
    try {
      const result = data.prepare ? await prepareModel() : await analyze(data.body ?? data.text, data.title ?? "");
      self.postMessage({ id: data.id, result });
    } catch (error) {
      self.postMessage({ id: data.id, code: error?.code === "model_outdated" ? error.code : undefined });
    }
  });
});
