# Security Policy

## Model
hub is **local-first**. The plugin code makes no network calls; gbrain is an
optional, local read-index. Your data lives in the data home (`~/.hub` by
default) — plain Markdown you own. hub handles no secrets or credentials.

A `PreToolUse` hook (`creation-gate`) blocks unconfirmed writes to
`registry.md` / `relations.md` in the data home.

## Supported versions
The latest `1.x` release.

## Reporting a vulnerability
Open a private GitHub Security Advisory on the repository. For non-sensitive
issues, a regular GitHub issue is fine.
