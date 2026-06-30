# hub

Single-terminal **capture -> classify -> route** for many parallel projects, as a
Claude Code plugin. Type a thought; hub parses `@path` / `#themes`, checks
scope, and routes it to the right project — or parks it as an idea.
**Markdown is the source of truth**; gbrain is an optional local recall index.

## Install

hub is a Claude Code plugin. For local use / development:

```bash
claude --plugin-dir /path/to/hub
```

A marketplace install will come later. While the plugin is active, the `hub`
command is on your PATH.

**Prerequisite:** [bun](https://bun.sh).

## Data model — three homes

| Home | Default (override) | Holds |
|------|--------------------|-------|
| Knowledge base | `~/.hub` (`HUB_ROOT` -> `~/.config/hub/config.json` -> default) | `registry.md inbox.md themes.md relations.md notes/ ideas/` |
| Config | `~/.config/hub/config.json` | `data_home`, gbrain settings |
| State / cache | `${CLAUDE_PLUGIN_DATA}` -> `~/.cache/hub` | gate token, gbrain index |

Your knowledge base is plain Markdown you own and can read without the tool.
The plugin code never stores your data.

## Usage

- **`/inbox`** — capture, classify, and route a thought (or drain the queue).
- **`/recall`** — query across all projects via gbrain.
- **`hub` CLI** — `hub capture "<thought>"`, `hub inbox --pending`,
  `hub route "<line>"`, `hub suggest "<text>"`, `hub idea-new …`,
  `hub validate-registry`, `hub gate-confirm-project|relation`.

Creating a new project/relation is gated: writes to `registry.md` /
`relations.md` require `hub gate-confirm-*` first (enforced by a PreToolUse hook).

## Tests

```bash
bun test
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Validate the plugin with
`claude plugin validate .`.

## License

[MIT](LICENSE) © 2026 CuberHuber
