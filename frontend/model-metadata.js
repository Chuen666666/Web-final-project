export const modelVersion = "v002-va-5e-6:81fe4b579eee:context-v2:ea8a7c0eff0f:onnx-q8";
export const modelGeneration = 3;
export const taxonomyVersion = "mood-meter-1";
export const modelAssets = "/models/macbert-context-v2-browser-q8-1/";
export const modelSha256 = "87930b76d5d1776e6ce5a2e779e5f0799d24dc2171574e04a80e55c1137c0493";
export const modelHeadSha256 = "71c5e839a93679ea11eb7dccaeb9b12df06517fd148369242c00ff9ba37bce61";
export const modelWeightFile = "macbert-context-v2-q8.onnx";
export const modelHeadFile = "mood-context-v2.json";
export const modelCacheName = "diary-model-weights";
export const moods = [
  ["憤怒", "焦慮", "驚喜", "興奮"],
  ["煩躁", "緊張", "愉快", "開心"],
  ["悲傷", "失落", "平靜", "滿足"],
  ["沮喪", "疲倦", "放鬆", "安心"],
];
export const emotionIds = [...moods.flatMap((row, y) => row.map((_, x) => `vad-${y}-${x}`)), "neutral"];

export function scoreWinner(scores) {
  if (
    !Array.isArray(scores) ||
    scores.length !== emotionIds.length ||
    scores.some((score) => !Number.isFinite(score) || score < 0 || score > 1) ||
    Math.abs(scores.reduce((total, score) => total + score, 0) - 1) > 0.001
  )
    return null;
  return emotionIds[scores.indexOf(Math.max(...scores))];
}

export function modelResult(id) {
  const coordinate = /^vad-([0-3])-([0-3])$/.exec(id);
  const label = id === "neutral" ? "中性" : coordinate && moods[coordinate[1]][coordinate[2]];
  return label
    ? {
        emotion_id: id,
        emotion_name: label,
        model_version: modelVersion,
        taxonomy_version: taxonomyVersion,
      }
    : null;
}

export function blendTitleScore(body, title) {
  return title === undefined ? body : body * 0.85 + title * 0.15;
}

export function olderAnalysis(analysis) {
  return analysis.status === "succeeded" && (analysis.model_generation ?? 1) < modelGeneration;
}
