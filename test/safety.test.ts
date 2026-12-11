import assert from "node:assert/strict";
import { test } from "node:test";

import { displayPath, findOutOfBoundsPaths, isWithinPath } from "../src/safety.ts";

test("isWithinPath accepts the root itself and descendants", () => {
	assert.equal(isWithinPath("/repo", "/repo"), true);
	assert.equal(isWithinPath("/repo/src/a.ts", "/repo"), true);
});

test("isWithinPath rejects siblings and parent escapes", () => {
	assert.equal(isWithinPath("/repo-other/a.ts", "/repo"), false);
	assert.equal(isWithinPath("/etc/passwd", "/repo"), false);
	assert.equal(isWithinPath("/repo/../etc/passwd", "/repo"), false); // caller resolves realpath first
});

test("isWithinPath rejects absolute-relative edge cases", () => {
	assert.equal(isWithinPath("/a", ""), false);
});

test("findOutOfBoundsPaths keeps order and reports only violations", () => {
	const files = ["/repo/src/a.ts", "/tmp/evil.ts", "/repo/b.ts", "/etc/passwd"];
	assert.deepEqual(findOutOfBoundsPaths(files, ["/repo"]), ["/tmp/evil.ts", "/etc/passwd"]);
});

test("findOutOfBoundsPaths treats every file as out of bounds with no roots", () => {
	assert.deepEqual(findOutOfBoundsPaths(["/repo/a.ts"], []), ["/repo/a.ts"]);
});

test("multiple allowed roots are honored", () => {
	const files = ["/repo/a.ts", "/worktree/b.ts", "/other/c.ts"];
	assert.deepEqual(findOutOfBoundsPaths(files, ["/repo", "/worktree"]), ["/other/c.ts"]);
});

test("displayPath renders repo-relative paths with forward slashes", () => {
	assert.equal(displayPath("/repo/src/a.ts", "/repo"), "src/a.ts");
	assert.equal(displayPath("/repo", "/repo"), ".");
});
