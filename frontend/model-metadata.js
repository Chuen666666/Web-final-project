export const checkpoint = "Pectics/vad-macbert";
export const revision = "c795015de67012674fdadf8ef219bbd679e95b37";
export const modelVersion = checkpoint + "@" + revision + ":onnx-q8";
export const modelGeneration = 2;
export const taxonomyVersion = "mood-meter-1";
export const modelAssets = "/models/vad-browser-q8-2/";
export const modelSha256 = "c65136eb3a5709d9c23d1c69f8d87ef996c1f0acd8d299f81b9ca13baf164d1b";
export const modelWeightFile = "vad-macbert-q8.onnx";
export const modelCacheName = "diary-model-weights";
export const moods = [
  ["憤怒", "焦慮", "驚喜", "興奮"],
  ["煩躁", "緊張", "愉快", "開心"],
  ["悲傷", "失落", "平靜", "滿足"],
  ["沮喪", "疲倦", "放鬆", "安心"],
];

export function modelResult(id) {
  const coordinate = /^vad-([0-3])-([0-3])$/.exec(id);
  const label = id === "neutral" ? "中性" : coordinate && moods[coordinate[1]][coordinate[2]];
  return label
    ? { emotion_id: id, emotion_name: label, model_version: modelVersion, taxonomy_version: taxonomyVersion }
    : null;
}

export function blendTitleScore(body, title) {
  return title === undefined ? body : body * 0.85 + title * 0.15;
}

export function olderAnalysis(analysis) {
  return analysis.status === "succeeded" && (analysis.model_generation ?? 1) < modelGeneration;
}
