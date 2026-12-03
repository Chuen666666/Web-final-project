# Project instructions

This four-person project plans to collect and classify articles for search and reading in a web app. See [the architecture notes](docs/architecture.md) for current implementation and open decisions.

## Git workflow

- Develop on a separate branch and open a pull request to `main`. Keep commits focused and preserve teammates’ changes. Coordinate before force-pushing a shared branch.
- Before merging, verify the change, run relevant tests and configured CI checks, resolve conflicts, and describe the change in the PR. Report checks you could not run. Peer review is optional and authors may merge their own verified PRs.
- GitHub Actions runs `Validate changes` on pull requests. `main` requires this check, a pull request, and GitHub's normal mergeability checks. Force pushes and deletion are blocked.
- Open, ready pull requests from repository branches into `main` merge automatically after validation and GitHub's merge requirements pass. Fork pull requests run validation under GitHub's contributor approval settings and are merged by a maintainer.

## Development

- Keep collection, preprocessing, training, inference, and the web app modular. Follow the configured Python and Ruff settings and reuse existing code where appropriate.
- Use reasonable assumptions for reversible details. Document major decisions and trade-offs. Seek approval for costly, irreversible, production-impacting, or major architecture changes.
- Check source terms and `robots.txt`, rate-limit requests, preserve source attribution and collection timestamps, and respect access controls. Minimize personal data and use fixtures or mocked HTTP in crawler tests.
- Keep daily jobs safe to retry and record which model version produced each prediction. Prevent train/test data leakage and evaluate metrics that fit the chosen task.
- Keep secrets in environment variables and large datasets or model binaries outside Git. Use `.env.example` for shared configuration examples.
- Update the README, design docs, or this file when corresponding behavior or decisions change. Record planned work as planned and report what you verified.
