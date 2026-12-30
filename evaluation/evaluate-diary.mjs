import { createHash } from "node:crypto";
import { once } from "node:events";
import { createReadStream } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  emotionIds,
  modelAssets,
  modelGeneration,
  modelHeadFile,
  modelHeadSha256,
  modelSha256,
  modelVersion,
  modelWeightFile,
  moods,
  scoreWinner,
  taxonomyVersion,
} from "../frontend/model-metadata.js";
import { readSuite, summarizeEvaluation, valenceOf } from "./diary-metrics.mjs";

const publicOrigin = "https://final.chuen666666.com";
const builtInSuite = new URL("./diary-cases.v1.json", import.meta.url);
const assetTypes = {
  [modelWeightFile]: "application/octet-stream",
  [modelHeadFile]: "application/json",
  "ort.wasm.min.mjs": "text/javascript",
  "ort-wasm-simd-threaded.mjs": "text/javascript",
  "ort-wasm-simd-threaded.wasm": "application/wasm",
  "tokenizers.min.mjs": "text/javascript",
  "tokenizer.json": "application/json",
  "tokenizer_config.json": "application/json",
};

async function serveLocalModel(directory) {
  const files = new Map();
  for (const name of ["browser-analysis.js", "model-worker.js", "model-metadata.js", "context-classification.js"]) {
    const path = new URL(`../frontend/${name}`, import.meta.url);
    files.set("/" + name, {
      path,
      headers: { "Content-Type": "text/javascript" },
    });
  }
  for (const [name, type] of Object.entries(assetTypes)) {
    const rawPath = resolve(directory, name);
    const packedPath = rawPath + ".gz";
    const packed = /\.(onnx|wasm)$/.test(name) && (await stat(packedPath).catch(() => null))?.isFile();
    const path = packed ? packedPath : rawPath;
    if (!(await stat(path).catch(() => null))?.isFile()) throw new Error(`Missing model asset: ${name}`);
    const headers = {
      "Content-Type": type,
      ...(packed ? { "Content-Encoding": "gzip" } : {}),
    };
    files.set(modelAssets + name, { path, headers });
  }
  const server = createServer((request, response) => {
    if (request.url === "/models/manifest.json") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          assets: modelAssets,
          generation: modelGeneration,
          sha256: modelSha256,
          head_sha256: modelHeadSha256,
        }),
      );
      return;
    }
    if (request.url === "/") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end("<!doctype html><html><title>Diary model evaluation</title></html>");
      return;
    }
    const asset = files.get(request.url);
    if (request.method !== "GET" || !asset) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, asset.headers);
    createReadStream(asset.path)
      .on("error", () => response.destroy())
      .pipe(response);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server;
}

async function run(page, initialOrigin, cases) {
  const response = await page.goto(initialOrigin, {
    waitUntil: "domcontentloaded",
  });
  if (!response?.ok()) throw new Error("The evaluation origin did not load");
  const metadata = await page.evaluate(async () => {
    const { modelVersion, modelSha256, modelHeadSha256, taxonomyVersion } = await import("/model-metadata.js");
    return { modelVersion, modelSha256, modelHeadSha256, taxonomyVersion };
  });
  if (
    metadata.modelVersion !== modelVersion ||
    metadata.modelSha256 !== modelSha256 ||
    metadata.modelHeadSha256 !== modelHeadSha256 ||
    metadata.taxonomyVersion !== taxonomyVersion
  ) {
    throw new Error("Origin model does not match this checkout");
  }

  const first = cases.find(({ group }) => group === "reference");
  const results = [];
  for (const sample of [first, ...cases.filter((candidate) => candidate !== first)]) {
    const item = {
      id: sample.id,
      group: sample.group,
      length: sample.text.length,
      expected: sample.expected,
      expected_valence: sample.expectedValence,
    };
    if (!sample.inScope) {
      results.push({ ...item, predicted: null, status: "out_of_scope" });
      continue;
    }
    const measured = await page.evaluate(async (text) => {
      const { analyzeInBrowser } = await import("/browser-analysis.js");
      const start = performance.now();
      try {
        const result = await analyzeInBrowser(text);
        return { result, elapsed_ms: Math.round(performance.now() - start) };
      } catch {
        return {
          result: null,
          elapsed_ms: Math.round(performance.now() - start),
        };
      }
    }, sample.text);
    const result = measured.result;
    if (sample === first && !result)
      throw new Error("Model failed on the first reference case. Verify the assets and browser.");
    if (result && (result.model_version !== modelVersion || result.taxonomy_version !== taxonomyVersion)) {
      throw new Error("The model or taxonomy changed during the run");
    }
    const predicted =
      result && scoreWinner(result.emotion_scores) === result.emotion_id && valenceOf(result.emotion_id)
        ? result.emotion_id
        : null;
    const status = predicted ? "classified" : result?.emotion_id === null ? "unclassified" : "error";
    results.push({
      ...item,
      predicted,
      status,
      elapsed_ms: measured.elapsed_ms,
      emotion_scores: result?.emotion_scores,
    });
  }
  return results;
}

async function main() {
  const { values: options } = parseArgs({
    options: {
      assets: { type: "string" },
      cases: { type: "string" },
      origin: { type: "string" },
      output: { type: "string" },
      "browser-executable": { type: "string" },
      help: { type: "boolean" },
    },
  });
  if (options.help) {
    console.log("node evaluation/evaluate-diary.mjs [--assets DIR] [--cases JSON] [--origin URL] [--output JSON]");
    console.log("Use --assets for loopback evaluation. Custom case files require --assets.");
    return;
  }
  if ((options.cases && !options.assets) || (options.assets && options.origin)) {
    throw new Error("Use --assets for custom cases. Choose either --assets or --origin.");
  }
  const source = await readFile(options.cases ?? builtInSuite);
  const { dataset, cases } = readSuite(JSON.parse(source.toString("utf8").replace(/^\uFEFF/, "")));
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({
    executablePath: options["browser-executable"],
  });
  let server;
  try {
    if (options.assets) server = await serveLocalModel(options.assets);
    const origin = server
      ? `http://127.0.0.1:${server.address().port}`
      : new URL(options.origin ?? publicOrigin).origin;
    const results = await run(await browser.newPage(), origin, cases);
    const report = {
      dataset,
      dataset_sha256: createHash("sha256").update(source).digest("hex"),
      model_version: modelVersion,
      model_sha256: modelSha256,
      model_head_sha256: modelHeadSha256,
      score_order: emotionIds,
      taxonomy_version: taxonomyVersion,
      labels: Object.fromEntries([
        ["neutral", "中性"],
        ...moods.flatMap((row, rowIndex) => row.map((label, column) => [`vad-${rowIndex}-${column}`, label])),
      ]),
      run_at: new Date().toISOString(),
      runtime: `Chromium ${browser.version()}`,
      execution: server ? "loopback" : origin,
      ...summarizeEvaluation(results),
      results,
    };
    const json = JSON.stringify(report, null, 2) + "\n";
    if (options.output) {
      await mkdir(dirname(resolve(options.output)), { recursive: true });
      await writeFile(options.output, json, { flag: "wx" });
      console.log(`Wrote ${options.output}`);
    } else {
      process.stdout.write(json);
    }
  } finally {
    await browser.close();
    server?.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
