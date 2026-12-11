import { Type } from "typebox";

export const OPERATIONS = [
	"definition",
	"references",
	"hover",
	"documentSymbol",
	"workspaceSymbol",
	"implementation",
	"prepareCallHierarchy",
	"incomingCalls",
	"outgoingCalls",
	"diagnostics",
	"rename",
	"codeAction",
	"formatting",
	"organizeImports",
	"status",
] as const;

export type LspOperation = (typeof OPERATIONS)[number];

export interface LspParams {
	operation: LspOperation;
	filePath?: string;
	line?: number;
	character?: number;
	query?: string;
	limit?: number;
	newName?: string;
	actionTitle?: string;
	codeActionKind?: string;
}

export type TextContent = { type: "text"; text: string };

/** Mirrors Pi's runtime `StringEnum` helper without importing the host module eagerly. */
export function StringEnum<const T extends readonly string[]>(
	values: T,
	options?: { description?: string; default?: T[number] },
) {
	return Type.Unsafe<T[number]>({
		type: "string",
		enum: values as unknown as string[],
		...(options?.description ? { description: options.description } : {}),
		...(options?.default ? { default: options.default } : {}),
	});
}

export const paramsSchema = Type.Object({
	operation: StringEnum(OPERATIONS),
	filePath: Type.Optional(
		Type.String({ description: "Path to the file. Required for file/position operations." }),
	),
	line: Type.Optional(Type.Number({ description: "1-based line number as shown in editors." })),
	character: Type.Optional(
		Type.Number({ description: "1-based UTF-16 character offset as shown in editors." }),
	),
	query: Type.Optional(Type.String({ description: "Workspace symbol query." })),
	limit: Type.Optional(Type.Number({ description: "Maximum number of results to return." })),
	newName: Type.Optional(Type.String({ description: "New symbol name for rename." })),
	actionTitle: Type.Optional(Type.String({ description: "Exact code action title to apply." })),
	codeActionKind: Type.Optional(Type.String({ description: "Code action kind filter." })),
});

export const textContent = (text: string): TextContent => ({ type: "text", text });

export const LSP_TOOL_DESCRIPTION =
	"Interact with Language Server Protocol servers for code intelligence and approved edits: definitions, references, hover/type info, symbols, call hierarchy, diagnostics, rename, code actions, formatting, and organize imports. Lines and characters are 1-based; characters are UTF-16 offsets. Output is truncated to pi's standard limits.";

export const LSP_PROMPT_SNIPPET =
	"Query language servers for semantic code navigation, symbols, hover/type info, call hierarchy, and diagnostics";

export const LSP_PROMPT_GUIDELINES = [
	"Use lsp for symbol-aware navigation, definitions, references, hover/type information, document symbols, workspace symbols, call hierarchy, and diagnostics.",
	"Prefer lsp over grep when looking for semantic relationships such as where a symbol is defined or referenced.",
];
