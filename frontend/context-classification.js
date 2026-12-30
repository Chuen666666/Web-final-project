import { blendTitleScore, emotionIds, modelGeneration, modelResult, scoreWinner } from "./model-metadata.js";

const sentencePattern = /[^。！？!?；;]*[。！？!?；;]+[」』”’）)]*|[^。！？!?；;]+/g;
const chunkSize = 254;

export function tokenizeArticle(text, tokenizer) {
  const normalized = text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]*\n[ \t\n]*/g, "\n")
    .replace(/([a-zA-Z0-9])\n(?=[a-zA-Z0-9])/g, "$1 ")
    .replaceAll("\n", "")
    .trim();
  const encode = (part) => tokenizer.encode(part, { add_special_tokens: false }).ids;
  const full = encode(normalized);
  if (full.length <= chunkSize) return full.length ? [full] : [];

  const chunks = [];
  let pending = "";
  for (const sentence of normalized.match(sentencePattern) ?? []) {
    if (encode(pending + sentence).length <= chunkSize) {
      pending += sentence;
      continue;
    }
    if (pending) chunks.push(encode(pending));
    const ids = encode(sentence);
    if (ids.length <= chunkSize) {
      pending = sentence;
    } else {
      for (let offset = 0; offset < ids.length; offset += chunkSize) chunks.push(ids.slice(offset, offset + chunkSize));
      pending = "";
    }
  }
  if (pending) chunks.push(encode(pending));
  return chunks.filter((chunk) => chunk.length);
}

export async function classifyChunks(chunks, profile, encode, batchSize) {
  const { center, weights, labels } = profile;
  if (JSON.stringify(labels) !== JSON.stringify(emotionIds)) throw new Error("Model label order did not match");
  const width = center[0].length;
  const features = new Float64Array(center.length * width);
  let tokenCount = 0;
  for (let offset = 0; offset < chunks.length; offset += batchSize) {
    const batch = chunks.slice(offset, offset + batchSize);
    const sums = await encode(batch);
    if (sums.length !== batch.length * features.length) throw new Error("Invalid encoder output");
    batch.forEach((chunk, index) => {
      tokenCount += chunk.length;
      for (let i = 0; i < features.length; i++) features[i] += sums[index * features.length + i];
    });
  }
  const logits = emotionIds.map(() => 0);
  for (let layer = 0; layer < center.length; layer++) {
    const start = layer * width;
    for (let i = 0; i < width; i++) features[start + i] = features[start + i] / tokenCount - center[layer][i];
    const norm = Math.max(1e-8, Math.hypot(...features.subarray(start, start + width)));
    for (let i = 0; i < width; i++) {
      const feature = features[start + i] / norm;
      for (let label = 0; label < logits.length; label++) {
        logits[label] += feature * weights[(start + i) * logits.length + label];
      }
    }
  }
  const max = Math.max(...logits);
  const exponents = logits.map((logit) => Math.exp(logit - max));
  const total = exponents.reduce((sum, value) => sum + value, 0);
  return exponents.map((value) => value / total);
}

export function combinePredictions(body, title) {
  const scores = body.map((score, index) => blendTitleScore(score, title?.[index]));
  const result = modelResult(scoreWinner(scores));
  if (!result) throw new Error("Invalid model result");
  return {
    ...result,
    model_generation: modelGeneration,
    emotion_scores: scores,
  };
}
