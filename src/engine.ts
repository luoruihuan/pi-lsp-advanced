import { NodeFileSystem } from "@effect/platform-node";
import type { AgentToolResult, ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Effect, ManagedRuntime } from "effect";

import { loadLspConfig } from "./config";
import { findRepositoryRoot, formatPermission } from "./paths";
import { LspPermissionStore } from "./permissions";
import { LspRuntime } from "./runtime";
import type { LspParams } from "./schema";
import { executeLspTool } from "./tool";
import type { LspPermission } from "./types";

const nodeFileSystemRuntime = ManagedRuntime.make(NodeFileSystem.layer);

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

export const pathFromToolInput = (input: unknown): string | undefined => {
	if (!isRecord(input)) return undefined;
	return typeof input.path === "string" ? input.path : undefined;
};

const parseServerId = (args: string): string | undefined => {
	const serverId = args.trim();
	return serverId.length > 0 ? serverId : undefined;
};

const permissionSummary = Effect.fn("permissionSummary")(function* (cwd: string) {
	const repoRoot = yield* findRepositoryRoot(cwd);
	const store = yield* LspPermissionStore.load();
	const entries = store.entries(repoRoot);
	if (entries.length === 0) {
		return `LSP permissions for ${repoRoot}:\n(no stored preferences)`;
	}
	const lines = entries.map(
		([serverId, permission]) => `- ${serverId}: ${formatPermission(permission)}`,
	);
	return `LSP permissions for ${repoRoot}:\n${lines.join("\n")}`;
});

const setPermission = Effect.fn("setPermission")(function* (
	cwd: string,
	serverId: string,
	permission: LspPermission,
) {
	const repoRoot = yield* findRepositoryRoot(cwd);
	const store = yield* LspPermissionStore.load();
	yield* store.set(repoRoot, serverId, permission);
	return `Set ${serverId} to ${permission} for ${repoRoot}`;
});

const resetPermission = Effect.fn("resetPermission")(function* (cwd: string, args: string) {
	const repoRoot = yield* findRepositoryRoot(cwd);
	const serverId = parseServerId(args);
	const store = yield* LspPermissionStore.load();
	if (serverId === undefined || serverId === "all") {
		yield* store.reset(repoRoot);
		return `Reset all LSP permissions for ${repoRoot}`;
	}
	yield* store.reset(repoRoot, serverId);
	return `Reset ${serverId} LSP permission for ${repoRoot}`;
});

const formatStatus = (runtime: LspRuntime | undefined): string => {
	if (runtime === undefined) return "LSP runtime is not initialized.";
	const statuses = runtime.status();
	const servers = runtime.serverIds();
	const serverLine =
		servers.length === 0 ? "No servers available." : `Available servers: ${servers.join(", ")}`;
	if (statuses.length === 0) return `No LSP clients running.\n${serverLine}`;
	const lines = statuses.map(
		(status) =>
			`- ${status.serverId} (${status.status}) root=${status.displayRoot} label=${status.label}`,
	);
	return `LSP clients:\n${lines.join("\n")}\n${serverLine}`;
};

export interface LspEngine {
	execute(
		toolCallId: string,
		params: LspParams,
		signal: AbortSignal | undefined,
		onUpdate: unknown,
		ctx: ExtensionContext,
	): Promise<AgentToolResult<unknown>>;
	touch(filePath: string): Promise<void>;
	command(name: string, args: string, ctx: ExtensionContext): Promise<void>;
	shutdown(): Promise<void>;
}

export function createEngine(pi: ExtensionAPI): LspEngine {
	let runtime: LspRuntime | undefined;
	let runtimeCwd: string | undefined;

	const emitStatus = (): void => {
		const statuses = runtime?.status() ?? [];
		pi.events.emit("lsp:status", {
			running: statuses
				.filter((status) => status.status === "connected")
				.map((status) => ({ id: status.serverId, label: status.label })),
			broken: statuses
				.filter((status) => status.status === "broken")
				.map((status) => ({ id: status.serverId, label: status.label })),
		});
	};

	const ensureRuntime = async (cwd: string): Promise<LspRuntime> => {
		if (runtime !== undefined && runtimeCwd === cwd) return runtime;
		if (runtime !== undefined) {
			const current = runtime;
			runtime = undefined;
			runtimeCwd = undefined;
			await nodeFileSystemRuntime.runPromise(current.shutdownProgram()).catch(() => undefined);
		}
		const config = await nodeFileSystemRuntime.runPromise(loadLspConfig());
		const created = new LspRuntime({ cwd, config, onStatusChange: emitStatus });
		runtime = created;
		runtimeCwd = cwd;
		emitStatus();
		return created;
	};

	const withRuntime = async <A>(cwd: string, run: (rt: LspRuntime) => Promise<A>): Promise<A> => {
		const rt = await ensureRuntime(cwd);
		return run(rt);
	};

	return {
		async execute(toolCallId, params, signal, onUpdate, ctx) {
			const rt = await ensureRuntime(ctx.cwd);
			return (await executeLspTool(() => rt, toolCallId, params, signal, onUpdate, ctx)) as AgentToolResult<unknown>;
		},
		async touch(filePath) {
			if (runtime === undefined) return;
			const current = runtime;
			await nodeFileSystemRuntime
				.runPromise(current.touchRunningFileProgram(filePath))
				.catch(() => undefined);
		},
		async command(name, args, ctx) {
			if (name === "lsp-status") {
				const rt = runtime;
				ctx.ui.notify(formatStatus(rt), "info");
				return;
			}
			if (name === "lsp-restart") {
				const rt = await ensureRuntime(ctx.cwd);
				const serverId = parseServerId(args);
				await nodeFileSystemRuntime.runPromise(
					rt.restartProgram(serverId === "all" ? undefined : serverId),
				);
				emitStatus();
				ctx.ui.notify(
					serverId === undefined || serverId === "all"
						? "Restarted all LSP clients."
						: `Restarted ${serverId}.`,
					"info",
				);
				return;
			}
			if (name === "lsp-permissions") {
				ctx.ui.notify(
					await nodeFileSystemRuntime.runPromise(permissionSummary(ctx.cwd)),
					"info",
				);
				return;
			}
			if (name === "lsp-allow" || name === "lsp-deny") {
				const serverId = parseServerId(args);
				if (serverId === undefined) {
					ctx.ui.notify(`Usage: /${name} <server>`, "warning");
					return;
				}
				const permission: LspPermission = name === "lsp-allow" ? "allow" : "deny";
				ctx.ui.notify(
					await nodeFileSystemRuntime.runPromise(
						setPermission(ctx.cwd, serverId, permission),
					),
					"info",
				);
				return;
			}
			if (name === "lsp-reset") {
				ctx.ui.notify(
					await nodeFileSystemRuntime.runPromise(resetPermission(ctx.cwd, args)),
					"info",
				);
				return;
			}
			await withRuntime(ctx.cwd, async () => undefined);
		},
		async shutdown() {
			const current = runtime;
			runtime = undefined;
			runtimeCwd = undefined;
			emitStatus();
			if (current !== undefined) {
				await nodeFileSystemRuntime
					.runPromise(current.shutdownProgram())
					.catch(() => undefined);
			}
		},
	};
}
