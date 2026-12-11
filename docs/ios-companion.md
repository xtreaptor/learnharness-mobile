# iOS companion app (beta)

LearnHarness Beta for iPhone and iPad is a **companion app**. It doesn't run the
agent on the phone: LearnHarness keeps running on your Mac or PC, which holds your
keys, chats and knowledge graph, and the app connects to it over your network.

The server needs Node.js, the local filesystem and native modules (on-device
dictation, the research browser), none of which run on iOS. So everything still
happens on your computer, and the phone gives you the lessons, practice and graph
wherever you are in the house, or anywhere over Tailscale.

## 1. Run the companion server on your computer

From a source checkout of this repository:

```sh
npm ci
npm run plugins:setup
npm run build          # again after every pull
npm run companion      # optional: -- --port 4000, -- --reset
```

It prints a **pairing code** and the **server addresses** for this computer:

```
Pairing code:  K7QM-2RTX-…
Server address (enter one in the iOS app):
  http://192.168.1.20:3000
```

Set up your models once in a browser on the computer (`http://localhost:3000`, after
pairing with the same code) or from the phone.

- The code is saved in `data/companion-token` (or under `LH_DATA_DIR`), so paired
  devices stay paired across restarts. `npm run companion -- --reset` makes a new
  code and unpairs every device.
- On Windows, allow Node.js through the firewall on **private** networks when asked.
- You can set your own code with `LH_COMPANION_TOKEN` (at least 20 characters).

## 2. Pair the app

Open LearnHarness Beta, enter the server address and pairing code, and tap
**Pair and connect**. The app then loads LearnHarness from your computer. Next time
it connects automatically. To switch servers, reopen the app and tap **Change
server** while it says "Connecting…".

## Security

Companion mode adds a login that upstream's browser-only mode doesn't have:

- Every page and API request must carry the pairing code: in an HttpOnly cookie
  that `/companion` sets, or the `x-learnharness-companion` header. Unpaired page
  loads redirect to `/companion`, and unpaired API calls get 403.
- Upstream's Host check (DNS rebinding) and cross-site write check still apply.
- **Anyone with the code who can reach the port can use your provider keys** and
  read your chats. Treat it like a password.
- **Plain HTTP isn't encrypted.** Someone on the same Wi-Fi could read traffic,
  including the code. Use a network you trust, or use [Tailscale](https://tailscale.com):
  its traffic is encrypted, and it works away from home. Use the computer's
  Tailscale IP (`100.x.y.z`). For a MagicDNS name, add it to `LH_ALLOWED_HOSTS`.
- Without `LH_COMPANION_TOKEN`, `npm run dev`/`npm start` and the desktop app behave
  exactly as upstream.

Implementation: `src/server/desktop-access.ts` (`companionRefusal`),
`src/server/companion-pairing.ts`, `proxy.ts`, `scripts/companion-server.mjs`.
Tests: `tests/companion-access.test.ts`.

## Known beta limitations

- The UI is the desktop UI. On phones the sidebar starts closed and closes after
  you pick a session, so it acts like a drawer. Other screens (settings, the graph)
  aren't laid out for small screens yet. An iPad is the best experience for now.
- File attachments by path (a desktop-app feature) aren't available. Subscription
  sign-ins that need the desktop app's browser aren't either. Use API keys,
  or connect subscriptions from the computer.
- Your computer must be on and running `npm run companion`.

## Building and TestFlight

The app lives in [`mobile/`](../mobile): a [Capacitor](https://capacitorjs.com) shell.
`mobile/www/index.html` is the pairing screen, and `mobile/ios/` is the Xcode project.
Bundle ID `io.github.xtreaptor.learnharness`, set in `mobile/capacitor.config.json` and
the Xcode project.

**On a Mac:** `cd mobile && npm ci && npx cap sync ios && npx cap open ios`, then run
it from Xcode.

**Without a Mac:** the [`iOS beta` workflow](../.github/workflows/ios.yml) runs on
GitHub's macOS runners (free for public repositories). Every push touching
`mobile/` builds an unsigned `LearnHarnessBeta-unsigned.ipa`, kept as a run artifact.

### Free: sideload with AltStore or SideStore

No paid developer account is needed: these tools sign the app with your normal
Apple ID when they install it.

1. Get the IPA. Actions → iOS beta → **Run workflow** (keep "Publish" ticked). The file
   then appears on the [`ios-beta` pre-release](https://github.com/xtreaptor/learnharness-mobile/releases/tag/ios-beta),
   which you can open on the phone. Or download it from any run's artifacts (zipped).
2. Install [AltStore](https://altstore.io) (AltServer runs on Windows and macOS) or
   [SideStore](https://sidestore.io) on your iPhone, following their guides. Sign in
   with your Apple ID when asked. A secondary Apple ID works too.
3. Install the IPA. In AltStore or SideStore, open My Apps → **+** and pick the
   downloaded `.ipa`. With AltServer on Windows, you can also shift-click its tray icon → Sideload .ipa.
4. On the iPhone, turn on Settings → Privacy & Security → **Developer Mode** if iOS
   asks for it, then open the app.

Free Apple ID limits, set by Apple: an installed app **expires after 7 days**
unless refreshed, and you can have at most 3 sideloaded apps. AltStore and SideStore
refresh in the background (AltStore needs AltServer running on the same Wi-Fi;
SideStore refreshes on the phone). An expired app keeps its data: refresh it, or
install the IPA again over it, and it opens still paired. If you delete the app,
pair it again with the same code.

### Paid: TestFlight

To ship to TestFlight:

1. Join the [Apple Developer Program](https://developer.apple.com/programs/).
2. In [App Store Connect](https://appstoreconnect.apple.com), create an app with bundle ID
   `io.github.xtreaptor.learnharness` (register the identifier under Certificates,
   Identifiers & Profiles if it isn't offered).
3. Under Users and Access → Integrations → App Store Connect API, create a **team key**
   with the **Admin** role. Cloud-managed signing needs it to create the distribution
   certificate. Download the `.p8` file (you can only do this once).
4. In this GitHub repository, go to Settings → Secrets and variables → Actions and add:
   - `APP_STORE_CONNECT_API_KEY_ID`: the key ID
   - `APP_STORE_CONNECT_ISSUER_ID`: the issuer ID shown above the keys list
   - `APP_STORE_CONNECT_API_KEY_P8`: the full contents of the `.p8` file
   - `APPLE_TEAM_ID`: your 10-character team ID (Membership details)
5. Actions → iOS beta → Run workflow, with **Sign and upload to TestFlight** checked.
   The build number is the workflow run number. After Apple finishes processing, add
   yourself as a tester in TestFlight.

For the first build, App Store Connect may ask you to complete export compliance.
The app declares no non-exempt encryption (`ITSAppUsesNonExemptEncryption = NO`).
