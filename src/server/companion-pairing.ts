import {
	COMPANION_COOKIE,
	browserHostAllowed,
	companionMode,
	normalizePairingCode,
	pairingCodeMatches,
} from "./desktop-access.ts";

/** Mobile fork: the /companion pairing route. A self-contained HTML page (no
 * app layout, which would call the gated API) with one field for the pairing
 * code `npm run companion` prints. A correct code sets the HttpOnly pairing
 * cookie and redirects home. The iOS shell posts the same form directly. */

const HEADERS = { "Cache-Control": "no-store", "Content-Type": "text/html; charset=utf-8" };
// ~400 days, the longest lifetime browsers honor.
const COOKIE_MAX_AGE = 400 * 24 * 60 * 60;

function escapeHtml(text: string): string {
	return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function page(body: string, status = 200): Response {
	const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Pair with LearnHarness</title>
<style>
:root{color-scheme:light dark;font-family:-apple-system,system-ui,sans-serif}
body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:24px;box-sizing:border-box}
main{max-width:380px;width:100%}
h1{font-size:1.4rem;margin:0 0 .5rem}
p{line-height:1.45;opacity:.8}
input{width:100%;box-sizing:border-box;font:inherit;font-size:1.1rem;padding:12px;border-radius:10px;border:1px solid #8886;letter-spacing:.06em;text-transform:uppercase}
button{margin-top:12px;width:100%;font:inherit;font-size:1rem;padding:12px;border-radius:10px;border:0;background:#2f6fed;color:#fff}
.err{color:#d33}
</style></head><body><main>${body}</main></body></html>`;
	return new Response(html, { status, headers: HEADERS });
}

function form(error?: string): string {
	return `<h1>Pair this device</h1>
<p>Enter the pairing code shown in the terminal where <code>npm run companion</code> is running.</p>
${error ? `<p class="err">${escapeHtml(error)}</p>` : ""}
<form method="post" action="/companion">
<input name="code" autocomplete="one-time-code" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="ABCD-EFGH-…" required>
<button type="submit">Pair</button>
</form>`;
}

function refusedHost(request: Request): Response | undefined {
	if (!browserHostAllowed(request.headers.get("host") ?? new URL(request.url).host)) {
		return page(`<h1>Host not allowed</h1><p>Use this computer's IP address, or add the name to LH_ALLOWED_HOSTS.</p>`, 403);
	}
}

export function companionPairingPage(request: Request): Response {
	const refused = refusedHost(request);
	if (refused) return refused;
	if (!companionMode()) {
		return page(`<h1>Companion mode is off</h1><p>Start the server with <code>npm run companion</code> to pair a phone.</p>`, 404);
	}
	return page(form());
}

export async function companionPairingSubmit(request: Request): Promise<Response> {
	const refused = refusedHost(request);
	if (refused) return refused;
	if (!companionMode()) return companionPairingPage(request);
	let code = "";
	try {
		const data = await request.formData();
		const value = data.get("code");
		if (typeof value === "string") code = value;
	} catch {
		// Fall through to the error form.
	}
	if (!pairingCodeMatches(code)) {
		return page(form("That code didn't match. Check the terminal and try again."), 401);
	}
	const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
	const cookie = `${COMPANION_COOKIE}=${encodeURIComponent(normalizePairingCode(code))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}${secure}`;
	return new Response(null, { status: 303, headers: { Location: "/", "Set-Cookie": cookie, "Cache-Control": "no-store" } });
}
