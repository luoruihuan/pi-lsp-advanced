import { mkdtemp, mkdir, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { NodeFileSystem } from "@effect/platform-node";
import { ManagedRuntime } from "effect";

import { LspRuntime } from "../src/runtime.ts";

const dir = await mkdtemp(join(tmpdir(), "pi-lsp-smoke-"));
await mkdir(join(dir, "src"), { recursive: true });
await writeFile(join(dir, "package.json"), JSON.stringify({ name: "smoke", version: "0.0.0" }));
// Reuse this repository's node_modules so typescript-language-server finds a tsserver.
await symlink(join(process.cwd(), "node_modules"), join(dir, "node_modules"), "dir").catch(() => undefined);
await writeFile(
	join(dir, "tsconfig.json"),
	JSON.stringify({ compilerOptions: { strict: true, noEmit: true }, include: ["src"] }),
);
const badFile = join(dir, "src", "bad.ts");
await writeFile(badFile, "const value: number = 'not a number';\nexport { value };\n");

const effectRuntime = ManagedRuntime.make(NodeFileSystem.layer);
const runtime = new LspRuntime({ cwd: dir, config: { autoAuthorize: true, servers: {} } });
const ctx = { cwd: dir, hasUI: false } as never;

const started = Date.now();
try {
	const resolution = await effectRuntime
		.runPromise(
			runtime.clientsForFileProgram(badFile, "diagnostics", ctx, {
				prompt: true,
				waitForDiagnostics: true,
			}),
		)
		.catch((error: unknown) => {
			throw new Error(`clientsForFileProgram failed: ${String(error)}`);
		});
	const connected = resolution.clients.length;
	let diagnostics = runtime.diagnostics(badFile);
	const deadline = Date.now() + 20_000;
	while (diagnostics.size === 0 && Date.now() < deadline) {
		await new Promise((resolve) => setTimeout(resolve, 250));
		diagnostics = runtime.diagnostics(badFile);
	}
	const total = [...diagnostics.values()].reduce((sum, list) => sum + list.length, 0);
	console.log(
		JSON.stringify(
			{
				connected,
				unavailable: resolution.unavailable,
				diagnosticFiles: diagnostics.size,
				diagnostics: total,
				elapsedMs: Date.now() - started,
			},
			null,
			2,
		),
	);
	if (connected === 0) throw new Error("no language server connected");
	if (total === 0) throw new Error("expected at least one diagnostic for a type error");
	console.log("SMOKE PASS");
} finally {
	await effectRuntime.runPromise(runtime.shutdownProgram()).catch(() => undefined);
}
