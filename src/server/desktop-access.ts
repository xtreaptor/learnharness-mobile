import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";

/** Browser-only mode: `next dev` / `next start` without the desktop shell's
 * per-launch secret. */
export function browserOnlyMode(env: Record<string, string | undefined> = process.env): boolean {
	return env.LH_DESKTOP_SERVER !== "1" && !env.LH_DESKTOP_API_SECRET;
}

/** Per-launch desktop HTTP capability. This is not an OS-user malware
 * boundary and is not an OAuth credential. Browser-only mode is checked by
 * browserAPIRefusal instead. */
export function desktopAPIAuthorized(
	headers: Headers,
	env: Record<string, string | undefined> = process.env,
): boolean {
	const expected = env.LH_DESKTOP_API_SECRET;
	if (browserOnlyMode(env)) return true;
	if (!expected || expected.length < 64) return false;
	const supplied = headers.get("x-learnharness-desktop");
	if (!supplied) return false;
	const actual = Buffer.from(supplied);
	const wanted = Buffer.from(expected);
	return actual.length === wanted.length && timingSafeEqual(actual, wanted);
}

/** Same-origin browser controls, not user authentication. Web/dev deliberately
 * retains the existing shared-server/API-key trust model. Never trust forwarded
 * origins or add CORS grants here. A public deployment needs its own access gate. */
export function subscriptionRequestOrigin(request: Request): string | undefined {
	try {
		const url = new URL(request.url);
		const host = request.headers.get("host") ?? url.host;
		const addressed = new URL(`${url.protocol}//${host}`);
		if (!["http:", "https:"].includes(addressed.protocol) || addressed.username || addressed.password || addressed.pathname !== "/" || addressed.search || addressed.hash) return;
		return addressed.origin;
	} catch { return; }
}

/** DNS rebinding needs an attacker-owned DNS name, so localhost names and IP
 * literals are always safe. Any other name must be listed in LH_ALLOWED_HOSTS
 * (comma-separated, case-insensitive, port ignored). */
export function browserHostAllowed(host: string | null, env: Record<string, string | undefined> = process.env): boolean {
	if (!host) return false;
	let hostname: string;
	try {
		hostname = new URL(`http://${host}`).hostname.toLowerCase();
	} catch {
		return false;
	}
	if (hostname === "localhost" || hostname.endsWith(".localhost")) return true;
	if (isIP(hostname.replace(/^\[|\]$/g, "")) !== 0) return true;
	const allowed = (env.LH_ALLOWED_HOSTS ?? "").split(",").map((name) => name.trim().toLowerCase()).filter(Boolean);
	return allowed.includes(hostname);
}

/** Shared by Proxy and the streamed document route that deliberately bypasses
 * Proxy's truncated body clone. Check before any route-specific work. */
export function apiRequestRefusal(request: Request, env: Record<string, string | undefined> = process.env): string | undefined {
	if (browserOnlyMode(env)) return browserAPIRefusal(request, env);
	if (!desktopAPIAuthorized(request.headers, env)) return "Desktop API access requires the trusted LearnHarness window.";
}

/* ── Companion pairing (mobile fork) ──────────────────────────────────────
 * Browser-only mode has no login. Companion mode (LH_COMPANION_TOKEN set,
 * started by `npm run companion`) adds one shared pairing code so the server
 * can listen on the LAN for the iOS companion app. Every page and API request
 * must then carry the code in the HttpOnly pairing cookie (set by /companion)
 * or the x-learnharness-companion header. Unset = upstream behavior. The
 * desktop path (per-launch secret) is untouched. */

export const COMPANION_COOKIE = "lh_companion";
export const COMPANION_HEADER = "x-learnharness-companion";
/** Normalized pairing codes shorter than this are refused (fail closed). */
export const COMPANION_MIN_LENGTH = 20;

/** Codes are shown grouped (ABCD-EFGH-…); accept any spacing, dashes or case. */
export function normalizePairingCode(code: string): string {
	return code.replace(/[\s-]/g, "").toUpperCase();
}

/** True when this browser-only server requires pairing. */
export function companionMode(env: Record<string, string | undefined> = process.env): boolean {
	return browserOnlyMode(env) && Boolean(env.LH_COMPANION_TOKEN);
}

function readCookie(header: string | null, name: string): string | undefined {
	if (!header) return;
	for (const part of header.split(";")) {
		const eq = part.indexOf("=");
		if (eq < 0) continue;
		if (part.slice(0, eq).trim() !== name) continue;
		try {
			return decodeURIComponent(part.slice(eq + 1).trim());
		} catch {
			return;
		}
	}
}

/** Constant-time check of a supplied pairing code against LH_COMPANION_TOKEN. */
export function pairingCodeMatches(supplied: string | undefined | null, env: Record<string, string | undefined> = process.env): boolean {
	const expected = normalizePairingCode(env.LH_COMPANION_TOKEN ?? "");
	if (expected.length < COMPANION_MIN_LENGTH || !supplied) return false;
	const actual = Buffer.from(normalizePairingCode(supplied));
	const wanted = Buffer.from(expected);
	return actual.length === wanted.length && timingSafeEqual(actual, wanted);
}

/** Refusal for an unpaired request in companion mode; undefined otherwise. */
export function companionRefusal(request: Request, env: Record<string, string | undefined> = process.env): string | undefined {
	if (!companionMode(env)) return;
	if (normalizePairingCode(env.LH_COMPANION_TOKEN ?? "").length < COMPANION_MIN_LENGTH) {
		return "Companion mode is misconfigured: LH_COMPANION_TOKEN is too short.";
	}
	const supplied = request.headers.get(COMPANION_HEADER) ?? readCookie(request.headers.get("cookie"), COMPANION_COOKIE);
	if (pairingCodeMatches(supplied, env)) return;
	return "This device is not paired with LearnHarness. Open /companion to pair it.";
}

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Browser-only API gate: a Host check against DNS rebinding and a
 * cross-site check on writes. Writes without Origin or Sec-Fetch-Site come
 * from non-browser clients and are allowed. Returns the refusal, if any. */
export function browserAPIRefusal(request: Request, env: Record<string, string | undefined> = process.env): string | undefined {
	if (!browserHostAllowed(request.headers.get("host") ?? new URL(request.url).host, env)) {
		return "This host name is not allowed. Use localhost or an IP address, or add the name to LH_ALLOWED_HOSTS.";
	}
	const unpaired = companionRefusal(request, env);
	if (unpaired) return unpaired;
	if (READ_METHODS.has(request.method.toUpperCase())) return;
	const site = request.headers.get("sec-fetch-site");
	const origin = request.headers.get("origin");
	if ((site !== null && site !== "same-origin") || (origin !== null && origin !== subscriptionRequestOrigin(request))) {
		return "Cross-site requests to the LearnHarness API are not allowed.";
	}
}
