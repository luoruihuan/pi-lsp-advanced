# pi-lsp-advanced

[中文说明](./README.md) · English

A focused Language Server Protocol extension for [Pi](https://github.com/earendil-works/pi): semantic navigation, diagnostics, refactoring, and formatting without turning every Pi launch into an IDE boot.

## Why this extension?

Pi extensions are normally imported before the TUI appears. A heavy LSP dependency graph can therefore make every session slower, even when no semantic code query is needed.

`pi-lsp-advanced` separates the lightweight tool surface from the heavy LSP engine:

```text
Pi starts → register the lsp tool and commands
First real LSP call → dynamically load the engine
Matching query → start/reuse the language server
```

On the author's Pi 1.9.0/macOS setup, the extension module import fell from roughly **775–811 ms to 55–85 ms** after lazy loading. Your result will vary with Node, filesystem cache, Pi version, and installed dependencies; run `npm run bench` to measure locally.

## Features

- **15 operations**: definition, references, hover, document symbols, workspace symbols, implementation, call hierarchy, incoming/outgoing calls, diagnostics, rename, code actions, formatting, organize imports, and status.
- **18 built-in server definitions**: TypeScript/JavaScript, ESLint, JSON, CSS, HTML, Pyright, rust-analyzer, gopls, Bash, Vue, Svelte, Astro, Tailwind CSS, clangd, Lua, Terraform, Dockerfile, and YAML.
- **Two-level lazy behavior**: the extension engine loads on first use; language servers start only when a matching file is queried.
- **Persistent per-repository permissions**: server spawn approval is remembered by canonical Git root.
- **Safe workspace edits**: rename, formatting, code actions, and organize imports are validated against `realpath`-resolved workspace/Git roots before any file is written.
- **Bounded model output**: locations, symbols, diagnostics, and hover text are capped and passed through Pi's standard truncation.
- **No server installation side effects**: language servers are resolved from the project, Pi's agent dependencies, or `PATH`; this extension never downloads or upgrades them.

## Install

```bash
pi install npm:pi-lsp-advanced
```

Or install directly from GitHub:

```bash
pi install git:github.com/luoruihuan/pi-lsp-advanced
```

Install only the language servers your projects need. For example:

```bash
npm install -D typescript typescript-language-server
npm install -D vscode-langservers-extracted eslint
npm install -D pyright
go install golang.org/x/tools/gopls@latest
```

## Usage

The model calls one `lsp` tool:

```json
{
  "operation": "definition",
  "filePath": "src/index.ts",
  "line": 42,
  "character": 13
}
```

`line` and `character` are 1-based. `character` follows LSP's UTF-16 offset convention.

Mutating operations require interactive approval:

```json
{
  "operation": "rename",
  "filePath": "src/index.ts",
  "line": 42,
  "character": 13,
  "newName": "renamed"
}
```

## Commands

| Command | Purpose |
| --- | --- |
| `/lsp-status` | Show available servers and running clients |
| `/lsp-permissions` | Show stored spawn permissions for this repository |
| `/lsp-allow <server>` | Allow a server for this repository |
| `/lsp-deny <server>` | Deny a server for this repository |
| `/lsp-reset <server\|all>` | Clear stored permissions |
| `/lsp-restart <server\|all>` | Restart clients |

## Configuration

Optional file: `~/.pi/agent/lsp.json`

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

`autoAuthorize: true` skips server-spawn and mutation prompts. Use it only when every configured server is trusted.

## How we compare

This project is intentionally positioned between a minimal diagnostic helper and a full code-quality platform:

| Project | Main strength | Trade-off compared with `pi-lsp-advanced` |
| --- | --- | --- |
| **pi-lsp-advanced** | Full semantic navigation/refactoring surface with lazy extension loading and guarded writes | Does not install servers, provide tree-sitter fallback, or run a full lint/format pipeline |
| [pi-lens](https://github.com/apmantza/pi-lens) | Broadest platform: LSP, linters, formatters, AST rules, guards, and post-edit findings | Much larger scope and dependency footprint; requires newer Pi/Node versions and changes the workflow by running checks automatically |
| [pi-lsp-adapter](https://github.com/nikmmd/pi-lsp-adapter) | Lazy servers, managed installs, warmup, pagination, read-only semantic tools | Does not expose rename, formatting, code actions, or organize-import writes |
| [pi-lsp-extension](https://github.com/samfoy/pi-lsp-extension) | Lazy servers, tree-sitter fallback, auto-diagnostics, AST tools | Rename is preview-oriented; its feature set is broader in some directions but less focused on guarded workspace edits |
| [@narumitw/pi-lsp](https://www.npmjs.com/package/@narumitw/pi-lsp) | Simple configurable routing, multiple servers per file type, diagnostics and source fixes | Intentionally focuses on diagnostics/fixes; servers start and stop per tool call rather than maintaining an editor-like session |

### Our practical advantages

1. **Startup is a first-class concern**: not only the language server, but the extension's own heavy module graph is lazy-loaded.
2. **One coherent semantic API**: the model does not have to choose among many small tools for definition, references, hover, call hierarchy, diagnostics, and edits.
3. **Mutation safety is explicit**: all workspace edits are collected, canonicalized, checked, and rejected as a whole if any target escapes the workspace.
4. **Predictable ownership**: no automatic server download, no hidden formatter/linter execution, and no background network service managed by this extension.
5. **Small operational surface**: MIT package, TypeScript source, CI, unit tests, an end-to-end TypeScript smoke test, and a reproducible startup benchmark.

## Security model

- Server commands run with Pi's operating-system permissions and inherit Pi's environment.
- Spawn approval is stored per canonical Git root in `~/.pi/agent/lsp-permissions.json`.
- Before a mutation, every target is resolved with `realpath` and checked against the session cwd and Git root. If one target is outside, no target is written.
- Only `file://` text edits are supported. File create/rename/delete resource operations are rejected.
- Review language-server binaries and project configuration before allowing them.

## Known limitations

- **Cold-start cross-file navigation can be shallow.** Immediately after TypeScript starts, it may temporarily resolve a symbol to its import statement while the project graph is loading. Reading or editing the target file first generally resolves this; the extension also reuses the server within the session.
- Language servers must be installed separately.
- The extension does not yet provide tree-sitter fallback, automatic linter/formatter discovery, automatic post-edit diagnostics injection, or managed server installation.
- Only text edits are supported; file rename/create/delete workspace operations are not.
- The current test suite covers path safety, lazy registration, startup loading, and a TypeScript diagnostics smoke test. More fake-server protocol tests are still desirable.

## Roadmap

- Add fake LSP server protocol tests for each mutation path.
- Improve cold-start project warmup and cross-file navigation reliability.
- Add optional post-edit diagnostics with an explicit opt-in, without making startup eager.
- Add capability reporting and more precise server-specific errors.
- Evaluate server lifecycle idle eviction and optional background warmup.

## Development

```bash
npm install
npm run check      # TypeScript typecheck
npm test           # unit tests
npm run verify     # lazy registration and first-call loading check
npm run smoke      # real TypeScript language-server smoke test
npm run bench      # Pi startup benchmark
```

## Attribution

The LSP client architecture is adapted from [opencode](https://github.com/anomalyco/opencode), which is MIT-licensed. See [NOTICE](./NOTICE).

## License

MIT

## Sources for the comparison

- [pi-lens package](https://pi.dev/packages/pi-lens)
- [pi-lsp-adapter package](https://pi.dev/packages/pi-lsp-adapter)
- [pi-lsp-extension package](https://pi.dev/packages/pi-lsp-extension)
- [@narumitw/pi-lsp](https://pi.dev/packages/@narumitw/pi-lsp)
