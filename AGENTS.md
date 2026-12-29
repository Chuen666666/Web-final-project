# Project instructions

This four-person project builds a private diary app for writing entries, analyzing the emotions expressed in them, and reviewing emotion distributions. See [the architecture notes](docs/architecture.md) for the workstreams and interfaces.

## Git workflow

- Develop on a separate branch and open a pull request to `main`. Keep commits focused and preserve teammates’ changes. Coordinate before force-pushing a shared branch.
- Before merging, verify the change, run relevant tests and configured CI checks, resolve conflicts, and describe the change in the PR. Report checks you could not run. Peer review is optional and authors may merge their own verified PRs.
- GitHub Actions runs `Validate changes` on pull requests. `main` requires this check, a pull request, and GitHub's normal mergeability checks. Force pushes and deletion are blocked.
- Open, ready pull requests from repository branches into `main` merge automatically after validation and GitHub's merge requirements pass. Fork pull requests run validation under GitHub's contributor approval settings and are merged by a maintainer.
- After a PR merges, clean up its branch. Verify that the latest remote tip was included in the merge and that no open PR uses the branch as its head or base. Delete the merged branch from this repository's remote, run `git fetch --prune origin`, and remove the matching local branch with `git branch -d` after updating `main`. Apply the same checks when cleaning up older branches. Preserve protected branches, active work, and unmerged commits.

## Development

- Keep collection, preprocessing, training, inference, and the web app modular. Follow the configured Python and Ruff settings and reuse existing code where appropriate.
- Prefer code with few or no comments. Use clear names and structure. Keep short comments when they explain a constraint, a compatibility decision, a non-obvious reason, or a directive used by a tool.
- Use reasonable assumptions for reversible details. Document major decisions and trade-offs. Seek approval for costly, irreversible, production-impacting, or major architecture changes.
- Check source terms and `robots.txt`, rate-limit requests, preserve source attribution and collection timestamps, and respect access controls. Minimize personal data and use fixtures or mocked HTTP in crawler tests.
- Keep authorized research corpora and private user diaries separate. Limit diary access to the owner and explicitly authorized workflows. Use synthetic diary content for tests and recorded demonstrations.
- Use the [training data setup in README.md](README.md#訓練資料) to clone the private data repository as `../WebFinalProject_TrainingData`. Read its [AGENTS.md](https://github.com/Chuen666666/WebFinalProject_TrainingData/blob/main/AGENTS.md) before handling real data. Keep crawler output in its ignored `raw/` directory and put approved, de-identified research batches in versioned `processed/vNNN/` directories. Record the dataset version and commit with each training evaluation.
- `python -m crawler` writes each source to `../WebFinalProject_TrainingData/raw/<source>/<batch>.jsonl` by default, as the data repository's AGENTS.md requires, and stops when that repository is missing. `--batch` defaults to the UTC date, and a new batch skips entries already in that source's earlier batches. Run it from the main repository root. Use `-o` with a path under the ignored `data/` directory for trial runs, and keep trial or test-site output out of training batches. Record every adopted source and its usage basis in `crawler/sources.json`; a source may also list licensed `datasets` (pinned UTF-8 CSV files) instead of pages to crawl. See [crawler/README.md](crawler/README.md).
- Keep daily jobs safe to retry and record which model version produced each prediction. Prevent train/test data leakage and evaluate metrics that fit the chosen task.
- The thesis outline is in [docs/thesis-outline.md](docs/thesis-outline.md). Replace a `【待補】` marker only with a verified result, and keep the described system state in line with the code. The mapping from the 8 corpus labels to the 5 site emotions there is a proposal pending a team decision.
- Present model output as a diary review and discussion aid. Medical diagnosis and treatment remain with the clinician.
- Keep secrets in environment variables and large datasets or model binaries outside Git. Use `.env.example` for shared configuration examples.
- Frontend sign-in uses Firebase Authentication with the Google provider in `diary-chuen666666`. The public Web SDK settings are in `frontend/firebase-config.js`. Follow the deployment guide for authorized domains and test both sign-out and account changes when editing authentication.
- Show the public introduction at the root while Firebase restores the session and whenever a workspace URL is opened without an account. Link to the public guide at `?view=guide` from the introduction and navbar. Use the navbar account button as the sign-in entry point. Use Google provider photos over HTTPS and fall back to the built-in icon when needed.
- The navbar home link uses `frontend/brand-logo.png` with accessible text in the image's alt attribute. The browser-tab icon is `frontend/favicon.png`.
- Require an account before rendering the diary or statistics workspace. Start new accounts empty and keep synthetic fixtures out of the shipped frontend. Send old `?mode=demo` links to the public guide.
- Run `python -m backend.analysis_server` for the loopback-only model preview. It serves the frontend and `POST /api/v1/analysis` from the same origin. Require a verified Firebase ID token, keep text out of responses and request logs, and return only the diary-level Mood Meter label and versions. The plain static preview supports the public pages and leaves analysis disabled. In model mode, surface API failures for retry and keep older results from overwriting an edited diary.
- The live Worker serves the signed-in diary API backed by D1 and the immutable browser-model artifacts. Enforce Firebase ownership in every diary query and bind browser analysis results to the current diary version. The model Web Worker loads assets without sending diary text, and its responses are client-side estimates. Keep the version, SHA-256, release assets, thresholds, and deployment notes in sync.
- Load diary workspace modules after authentication and prepare the browser model in the background. Verify weight digests on cold and warm loads. Only prune older ONNX entries from the dedicated model cache after verifying the active manifest and the loaded weights. Keep history responses paginated and aggregate statistics on the server.
- After saving a diary version, start analysis with body/title weights of 85/15. A blank or untokenizable title gives all weight to the body. Keep existing results until the user reruns them successfully. Record model generation, checkpoint, taxonomy and analysis ID, and increment the generation for changes to model weights or scoring inputs. Filter and paginate older-result IDs by owner for bulk selection.
- Open the diary list and emotion overview by default after sign-in. Put the create form at `?view=new`. Keep unsaved drafts in page memory and clear them on sign-out or account changes. Preserve list filters when users return from an entry or the composer, and focus the history panel after applying a filter. Surface analysis before long entries on narrow screens.
- The production weights come from the pinned public MacBERT checkpoint. Keep preprocessing, experiment scripts, and the [VAD fine-tuning and export workflow](docs/model.md#自行微調與匯出) available. Changing transport compression alone keeps the model version and checksum.
- Keep a single `DIARIES` binding in `wrangler.jsonc`. Check the existing binding before using Wrangler commands that can add a database binding automatically.

## Analyzer tests

- Run `python -m pytest -q tests` from the repository root. pytest collects both unittest documentation checks and the analyzer functions. Keep NumPy in `requirements.txt`. CI installs `requirements-dev.txt` for pytest and Ruff. Keep inference and batch analysis dependencies in `requirements-ml.txt`. Both lists include the base requirements. Check the uv dry run before changing a CUDA environment.
- Keep the default suite independent of Torch, Transformers, model downloads, CUDA and private data. Import VADModel only for type checking in the analyzer and inside the opt-in test fixture. The offline tokenizer counts characters and cannot verify real token boundaries or model quality.
- After changing tokenization or inference, also run the same analyzer tests with `RUN_VAD_MODEL=1` in a model-equipped environment. See [local test commands](README.md#單篇日記分析與測試). Report the two runs separately.

## Local analysis and experiments

- Use [the browser model evaluation](docs/model-evaluation.md) to compare the pinned inference pipeline on fixed cases. Freeze each synthetic suite before scoring it, keep human-labeled holdouts independent of tuning, and evaluate authorized private text on loopback only. Keep the default CI tests free of browsers and model downloads.
- See [model notes](docs/model.md#批次實驗) for the fixed A, B and D paths. Check output collisions before running B. Statistics and research plots currently target A only. Keep predictions and figures in the private repository.
- Treat paragraph IDs as sentence indices. Keep sentence distributions distinct from diary-level API counts. Update the classifier and its boundary tests together. The single-diary plot imports the classification thresholds.
- Keep plotting imports out of the default test path. Matplotlib and Seaborn belong in `requirements-ml.txt`. Keep demos in `examples/`, environment diagnostics in `scripts/`, and benchmarks in `evaluation/`. Run examples as modules from the root. Use synthetic diaries for model demos and never log a private analyzer response. The dataset demo reports aggregate information from the authorized private corpus.
- Check untracked imports and requirements files before committing. A staged analyzer without its calibration, classification or statistics modules will fail in a clean checkout.

## Documentation

- Update the root `README.md` and `AGENTS.md` with every repository change. Record the change and its impact in the README. Use `AGENTS.md` for the project context, decisions, or instructions agents will need when continuing the work.
- Agents may add a directory-level `AGENTS.md` when that part of the project benefits from its own instructions. Its scope covers that directory and its descendants. Read the applicable files from the root down and keep shared rules at the common ancestor.
- Use `README.md` and human-facing docs for setup, usage, and project decisions. Use `AGENTS.md` and linked agent-facing notes for implementation guidance, handoffs, and verification. Link to shared details from both when useful. Mark planned work clearly and record what was verified.
- The README's `期末專案待辦` section is the team's shared task list for the course deliverables (Thesis, Poster, Website, the project workstreams, and the system architecture diagram). Check off items in the same pull request that completes them. The course asks for PHP, MySQL, Ajax, and a self-hosted server; the backend choice is still open for team discussion.
- The course video script is in `docs/video-script.md`. Update affected scenes when the guide, diary flow, analysis, deployment, or UI labels change.
