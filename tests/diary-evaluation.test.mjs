import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readSuite, summarizeEvaluation } from "../evaluation/diary-metrics.mjs";

test("the public eval suite covers every label and exercises diary length limits", () => {
  const fixture = readFileSync(new URL("../evaluation/diary-cases.v1.json", import.meta.url), "utf8");
  const { cases } = readSuite(JSON.parse(fixture));
  const reference = cases.filter(({ group }) => group === "reference");
  const labels = new Set(reference.map(({ expected }) => expected));
  assert.equal(labels.size, 17);
  for (const label of labels) assert.equal(reference.filter(({ expected }) => expected === label).length, 2);
  assert.ok(cases.some(({ text, inScope }) => text.length === 5000 && inScope));
  assert.ok(cases.some(({ text, inScope }) => text.length === 5001 && !inScope));
  assert.throws(
    () =>
      readSuite({
        dataset: "example",
        cases: [{ id: "a", group: "reference", expected: "unknown", text: "測試內容" }],
      }),
    /Invalid evaluation case/,
  );
});

test("evaluation counts failed predictions, computes macro-F1 and scores stress separately", () => {
  const reference = [
    { expected: "neutral", predicted: "neutral" },
    { expected: "vad-0-0", predicted: "vad-0-0" },
    { expected: "vad-1-3", predicted: "neutral" },
    { expected: "vad-1-3", predicted: null, status: "error" },
    { expected: "vad-1-3", predicted: "vad-1-2" },
  ].map((item, index) => ({ ...item, group: "reference", elapsed_ms: [2000, 100, 200, 300, 400][index] }));
  const result = summarizeEvaluation([
    ...reference,
    { group: "negation", expected_valence: "negative", predicted: "vad-0-0" },
    { group: "negation", expected_valence: "negative", predicted: null, status: "unclassified" },
    { group: "mixed", predicted: "neutral" },
    { group: "input_limit", predicted: null, status: "out_of_scope" },
  ]);
  assert.equal(result.reference.accuracy, 2 / 5);
  assert.equal(result.reference.valence_accuracy, 3 / 5);
  assert.ok(Math.abs(result.reference.macro_f1 - 5 / 9) < 1e-12);
  assert.equal(result.reference.coverage, 4 / 5);
  assert.equal(result.reference.majority_baseline, 3 / 5);
  assert.deepEqual(result.reference.confusion["vad-1-3"], { neutral: 1, error: 1, "vad-1-2": 1 });
  assert.equal(result.reference.by_label.neutral.precision, 0.5);
  assert.equal(result.stress_groups.negation.valence_correct, 1);
  assert.equal(result.stress_groups.negation.valence_scored, 2);
  assert.equal(result.stress_groups.mixed.valence_scored, 0);
  assert.equal(result.stress_groups.input_limit.rejected_input, 1);
  assert.deepEqual(result.timing, { first_ms: 2000, warm_samples: 4, warm_p50_ms: 200, warm_p95_ms: 400 });
});
