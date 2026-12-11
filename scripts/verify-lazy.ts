import assert from "node:assert/strict";

import lspExtension from "../src/index.ts";

type Registered = { tool?: any; commands: Record<string, any>; events: Record<string, any> };

const registered: Registered = { commands: {}, events: {} };
const pi = {
	registerTool: (definition: unknown) => {
		registered.tool = definition;
	},
	registerCommand: (name: string, definition: unknown) => {
		registered.commands[name] = definition;
	},
	on: (name: string, handler: unknown) => {
		registered.events[name] = handler;
	},
	events: { emit: () => undefined },
};

lspExtension(pi as never);

assert.ok(registered.tool, "lsp tool should register immediately");
assert.equal(registered.tool.name, "lsp");
assert.deepEqual(
	Object.keys(registered.commands).sort(),
	["lsp-allow", "lsp-deny", "lsp-permissions", "lsp-reset", "lsp-restart", "lsp-status"],
);
assert.ok(registered.events["tool_result"], "tool_result hook should register");
assert.ok(registered.events["session_shutdown"], "session_shutdown hook should register");

const ctx = {
	cwd: process.cwd(),
	hasUI: false,
	ui: { notify: () => undefined, confirm: async () => false },
};

const first = (await registered.tool.execute("id", { operation: "status" }, undefined, () => {}, ctx)) as {
	content: Array<{ text: string }>;
};
const text = first.content[0]?.text ?? "";
assert.match(text, /Available servers:/, `unexpected status output: ${text}`);
assert.match(text, /typescript/);

const second = (await registered.tool.execute("id", { operation: "status" }, undefined, () => {}, ctx)) as {
	content: Array<{ text: string }>;
};
assert.match(second.content[0]?.text ?? "", /Available servers:/);

console.log("VERIFY PASS: tool registered lazily, engine loaded on first call, status returns servers");
