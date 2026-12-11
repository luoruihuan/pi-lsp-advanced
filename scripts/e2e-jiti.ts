/**
 * Temporary Pi extension used only to prove that Pi's jiti loader can dynamically import the
 * heavy engine with an extensionless specifier. Load with:
 *   pi --no-session -ne -e scripts/e2e-jiti.ts
 * A load failure surfaces as an extension error in Pi's startup output.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default async function e2eJiti(pi: ExtensionAPI) {
	const engine = await import("../src/engine");
	if (typeof engine.createEngine !== "function") {
		throw new Error("engine.createEngine missing after dynamic import");
	}
	pi.on("session_start", async (_event, ctx) => {
		ctx.ui.notify("e2e-jiti: engine dynamic import OK", "info");
	});
}
