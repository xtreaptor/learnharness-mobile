/**
 * Mobile fork: companion mode (LH_COMPANION_TOKEN) gates every page and API
 * request behind a pairing code, so the server can listen on the LAN for the
 * iOS companion app. Without the token, behavior is upstream's.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import { proxy } from "../proxy.ts";
import { companionPairingPage, companionPairingSubmit } from "../src/server/companion-pairing.ts";
import { browserAPIRefusal, companionMode, companionRefusal, normalizePairingCode, pairingCodeMatches } from "../src/server/desktop-access.ts";

const code = "ABCD-EFGH-JKMN-PQRS-TUVW-XYZ2";
const normalized = "ABCDEFGHJKMNPQRSTUVWXYZ2";
const companionEnv = { LH_COMPANION_TOKEN: code, LH_DESKTOP_SERVER: undefined, LH_DESKTOP_API_SECRET: undefined, LH_ALLOWED_HOSTS: undefined };

function withEnv<T>(values: Record<string, string | undefined>, run: () => T): T {
	const saved = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
	for (const [key, value] of Object.entries(values)) {
		if (value === undefined) delete process.env[key];
		else process.env[key] = value;
	}
	try {
		return run();
	} finally {
		for (const [key, value] of Object.entries(saved)) {
			if (value === undefined) delete process.env[key];
			else process.env[key] = value;
		}
	}
}

async function withEnvAsync<T>(values: Record<string, string | undefined>, run: () => Promise<T>): Promise<T> {
	const saved = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
	for (const [key, value] of Object.entries(values)) {
		if (value === undefined) delete process.env[key];
		else process.env[key] = value;
	}
	try {
		return await run();
	} finally {
		for (const [key, value] of Object.entries(saved)) {
			if (value === undefined) delete process.env[key];
			else process.env[key] = value;
		}
	}
}

describe("pairing codes", () => {
	it("normalize spacing, dashes and case", () => {
		assert.equal(normalizePairingCode(" abcd-efgh jkmn-pqrs-tuvw-xyz2 "), normalized);
		assert.equal(pairingCodeMatches("abcdefghjkmnpqrstuvwxyz2", { LH_COMPANION_TOKEN: code }), true);
	});

	it("reject wrong, empty or truncated codes", () => {
		for (const supplied of ["ABCD-EFGH-JKMN-PQRS-TUVW-XYZ3", "", null, undefined, normalized.slice(0, -1)]) {
			assert.equal(pairingCodeMatches(supplied, { LH_COMPANION_TOKEN: code }), false, String(supplied));
		}
	});

	it("fail closed when the configured token is too short", () => {
		const env = { LH_COMPANION_TOKEN: "short" };
		assert.equal(pairingCodeMatches("short", env), false);
		assert.match(companionRefusal(new Request("http://192.168.1.20:3000/api/chats", { headers: { cookie: "lh_companion=SHORT" } }), env) ?? "", /misconfigured/);
	});
});

describe("companion mode", () => {
	it("is on only in browser-only mode with a token", () => {
		assert.equal(companionMode({}), false);
		assert.equal(companionMode({ LH_COMPANION_TOKEN: code }), true);
		assert.equal(companionMode({ LH_COMPANION_TOKEN: code, LH_DESKTOP_SERVER: "1" }), false);
	});

	it("refuses unpaired API requests, reads included", () => {
		const env = { LH_COMPANION_TOKEN: code };
		assert.match(browserAPIRefusal(new Request("http://192.168.1.20:3000/api/settings"), env) ?? "", /not paired/);
	});

	it("accepts the pairing cookie or header", () => {
		const env = { LH_COMPANION_TOKEN: code };
		const viaCookie = new Request("http://192.168.1.20:3000/api/settings", { headers: { cookie: `theme=dark; lh_companion=${normalized}` } });
		const viaHeader = new Request("http://192.168.1.20:3000/api/settings", { headers: { "x-learnharness-companion": code } });
		assert.equal(browserAPIRefusal(viaCookie, env), undefined);
		assert.equal(browserAPIRefusal(viaHeader, env), undefined);
	});

	it("still applies the Host and cross-site checks to paired requests", () => {
		const env = { LH_COMPANION_TOKEN: code };
		const rebind = new Request("http://rebind.attacker.example:3000/api/settings", { headers: { cookie: `lh_companion=${normalized}` } });
		assert.match(browserAPIRefusal(rebind, env) ?? "", /LH_ALLOWED_HOSTS/);
		const csrf = new Request("http://192.168.1.20:3000/api/chats", { method: "POST", headers: { cookie: `lh_companion=${normalized}`, origin: "https://evil.example" } });
		assert.match(browserAPIRefusal(csrf, env) ?? "", /Cross-site/);
	});

	it("leaves upstream browser-only behavior unchanged without a token", () => {
		assert.equal(browserAPIRefusal(new Request("http://192.168.1.20:3000/api/settings"), {}), undefined);
	});
});

describe("proxy in companion mode", () => {
	it("redirects unpaired page loads to /companion and lets paired ones through", () => {
		withEnv(companionEnv, () => {
			const unpaired = proxy(new NextRequest("http://192.168.1.20:3000/chat/abc"));
			assert.equal(unpaired.status, 307);
			assert.equal(unpaired.headers.get("location"), "http://192.168.1.20:3000/companion");
			const paired = proxy(new NextRequest("http://192.168.1.20:3000/chat/abc", { headers: { cookie: `lh_companion=${normalized}` } }));
			assert.equal(paired.headers.get("x-middleware-next"), "1");
		});
	});

	it("refuses unpaired non-GET page requests and unpaired API calls", () => {
		withEnv(companionEnv, () => {
			assert.equal(proxy(new NextRequest("http://192.168.1.20:3000/settings", { method: "POST" })).status, 403);
			assert.equal(proxy(new NextRequest("http://192.168.1.20:3000/api/chats")).status, 403);
		});
	});

	it("passes pages through untouched without companion mode", () => {
		withEnv({ ...companionEnv, LH_COMPANION_TOKEN: undefined }, () => {
			assert.equal(proxy(new NextRequest("http://localhost:3000/chat/abc")).headers.get("x-middleware-next"), "1");
		});
	});
});

describe("/companion pairing route", () => {
	function post(body: string, host = "192.168.1.20:3000") {
		return new Request(`http://${host}/companion`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", host }, body });
	}

	it("serves the form in companion mode and says so when it is off", async () => {
		await withEnvAsync(companionEnv, async () => {
			const res = companionPairingPage(new Request("http://192.168.1.20:3000/companion"));
			assert.equal(res.status, 200);
			assert.match(await res.text(), /name="code"/);
		});
		await withEnvAsync({ ...companionEnv, LH_COMPANION_TOKEN: undefined }, async () => {
			assert.equal(companionPairingPage(new Request("http://192.168.1.20:3000/companion")).status, 404);
		});
	});

	it("sets an HttpOnly cookie and redirects home on the right code", async () => {
		await withEnvAsync(companionEnv, async () => {
			const res = await companionPairingSubmit(post(`code=${encodeURIComponent("abcd efgh-jkmn-pqrs-tuvw-xyz2")}`));
			assert.equal(res.status, 303);
			assert.equal(res.headers.get("location"), "/");
			const cookie = res.headers.get("set-cookie") ?? "";
			assert.match(cookie, new RegExp(`^lh_companion=${normalized};`));
			assert.match(cookie, /HttpOnly/);
			assert.match(cookie, /SameSite=Lax/);
		});
	});

	it("refuses a wrong code without setting a cookie", async () => {
		await withEnvAsync(companionEnv, async () => {
			const res = await companionPairingSubmit(post("code=WRONG"));
			assert.equal(res.status, 401);
			assert.equal(res.headers.get("set-cookie"), null);
		});
	});

	it("refuses a rebinding Host", async () => {
		await withEnvAsync(companionEnv, async () => {
			const res = await companionPairingSubmit(post(`code=${code}`, "rebind.attacker.example:3000"));
			assert.equal(res.status, 403);
		});
	});
});
