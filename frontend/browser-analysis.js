let worker;
let preparation;
const requests = new Map();

function resetWorker() {
  worker.terminate();
  worker = undefined;
  preparation = undefined;
  for (const finish of requests.values()) finish(null);
}

function modelRequest(request) {
  if (!worker) {
    worker = new Worker(new URL("./model-worker.js", import.meta.url), { type: "module" });
    worker.addEventListener("message", ({ data }) => {
      const finish = requests.get(data.id);
      if (finish) finish(data.result, data.code);
    });
    const instance = worker;
    worker.addEventListener("error", () => {
      if (worker === instance) resetWorker();
    });
  }
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const finish = (result, code) => {
      clearTimeout(timeout);
      requests.delete(id);
      if (result) resolve(result);
      else {
        const message =
          code === "model_outdated" ? "已發布新版模型，請重新整理頁面。" : "無法在此裝置完成分析。請確認連線後再試。";
        reject(Object.assign(new Error(message), { code }));
      }
    };
    const timeout = setTimeout(resetWorker, 300_000);
    requests.set(id, finish);
    worker.postMessage({ id, ...request });
  });
}

export function preloadBrowserModel() {
  if (!preparation) {
    const job = modelRequest({ prepare: true }).finally(() => {
      if (preparation === job) preparation = undefined;
    });
    preparation = job;
  }
  return preparation;
}

export function analyzeInBrowser(body, title = "") {
  return modelRequest({ body, title });
}
