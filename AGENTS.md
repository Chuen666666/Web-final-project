# Project instructions

This four-person project builds a private diary app for writing entries, analyzing the emotions expressed in them, and reviewing emotion distributions. See [the architecture notes](docs/architecture.md) for the workstreams and interfaces.

## Git workflow

- Develop on a separate branch and open a pull request to `main`. Keep commits focused and preserve teammates’ changes. Coordinate before force-pushing a shared branch.
- Before merging, verify the change, run relevant tests and configured CI checks, resolve conflicts, and describe the change in the PR. Report checks you could not run. Peer review is optional and authors may merge their own verified PRs.
- GitHub Actions runs `Validate changes` on pull requests. `main` requires this check, a pull request, and GitHub's normal mergeability checks. Force pushes and deletion are blocked.
- Open, ready pull requests from repository branches into `main` merge automatically after validation and GitHub's merge requirements pass. Fork pull requests run validation under GitHub's contributor approval settings and are merged by a maintainer.

## Development

- Keep collection, preprocessing, training, inference, and the web app modular. Follow the configured Python and Ruff settings and reuse existing code where appropriate.
- Use reasonable assumptions for reversible details. Document major decisions and trade-offs. Seek approval for costly, irreversible, production-impacting, or major architecture changes.
- Check source terms and `robots.txt`, rate-limit requests, preserve source attribution and collection timestamps, and respect access controls. Minimize personal data and use fixtures or mocked HTTP in crawler tests.
- Keep authorized research corpora and private user diaries separate. Limit diary access to the owner and explicitly authorized workflows. Use synthetic diary content in the public repository, tests, and public previews.
- Use the [training data setup in README.md](README.md#訓練資料) to clone the private data repository as `../WebFinalProject_TrainingData`. Read its [AGENTS.md](https://github.com/Chuen666666/WebFinalProject_TrainingData/blob/main/AGENTS.md) before handling real data. Keep crawler output in its ignored `raw/` directory and put approved, de-identified research batches in versioned `processed/vNNN/` directories. Record the dataset version and commit with each training evaluation.
- Keep daily jobs safe to retry and record which model version produced each prediction. Prevent train/test data leakage and evaluate metrics that fit the chosen task.
- Present model output as a diary review and discussion aid. Medical diagnosis and treatment remain with the clinician.
- Keep secrets in environment variables and large datasets or model binaries outside Git. Use `.env.example` for shared configuration examples.
- Frontend sign-in uses Firebase Authentication with the Google provider in `diary-chuen666666`. The public Web SDK settings are in `frontend/firebase-config.js`. Follow the deployment guide for authorized domains and test both sign-out and account changes when editing authentication.
- The browser-only workspace starts empty for each Google account. Seed synthetic diaries only in the separate `?mode=demo` workspace. Direct demo links must work without initializing Firebase, and diary links and filters must preserve the current mode. Keep the two stores isolated when switching modes.

## Analyzer tests

- Run `python -m pytest -q tests` from the repository root. pytest collects both unittest documentation checks and the analyzer functions. Keep NumPy in `requirements.txt`. CI installs `requirements-dev.txt` for pytest and Ruff. Keep inference and batch analysis dependencies in `requirements-ml.txt`. Both lists include the base requirements. Check the uv dry run before changing a CUDA environment.
- Keep the default suite independent of Torch, Transformers, model downloads, CUDA and private data. Import VADModel only for type checking in the analyzer and inside the opt-in test fixture. The offline tokenizer counts characters and cannot verify real token boundaries or model quality.
- After changing tokenization or inference, also run the same analyzer tests with `RUN_VAD_MODEL=1` in a model-equipped environment. See [local test commands](README.md#單篇日記分析與測試). Report the two runs separately.

## Local analysis and experiments

- See [model notes](docs/model.md#批次實驗) for the fixed A, B and D paths. Check output collisions before running B. Statistics and research plots currently target A only. Keep predictions and figures in the private repository.
- Treat paragraph IDs as sentence indices. Keep sentence distributions distinct from diary-level API counts. Update the classifier and its boundary tests together. The single-diary plot imports the classification thresholds.
- Keep plotting imports out of the default test path. Matplotlib and Seaborn belong in `requirements-ml.txt`. Keep demos in `examples/`, environment diagnostics in `scripts/`, and benchmarks in `evaluation/`. Run examples as modules from the root. Use synthetic diaries for model demos and never log a private analyzer response. The dataset demo reports aggregate information from the authorized private corpus.
- Check untracked imports and requirements files before committing. A staged analyzer without its calibration, classification or statistics modules will fail in a clean checkout.

## Documentation

- Update the root `README.md` and `AGENTS.md` with every repository change. Record the change and its impact in the README. Use `AGENTS.md` for the project context, decisions, or instructions agents will need when continuing the work.
- Agents may add a directory-level `AGENTS.md` when that part of the project benefits from its own instructions. Its scope covers that directory and its descendants. Read the applicable files from the root down and keep shared rules at the common ancestor.
- Use `README.md` and human-facing docs for setup, usage, and project decisions. Use `AGENTS.md` and linked agent-facing notes for implementation guidance, handoffs, and verification. Link to shared details from both when useful. Mark planned work clearly and record what was verified.
