// Per-agent tool allowlists that frontmatter can't express: an agent's `mcp:` scope grants every tool of a
// server, but blind-playtester must only see the screen and send input (testing-first-time-player:
// "blindness is enforced by tools, not by asking nicely"). Hides everything else and blocks it if called.
// The allowed Studio tools come from team/team.json (`blindTools`), the same list every other harness gets.
import { readFileSync } from "node:fs";
import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";

const team = JSON.parse(readFileSync(new URL("../../../team/team.json", import.meta.url), "utf8"));
const POLICIES: Record<string, RegExp> = {
	"blind-playtester": new RegExp(`^(yield|mcp__${team.studioServer}_(${team.blindTools.join("|")}))$`),
};

export default function agentToolPolicy(pi: ExtensionAPI) {
	pi.on("session_start", async (_event, ctx) => {
		const allow = POLICIES[ctx.agent.name];
		if (!allow) return;
		await pi.setActiveTools(pi.getActiveTools().filter(name => allow.test(name)));
	});

	pi.on("tool_call", async (event, ctx) => {
		const allow = POLICIES[ctx.agent.name];
		if (allow && !allow.test(event.toolName)) {
			return { block: true, reason: `${ctx.agent.name} may only use: ${allow.source}` };
		}
	});
}
