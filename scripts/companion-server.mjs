#!/usr/bin/env node
// Mobile fork: serve LearnHarness to the iOS companion app.
//
//   npm run build            (once, and after pulling changes)
//   npm run companion        [-- --port 3000] [-- --reset] [-- --desktop-data [--force]]
//
// --desktop-data serves the installed desktop app's chats, graph, settings and
// API keys (its userData folder) instead of the repo's data/, so the phone and
// the desktop app share one library. It refuses while the desktop app is open
// (two servers must never write the same files); --force skips that check.
//
// Listens on every network interface, but every page and API request must
// carry the pairing code (see src/server/desktop-access.ts). The code is kept
// in <data root>/companion-token so paired phones stay paired across restarts;
// --reset makes a new one and unpairs every device.
import { randomInt } from "node:crypto";
import { spawn } from "node:child_process";
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, readlinkSync, writeFileSync } from "node:fs";
import { homedir, networkInterfaces } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const portIndex = args.indexOf("--port");
const port = portIndex >= 0 ? Number(args[portIndex + 1]) : Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
	console.error("--port must be a number between 1 and 65535.");
	process.exit(1);
}

if (!existsSync(path.join(root, ".next", "BUILD_ID"))) {
	console.error("No production build found. Run `npm run build` first.");
	process.exit(1);
}

// Unambiguous alphabet (no 0/O, 1/I/L): 31 symbols × 24 ≈ 119 bits.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newCode() {
	let code = "";
	for (let i = 0; i < 24; i++) code += ALPHABET[randomInt(ALPHABET.length)];
	return code;
}
const grouped = (code) => code.match(/.{1,4}/g).join("-");

// The desktop app's userData folder: Electron's appData + "LearnHarness"
// (electron/main.cjs sets the name; data/ and auth.json live inside).
function desktopUserData() {
	if (process.platform === "win32") return path.join(process.env.APPDATA ?? path.join(homedir(), "AppData", "Roaming"), "LearnHarness");
	if (process.platform === "darwin") return path.join(homedir(), "Library", "Application Support", "LearnHarness");
	const config = process.env.XDG_CONFIG_HOME && path.isAbsolute(process.env.XDG_CONFIG_HOME) ? process.env.XDG_CONFIG_HOME : path.join(homedir(), ".config");
	return path.join(config, "LearnHarness");
}

// True while the desktop app runs: Chromium holds a lock in its user-data dir
// (Windows: an exclusively opened "lockfile"; Linux/macOS: a "SingletonLock"
// symlink to "<host>-<pid>"; a stale one from a crash points at a dead pid).
function desktopAppRunning(userData) {
	if (process.platform === "win32") {
		const lock = path.join(userData, "lockfile");
		if (!existsSync(lock)) return false;
		try {
			closeSync(openSync(lock, "r+"));
			return false;
		} catch (error) {
			return error.code === "EBUSY" || error.code === "EPERM" || error.code === "EACCES";
		}
	}
	let target;
	try {
		target = readlinkSync(path.join(userData, "SingletonLock"));
	} catch {
		return false;
	}
	const pid = Number(target.split("-").pop());
	if (!Number.isInteger(pid) || pid <= 0) return true;
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return error.code === "EPERM";
	}
}

if (args.includes("--desktop-data")) {
	const userData = desktopUserData();
	if (!existsSync(path.join(userData, "data"))) {
		console.error(`No desktop app data found at ${path.join(userData, "data")}.`);
		console.error("Open the LearnHarness desktop app once, or run without --desktop-data.");
		process.exit(1);
	}
	if (!args.includes("--force") && desktopAppRunning(userData)) {
		console.error("The LearnHarness desktop app is running. Quit it first: two servers must not write the same chats.");
		console.error("(If it isn't running, a crash may have left its lock behind. Add --force.)");
		process.exit(1);
	}
	process.env.LH_DATA_DIR = path.join(userData, "data");
	process.env.LH_AUTH_FILE = path.join(userData, "auth.json");
	console.log(`Using the desktop app's library: ${userData}`);
}

const dataRoot = process.env.LH_DATA_DIR ? path.resolve(process.env.LH_DATA_DIR) : path.join(root, "data");
const tokenFile = path.join(dataRoot, "companion-token");
let code = process.env.LH_COMPANION_TOKEN?.trim();
if (!code) {
	if (!args.includes("--reset") && existsSync(tokenFile)) code = readFileSync(tokenFile, "utf8").trim();
	if (!code) {
		code = newCode();
		mkdirSync(dataRoot, { recursive: true });
		writeFileSync(tokenFile, `${code}\n`, { mode: 0o600 });
		try { chmodSync(tokenFile, 0o600); } catch { /* Windows: ACLs, not modes */ }
	}
}
if (code.replace(/[\s-]/g, "").length < 20) {
	console.error("LH_COMPANION_TOKEN must be at least 20 characters.");
	process.exit(1);
}

const addresses = Object.values(networkInterfaces())
	.flat()
	.filter((net) => net && net.family === "IPv4" && !net.internal)
	.map((net) => `http://${net.address}:${port}`);

console.log("\nLearnHarness companion server");
console.log("─────────────────────────────");
console.log(`Pairing code:  ${grouped(code.replace(/[\s-]/g, "").toUpperCase())}`);
console.log("Server address (enter one in the iOS app):");
for (const address of addresses.length ? addresses : [`http://<this computer's IP>:${port}`]) console.log(`  ${address}`);
console.log("\nAnyone with the pairing code who can reach this port can use your keys.");
console.log("Plain HTTP is unencrypted: use it on a network you trust, or over Tailscale.\n");

const env = { ...process.env, LH_COMPANION_TOKEN: code };
delete env.LH_DESKTOP_SERVER;
delete env.LH_DESKTOP_API_SECRET;
const next = path.join(root, "node_modules", "next", "dist", "bin", "next");
const child = spawn(process.execPath, [next, "start", "-H", "0.0.0.0", "-p", String(port)], { cwd: root, env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (status, signal) => process.exit(signal ? 1 : (status ?? 0)));
