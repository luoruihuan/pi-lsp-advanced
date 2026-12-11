# Changelog

## 1.0.1

- Added a Chinese README with an English-language switch.
- Added a current comparison of Pi LSP alternatives, project advantages, known limitations, and roadmap.
- Included `README.en.md` in the published package.

## 1.0.0

- First public version, based on a locally maintained Pi LSP extension.
- Lazy engine loading: tool surface and commands register immediately; the heavy engine is imported on first use.
- Workspace-bound validation for rename, formatting, code actions, and organize imports.
- Added unit tests for path containment and an end-to-end smoke test against `typescript-language-server`.
- Added startup benchmark script and GitHub Actions CI.
