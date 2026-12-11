import { NextResponse, type NextRequest } from "next/server";
import { apiRequestRefusal, browserHostAllowed, companionRefusal } from "./src/server/desktop-access.ts";

/** Protects API methods, including SSE and spending/settings routes. The one
 * streamed document route enforces the identical all-method request policy
 * inside its handler, avoiding Next's silently truncated Proxy body clone.
 * No public callback or worker bypass: legitimate self-HTTP still needs the capability.
 *
 * Mobile fork: pages server-render chat and settings data without /api, so in
 * companion mode (LH_COMPANION_TOKEN) unpaired page requests are sent to the
 * /companion pairing route. Without companion mode pages pass through as before. */
export function proxy(request: NextRequest) {
	const path = request.nextUrl.pathname;
	if (path === "/api" || path.startsWith("/api/")) {
		const refusal = apiRequestRefusal(request);
		if (refusal) {
			return NextResponse.json(
				{ error: refusal },
				{ status: 403, headers: { "Cache-Control": "no-store" } },
			);
		}
		return NextResponse.next();
	}
	if (companionRefusal(request)) {
		const method = request.method.toUpperCase();
		const host = request.headers.get("host") ?? request.nextUrl.host;
		if ((method === "GET" || method === "HEAD") && browserHostAllowed(host)) {
			// Host is validated above, so this cannot redirect off-site.
			return NextResponse.redirect(new URL("/companion", `${request.nextUrl.protocol}//${host}`), 307);
		}
		return new NextResponse("This device is not paired with LearnHarness.", {
			status: 403,
			headers: { "Cache-Control": "no-store" },
		});
	}
	return NextResponse.next();
}

export const config = {
	// Keep /api itself covered; exempt only the exact streamed endpoint, not
	// the documents subtree or other plugin routes. Must remain static literals.
	// The third entry covers pages for companion mode; it skips /api (handled
	// above), build assets and the /companion pairing route itself.
	matcher: [
		"/api",
		"/api/((?!plugins/[^/]+/documents/markdown/?$).*)",
		"/((?!api(?:/|$)|_next/static/|_next/image|companion(?:/|$)).*)",
	],
};
