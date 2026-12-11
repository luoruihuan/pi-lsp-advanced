# pi-lsp-advanced

中文 · [English](./README.en.md)

一个面向 [Pi](https://github.com/luoruihuan/pi) 的完整 LSP（Language Server Protocol）扩展：提供语义跳转、类型信息、诊断、重构和格式化，同时尽量不拖慢 Pi 的日常启动。

## 为什么做这个扩展？

Pi 默认会在 TUI 显示前加载 extension。LSP 依赖通常比较重，即使当前任务不需要语义分析，也可能让每次启动变慢。

本项目把轻量工具入口和重型 LSP 引擎拆开：

```text
Pi 启动 → 注册 lsp 工具和命令
第一次真正调用 LSP → 动态加载引擎
命中具体文件类型 → 启动或复用对应 language server
```

在作者本机 Pi 1.9.0/macOS 环境中，懒加载后 extension 自身的模块导入从约 **775–811ms 降到 55–85ms**。实际结果会受 Node、文件系统缓存、Pi 版本和依赖影响，可运行 `npm run bench` 自行测量。

## 功能

- **15 个操作**：定义跳转、引用查找、Hover、文档符号、工作区符号、实现查找、调用层级、调用方/被调用方、诊断、重命名、代码操作、格式化、整理 imports、状态查询。
- **18 个内置 server 定义**：TypeScript/JavaScript、ESLint、JSON、CSS、HTML、Pyright、rust-analyzer、gopls、Bash、Vue、Svelte、Astro、Tailwind CSS、clangd、Lua、Terraform、Dockerfile、YAML。
- **两层懒加载**：扩展引擎首次使用时才加载；language server 只有在查询匹配文件时才启动。
- **按仓库记忆权限**：以规范化 Git root 为单位记忆 server 启动授权。
- **安全写入边界**：重命名、格式化、代码操作和整理 imports 会先对所有目标执行 `realpath`，并校验其位于当前工作区或 Git root 内；任一目标越界则整批拒绝，不写入任何文件。
- **限制模型输出**：位置、符号、诊断和 Hover 结果都会限量，并经过 Pi 标准截断。
- **不自动安装 server**：只从项目、Pi agent 依赖目录或 `PATH` 查找 language server，不下载、不升级、不启动后台安装流程。

## 安装

```bash
pi install npm:pi-lsp-advanced
```

也可以直接从 GitHub 安装：

```bash
pi install git:github.com/luoruihuan/pi-lsp-advanced
```

只安装项目实际需要的 language server。例如：

```bash
npm install -D typescript typescript-language-server
npm install -D vscode-langservers-extracted eslint
npm install -D pyright
go install golang.org/x/tools/gopls@latest
```

## 使用

模型调用统一的 `lsp` 工具：

```json
{
  "operation": "definition",
  "filePath": "src/index.ts",
  "line": 42,
  "character": 13
}
```

`line` 和 `character` 从 1 开始；`character` 遵循 LSP 的 UTF-16 偏移约定。

会修改文件的操作需要交互确认：

```json
{
  "operation": "rename",
  "filePath": "src/index.ts",
  "line": 42,
  "character": 13,
  "newName": "renamed"
}
```

## 命令

| 命令 | 作用 |
| --- | --- |
| `/lsp-status` | 查看可用 server 和正在运行的客户端 |
| `/lsp-permissions` | 查看当前仓库保存的启动权限 |
| `/lsp-allow <server>` | 允许当前仓库启动指定 server |
| `/lsp-deny <server>` | 禁止当前仓库启动指定 server |
| `/lsp-reset <server\|all>` | 清除保存的权限 |
| `/lsp-restart <server\|all>` | 重启客户端 |

## 配置

可选配置文件：`~/.pi/agent/lsp.json`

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

`autoAuthorize: true` 会跳过 server 启动确认和写入确认，只应在所有配置的 server 都可信时使用。

## 和其他方案相比

本项目定位在「轻量诊断工具」和「全套代码质量平台」之间：

| 项目 | 主要优势 | 相比本项目的取舍 |
| --- | --- | --- |
| **pi-lsp-advanced** | 完整语义导航/重构能力，扩展本身懒加载，写入有边界保护 | 不提供 tree-sitter 兜底、自动安装 server，也不负责完整 lint/format 流程 |
| [pi-lens](https://github.com/apmantza/pi-lens) | 能力最宽：LSP、lint、formatter、AST 规则、守卫、编辑后发现 | 范围和依赖体量更大，需要较新的 Pi/Node，并会通过自动检查改变工作流 |
| [pi-lsp-adapter](https://github.com/nikmmd/pi-lsp-adapter) | server 懒启动、托管安装、warmup、分页、只读语义工具 | 不提供重命名、格式化、代码操作和整理 imports 的写回能力 |
| [pi-lsp-extension](https://github.com/samfoy/pi-lsp-extension) | server 懒启动、tree-sitter 兜底、自动诊断、AST 工具 | 重命名偏预览；部分方向更丰富，但不是以受保护的工作区写入为核心 |
| [@narumitw/pi-lsp](https://www.npmjs.com/package/@narumitw/pi-lsp) | 配置简单，支持按扩展名路由多个 server，专注诊断和源码修复 | 明确聚焦诊断/修复；server 通常按工具调用启停，不维护类似 IDE 的长连接会话 |

### 我们的实际优势

1. **把启动性能当作一等公民**：不仅 language server 懒启动，扩展自己的重型模块图也延迟到首次使用。
2. **统一的语义 API**：模型不需要在多个小工具之间选择，定义、引用、Hover、调用层级、诊断和写操作都通过一个 `lsp` 工具完成。
3. **写入安全边界明确**：先收集全部 workspace edits，再规范化路径、检查边界；只要有一个目标越界，就整批失败。
4. **行为可预测**：不自动下载 server，不隐式执行 formatter/linter，也不由本扩展管理后台网络服务。
5. **维护面较小**：MIT、TypeScript 源码、CI、单测、真实 TypeScript smoke test 和可复现启动基准都已具备。

## 安全模型

- server 命令继承 Pi 的操作系统权限和环境变量。
- 启动权限按规范化 Git root 保存到 `~/.pi/agent/lsp-permissions.json`。
- 写入前每个目标都会执行 `realpath`，并检查是否位于当前 cwd 或 Git root；任一目标越界则不写入任何文件。
- 只支持 `file://` 文本编辑；不支持创建、重命名、删除文件等资源操作。
- 允许启动前应审查 language-server 二进制和项目配置。

## 已知限制

- **冷启动时跨文件跳转可能暂时不够深**：TypeScript server 刚启动、项目图尚未完成加载时，可能先返回 import 语句而非真正定义。先读取或编辑目标文件通常可以解决；同一会话内后续请求会复用 server。
- language server 必须由用户自行安装。
- 当前不提供 tree-sitter 兜底、自动发现 lint/formatter、自动注入编辑后诊断或托管安装 server。
- 目前只支持文本编辑，不支持文件创建、删除和重命名等 workspace resource 操作。
- 当前测试覆盖路径安全、懒注册、启动加载和 TypeScript 诊断 smoke test；仍需要补充更多 fake LSP server 协议测试。

## 后续计划

- 为每一种写操作补充 fake LSP server 协议测试。
- 改善冷启动项目 warmup 和跨文件跳转稳定性。
- 增加显式 opt-in 的编辑后诊断，不让启动重新变重。
- 增加 server capability 展示和更精确的 server 错误信息。
- 评估空闲 server 回收和可选后台 warmup。

## 开发

```bash
npm install
npm run check      # TypeScript 类型检查
npm test           # 单元测试
npm run verify     # 验证懒注册和首次调用加载
npm run smoke      # 真实 TypeScript language server 冒烟测试
npm run bench      # Pi 启动基准
```

## 归属说明

LSP 客户端架构改编自 [opencode](https://github.com/anomalyco/opencode)，其许可证为 MIT。详见 [NOTICE](./NOTICE)。

## 许可证

MIT

## 对比资料

- [pi-lens package](https://pi.dev/packages/pi-lens)
- [pi-lsp-adapter package](https://pi.dev/packages/pi-lsp-adapter)
- [pi-lsp-extension package](https://pi.dev/packages/pi-lsp-extension)
- [@narumitw/pi-lsp](https://pi.dev/packages/@narumitw/pi-lsp)
