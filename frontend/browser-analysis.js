let worker;
const requests = new Map();

function resetWorker() {
  worker.terminate();
  worker = undefined;
  for (const finish of requests.values()) finish(null);
}

export function analyzeInBrowser(text) {
  if (!worker) {
    worker = new Worker(new URL("./model-worker.js", import.meta.url), { type: "module" });
    worker.addEventListener("message", ({ data }) => {
      const finish = requests.get(data.id);
      if (finish) finish(data.failed ? null : data.result);
    });
    worker.addEventListener("error", resetWorker);
  }
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const finish = (result) => {
      clearTimeout(timeout);
      requests.delete(id);
      if (result) resolve(result);
      else reject(new Error("無法在此裝置完成分析。請確認連線後再試。"));
    };
    const timeout = setTimeout(resetWorker, 300_000);
    requests.set(id, finish);
    worker.postMessage({ id, text });
  });
}
