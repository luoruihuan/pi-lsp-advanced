import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import {
	LSP_PROMPT_GUIDELINES,
	LSP_PROMPT_SNIPPET,
	LSP_TOOL_DESCRIPTION,
	paramsSchema,
} from "./schema";

type LspEngine = import("./engine").LspEngine;

/**
 * Light entry point. It registers the tool surface and slash commands immediately so Pi and the
 * model can see them, but the heavy engine (Effect, LSP client, language-server registry) is only
 * imported on the first real use. Startup therefore costs a fraction of the full module graph.
 */
export default function lspExtension(pi: ExtensionAPI) {
	let enginePromise: Promise<LspEngine> | undefined;

	const engine = (): Promise<LspEngine> => {
		enginePromise ??= import("./engine").then((module) => module.createEngine(pi));
		return enginePromise;
	};

	pi.registerTool({
		name: "lsp",
		label: "LSP",
		description: LSP_TOOL_DESCRIPTION,
		promptSnippet: LSP_PROMPT_SNIPPET,
		promptGuidelines: LSP_PROMPT_GUIDELINES,
		parameters: paramsSchema,
		async execute(toolCallId, params, signal, onUpdate, ctx) {
			const instance = await engine();
			return instance.execute(toolCallId, params, signal, onUpdate, ctx);
		},
	});

	const command = (name: string, description: string): void => {
		pi.registerCommand(name, {
			description,
			handler: async (args, ctx) => {
				const instance = await engine();
				await instance.command(name, args, ctx);
			},
		});
	};

	command("lsp-status", "Show LSP extension status for the current project");
	command("lsp-permissions", "Show stored LSP spawn permissions for this repository");
	command("lsp-allow", "Allow an LSP server for this repository: /lsp-allow <server>");
	command("lsp-deny", "Deny an LSP server for this repository: /lsp-deny <server>");
	command("lsp-reset", "Reset LSP permission for this repository: /lsp-reset <server|all>");
	command("lsp-restart", "Restart LSP clients: /lsp-restart <server|all>");

	// Forward edits to already-running servers, but never load the engine just because a file was read.
	pi.on("tool_result", async (event) => {
		if (enginePromise === undefined) return;
		if (event.isError) return;
		if (event.toolName !== "read" && event.toolName !== "write" && event.toolName !== "edit") {
			return;
		}
		const input = event.input as { path?: unknown } | undefined;
		if (typeof input?.path !== "string") return;
		const instance = await enginePromise;
		await instance.touch(input.path);
	});

	pi.on("session_shutdown", async () => {
		if (enginePromise === undefined) return;
		const instance = await enginePromise;
		await instance.shutdown();
	});
}
