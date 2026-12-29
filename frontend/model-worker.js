import { modelAssets, modelResult, modelSha256 } from "./model-metadata.js";

const sentencePattern = /[^。！？!?；;]*[。！？!?；;]+[」』”’）)]*|[^。！？!?；;]+/g;
const chunkSize = 254;
const batchSize = 8;
let model;
let queued = Promise.resolve();

async function fetchFile(name) {
  const response = await fetch(modelAssets + name);
  if (!response.ok) throw new Error("Model download failed");
  return response;
}

async function loadWeights() {
  const name = "vad-macbert-q8.onnx";
  const url = new URL(modelAssets + name, self.location.origin).href;
  const cache = await self.caches?.open("diary-model-weights").catch(() => null);
  const saved = await cache?.match(url).catch(() => null);
  const response = saved ?? (await fetchFile(name));
  const writing = saved ? undefined : cache?.put(url, response.clone()).catch(() => {});
  const weights = await response.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", weights);
  const checksum = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  await writing;
  if (checksum !== modelSha256) {
    await cache?.delete(url).catch(() => {});
    throw new Error("Model checksum did not match");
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

async function analyze(text) {
  model ??= loadModel().catch((error) => {
    model = undefined;
    throw error;
  });
  const { session, ort, tokenizer } = await model;
  const normalized = text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]*\n[ \t\n]*/g, "\n")
    .replace(/([a-zA-Z0-9])\n(?=[a-zA-Z0-9])/g, "$1 ")
    .replaceAll("\n", "")
    .trim();
  const sentences = [];
  const chunks = [];
  for (const sentence of normalized.match(sentencePattern) ?? []) {
    const ids = tokenizer.encode(sentence, { add_special_tokens: false }).ids;
    if (!ids.length) continue;
    const score = { count: ids.length, valence: 0, arousal: 0 };
    sentences.push(score);
    for (let offset = 0; offset < ids.length; offset += chunkSize) {
      chunks.push({ ids: ids.slice(offset, offset + chunkSize), score });
    }
  }
  if (!sentences.length) throw new Error("No tokens to analyze");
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
  const mean = (axis) =>
    sentences.reduce((total, sentence) => total + sentence[axis] / sentence.count, 0) / sentences.length;
  const clamp = (value) => Math.max(-2, Math.min(2, value));
  const valence = clamp((mean("valence") - 3.0911) * 1.5865);
  const arousal = clamp((mean("arousal") - 3.2706) * 1.8126);
  if (!Number.isFinite(valence) || !Number.isFinite(arousal)) throw new Error("Invalid model result");
  const column = [-0.8, 0, 0.8].filter((boundary) => valence >= boundary).length;
  const row = 3 - [-0.4, 0, 0.5].filter((boundary) => arousal >= boundary).length;
  return modelResult(Math.hypot(valence, arousal) <= 0.25 ? "neutral" : `vad-${row}-${column}`);
}

self.addEventListener("message", ({ data }) => {
  queued = queued.then(async () => {
    try {
      self.postMessage({ id: data.id, result: await analyze(data.text) });
    } catch {
      self.postMessage({ id: data.id, failed: true });
    }
  });
});
