import { modelResult } from "../frontend/model-metadata.js";

const maxDiaryLength = 5000;
const orientations = new Set(["positive", "negative", "neutral"]);
const identifier = /^[a-z0-9][a-z0-9_-]*$/i;

export function valenceOf(id) {
  if (id === "neutral") return "neutral";
  return typeof id === "string" && modelResult(id) ? (Number(id.at(-1)) >= 2 ? "positive" : "negative") : null;
}

export function readSuite(suite) {
  if (
    typeof suite?.dataset !== "string" ||
    !identifier.test(suite.dataset) ||
    !Array.isArray(suite.cases) ||
    !suite.cases.length
  ) {
    throw new Error("Expected a dataset ID and a non-empty cases array");
  }
  const ids = new Set();
  const cases = suite.cases.map((item, index) => {
    const { id, group, text, expected, expected_valence: expectedValence, length } = item ?? {};
    const badLength =
      length !== undefined && (!Number.isInteger(length) || length < 1 || length > maxDiaryLength + 1 || !text?.length);
    if (
      typeof id !== "string" ||
      !identifier.test(id) ||
      ids.has(id) ||
      typeof group !== "string" ||
      !identifier.test(group) ||
      typeof text !== "string" ||
      badLength ||
      (group === "reference" && !valenceOf(expected)) ||
      (group !== "reference" && expected !== undefined) ||
      (expectedValence !== undefined && (group === "reference" || !orientations.has(expectedValence)))
    ) {
      throw new Error(`Invalid evaluation case at position ${index + 1}`);
    }
    ids.add(id);
    const content = length === undefined ? text : text.repeat(Math.ceil(length / text.length)).slice(0, length);
    const inScope = Boolean(content.trim()) && content.length <= maxDiaryLength;
    if (!inScope && (group !== "input_limit" || expectedValence)) {
      throw new Error(`Input outside the diary form limits at position ${index + 1}`);
    }
    return { id, group, text: content, expected, expectedValence, inScope };
  });
  if (!cases.some(({ group }) => group === "reference")) throw new Error("No reference cases to score");
  return { dataset: suite.dataset, cases };
}

function referenceMetrics(results) {
  const labels = [...new Set(results.map(({ expected }) => expected))].sort();
  const byLabel = {};
  const confusion = Object.fromEntries(labels.map((label) => [label, {}]));
  for (const sample of results) {
    const row = confusion[sample.expected];
    const prediction = sample.predicted ?? sample.status;
    row[prediction] = (row[prediction] ?? 0) + 1;
  }
  for (const label of labels) {
    const tp = confusion[label][label] ?? 0;
    const support = results.filter(({ expected }) => expected === label).length;
    const predicted = results.filter((sample) => sample.predicted === label).length;
    byLabel[label] = {
      support,
      predicted,
      precision: predicted ? tp / predicted : 0,
      recall: tp / support,
      f1: (2 * tp) / (support + predicted),
    };
  }
  const correct = results.filter(({ expected, predicted }) => expected === predicted).length;
  const valenceCorrect = results.filter(
    ({ expected, predicted }) => valenceOf(expected) === valenceOf(predicted),
  ).length;
  const classified = results.filter(({ predicted }) => predicted).length;
  const classes = Object.values(byLabel);
  return {
    total: results.length,
    correct,
    accuracy: correct / results.length,
    macro_f1: classes.reduce((sum, { f1 }) => sum + f1, 0) / classes.length,
    valence_correct: valenceCorrect,
    valence_accuracy: valenceCorrect / results.length,
    coverage: classified / results.length,
    majority_baseline: Math.max(...classes.map(({ support }) => support)) / results.length,
    by_label: byLabel,
    confusion,
  };
}

export function summarizeEvaluation(results) {
  const reference = results.filter(({ group }) => group === "reference");
  const stress = results.filter(({ group }) => group !== "reference");
  const groups = [...new Set(stress.map(({ group }) => group))];
  const stressGroups = Object.fromEntries(
    groups.map((group) => {
      const entries = stress.filter((entry) => entry.group === group);
      const scored = entries.filter(({ expected_valence }) => expected_valence);
      return [
        group,
        {
          cases: entries.length,
          classified: entries.filter(({ predicted }) => predicted).length,
          errors: entries.filter(({ status }) => status === "error").length,
          rejected_input: entries.filter(({ status }) => status === "out_of_scope").length,
          valence_scored: scored.length,
          valence_correct: scored.filter(({ expected_valence, predicted }) => valenceOf(predicted) === expected_valence)
            .length,
        },
      ];
    }),
  );
  const [first, ...rest] = results.filter(({ elapsed_ms }) => Number.isFinite(elapsed_ms));
  const warm = rest.map(({ elapsed_ms }) => elapsed_ms).sort((a, b) => a - b);
  const quantile = (p) => (warm.length ? warm[Math.ceil(warm.length * p) - 1] : null);
  return {
    reference: referenceMetrics(reference),
    stress_groups: stressGroups,
    timing: {
      first_ms: first?.elapsed_ms ?? null,
      warm_samples: warm.length,
      warm_p50_ms: quantile(0.5),
      warm_p95_ms: quantile(0.95),
    },
  };
}
