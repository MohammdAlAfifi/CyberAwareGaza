# Local remediation review

Start with [REPORT.md](REPORT.md), then [DEPLOYMENT.md](DEPLOYMENT.md), [BACKUP.md](BACKUP.md), [DECISIONS.md](DECISIONS.md), and [DEPENDENCIES.md](DEPENDENCIES.md).

Original audit evidence is unchanged. This directory contains new evidence and review-only SQL. Do not execute SQL on production or switch production credentials without the later reviewed transition. Reproduction scripts depend on the guarded synthetic target in ignored tmp; never substitute remote .env.local credentials. Evidence authors should be run in a fresh timestamped copy to avoid overwriting results.
