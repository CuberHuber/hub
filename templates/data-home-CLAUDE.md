# Hub data home

This directory is your hub knowledge base (the source of truth). Type a thought in a session opened here and it is treated as an inbox capture: the `/inbox` skill parses `@path`/`#themes`/`#idea`, checks scope, routes it, or parks it as an idea.

- `registry.md` projects · `inbox.md` raw captures · `themes.md` theme links · `relations.md` typed edges · `notes/<project>/…` routed notes · `ideas/<slug>.md` incubating ideas.
- `registry.md` / `relations.md` are gated: a new entity needs `hub gate-confirm-project|relation` first.
- The hub plugin code lives elsewhere (installed plugin); this directory holds only your data.
