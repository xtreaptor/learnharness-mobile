import { companionPairingPage, companionPairingSubmit } from "@/src/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Mobile fork: pairing for the iOS companion app. Outside the Proxy matcher on
// purpose (an unpaired device must reach it); it does its own Host check.
export function GET(request: Request) {
	return companionPairingPage(request);
}

export function POST(request: Request) {
	return companionPairingSubmit(request);
}
