# pi-lsp-advanced

Language Server Protocol tools for [Pi](https://github.com/earendil-works/pi) that stay out of your startup path.

Most LSP extensions import their whole client stack at load time. This one registers its tool surface immediately and only imports the engine (Effect, JSON-RPC client, server registry) on the **first real LSP call**. In a typical setup that cuts Pi startup cost from ~0.8 s to ~0.06 s for this extension.

It also refuses workspace edits that fall outside the current workspace, so a misbehaving language server cannot rewrite files elsewhere on disk.

## Features

- **16 operations**: definitions, references, hover/type info, document symbols, workspace symbols, implementation, call hierarchy (incoming/outgoing), diagnostics, rename, formatting, code actions, organize imports, status.
- **18 built-in servers**: TypeScript/JavaScript, ESLint, JSON, CSS, HTML, Pyright, rust-analyzer, gopls, bash-language-server, Vue, Svelte, Astro, Tailwind CSS, clangd, Lua, Terraform, Dockerfile, YAML.
- **Lazy at two levels**: the extension module is lazy, and language servers spawn only when a matching file is queried.
- **Approval + memory**: each server asks once per repository; decisions are stored in `lsp-permissions.json`.
- **Workspace-bound writes**: rename/format/code actions are validated against the session cwd and Git root before anything is written.
- **Output limits**: results and diagnostics are capped, then passed through Pi's standard truncation.

## Install

```bash
pi install git:github.com/luoruihuan/pi-lsp-advanced
# or, once published:
pi install npm:pi-lsp-advanced
```

Restart Pi, then run:

```text
/lsp-status
```

You need the language servers themselves on `PATH` (or in the project's `node_modules/.bin`). This extension never downloads them.

```bash
npm install -D typescript typescript-language-server
npm install -D vscode-langservers-extracted eslint
npm install -D pyright
go install golang.org/x/tools/gopls@latest
```

## Usage

The model calls the `lsp` tool:

```json
{ "operation": "definition", "filePath": "src/index.ts", "line": 42, "character": 13 }
```

`line` and `character` are 1-based; `character` is a UTF-16 offset.

Mutating operations require interactive approval:

```json
{ "operation": "rename", "filePath": "src/index.ts", "line": 42, "character": 13, "newName": "renamed" }
```

## Commands

| Command | Purpose |
| --- | --- |
| `/lsp-status` | Show available servers and running clients |
| `/lsp-permissions` | Show stored spawn permissions for this repo |
| `/lsp-allow <server>` | Allow spawning a server here |
| `/lsp-deny <server>` | Deny spawning a server here |
| `/lsp-reset <server\|all>` | Clear stored permissions |
| `/lsp-restart <server\|all>` | Restart clients |

## Configuration

Optional file at `~/.pi/agent/lsp.json`:

```json
{
  "autoAuthorize": false,
  "servers": {
    "eslint": { "disabled": true },
    "custom": {
      "command": ["my-lsp", "--stdio"],
      "extensions": [".foo"],
      "rootMarkers": ["foo.toml", ".git"],
      "capabilities": { "navigation": true, "diagnostics": true }
    }
  }
}
```

`autoAuthorize: true` skips spawn **and** mutation prompts. Only enable it in environments where every configured server is trusted.

## Security model

- Servers are spawned from `PATH`, the project's `node_modules/.bin`, or an explicit absolute path. Environment variables of the Pi process are inherited.
- Spawn permission is stored per canonical Git root in `~/.pi/agent/lsp-permissions.json`.
- Workspace edits are applied only after resolving each target with `realpath` and checking it is inside the session cwd or the Git root. Otherwise the whole operation fails before any write.
- Only `file://` text edits are supported; file create/rename/delete resource operations are rejected.

## Known limitations

- **Cold-start navigation can be shallow for cross-file symbols.** Right after a language server starts, TypeScript's server may resolve a definition to the import statement until its project finishes loading. Reading or editing the target file first (Pi does this automatically for files the agent touched) avoids it.
- Only `file://` text edits are applied; file create/rename/delete operations are rejected.
- Servers must be installed separately; this extension never downloads them.

## Development

```bash
npm install
npm run check      # tsc --noEmit
npm test           # unit tests (node:test)
npm run verify     # tool registers lazily; engine loads on first call
npm run smoke      # end-to-end: spawns typescript-language-server on a temp project
npm run bench      # Pi startup benchmark
```

## Attribution

The LSP client architecture is adapted from [opencode](https://github.com/anomalyco/opencode) (MIT). See [NOTICE](./NOTICE).

## License

MIT
