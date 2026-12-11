import { realpathSync } from "node:fs";
import { isAbsolute, relative, sep } from "node:path";

/** True when `child` is the same path as `parent` or lives underneath it. */
export function isWithinPath(child: string, parent: string): boolean {
	if (parent === "") return false;
	const rel = relative(parent, child);
	return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

/**
 * Returns the targets that fall outside every allowed root, preserving input order.
 * `files` must already be absolute, symlink-resolved paths for the check to be meaningful.
 */
export function findOutOfBoundsPaths(
	files: ReadonlyArray<string>,
	allowedRoots: ReadonlyArray<string>,
): string[] {
	const roots = allowedRoots.filter((root) => root.length > 0);
	if (roots.length === 0) return [...files];
	return files.filter((file) => !roots.some((root) => isWithinPath(file, root)));
}

/** Normalizes a path for display in error messages. */
export function displayPath(file: string, cwd: string): string {
	const rel = relative(cwd, file);
	return rel === "" ? "." : rel.split(sep).join("/");
}

/** Resolves symlinks when possible, falling back to the input path. */
export function canonicalPathSync(path: string): string {
	try {
		return realpathSync.native(path);
	} catch {
		return path;
	}
}
