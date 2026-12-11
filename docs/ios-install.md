# Install LearnHarness Beta on your iPhone (free)

This guide gets LearnHarness onto your iPhone or iPad without a paid Apple
Developer account. It takes about 20 minutes the first time.

**How it works:** LearnHarness keeps running on your computer, which holds your
API keys, chats and knowledge graph. The iPhone app connects to it. Your computer
has to be on while you use the app.

**You need:**
- A Windows PC or Mac (these steps use Windows)
- An iPhone or iPad and its USB cable
- A free Apple ID. A spare one made just for sideloading works fine.
- [Node.js](https://nodejs.org) 24 or newer, and [Git](https://git-scm.com)

---

## Part 1: Set up LearnHarness on your computer (once)

Open PowerShell and run:

```powershell
git clone https://github.com/xtreaptor/learnharness-mobile.git
cd learnharness-mobile
npm ci
npm run plugins:setup
npm run build
```

`npm run build` takes several minutes. Run it again whenever you pull new changes.

## Part 2: Start the companion server

In the `learnharness-mobile` folder, run:

```powershell
npm run companion
```

- If Windows Firewall asks, allow Node.js on **private networks**.
- It prints a **pairing code** and the **server address**, for example
  `http://192.168.1.20:3000`. Keep this window open: the app only works while
  it runs.
- The code stays the same across restarts. `npm run companion -- --reset` makes a
  new one and unpairs all devices.

## Part 3: Install the app with Sideloadly

[Sideloadly](https://sideloadly.io) signs the app with your Apple ID and installs
it over the cable.

1. **Install iTunes** from [apple.com](https://www.apple.com/itunes/) or the
   Microsoft Store. Sideloadly needs it to talk to the iPhone. Open it once.
2. **Install Sideloadly** from [sideloadly.io](https://sideloadly.io).
3. **Download the app file.** Get `LearnHarnessBeta-unsigned.ipa` from the
   [ios-beta release](https://github.com/xtreaptor/learnharness-mobile/releases/tag/ios-beta)
   onto your PC.
4. **Connect the iPhone** with the cable, unlock it, and tap **Trust** if asked.
5. **In Sideloadly:**
   - Drag the `.ipa` into the window.
   - Pick your iPhone under *iDevice*.
   - Enter your Apple ID.
   - Click **Start**.
   - When asked, enter the Apple ID password, and the verification code if you
     use two-factor authentication.
   - Wait for **"Done"**.
6. **On the iPhone:**
   - **Trust the developer profile:** Settings → General → **VPN & Device
     Management** → your Apple ID → **Trust**.
   - **Turn on Developer Mode** if iOS asks: Settings → Privacy & Security →
     **Developer Mode** → On, then restart. The option only appears after a
     sideloaded app is installed. It's at the very bottom of the page.
   - Open **LearnHarness Beta**.

## Part 4: Pair the app

1. Enter the **server address** and **pairing code** from Part 2. Your iPhone must
   be on the **same Wi-Fi** as the computer.
2. Tap **Pair and connect**.
3. On first use, tap **Add a provider key** to set up your AI provider.

Next time it connects automatically. To switch servers, reopen the app and tap
**Change server** while it says "Connecting…".

---

## Use it away from home (optional)

1. Install [Tailscale](https://tailscale.com/download) on the computer and the
   iPhone, and sign in to both with the same account.
2. In the app, use the computer's Tailscale address: `http://100.x.y.z:3000`.
   Pair with the same code.

This works anywhere your phone has internet, and Tailscale encrypts the
connection. Don't open a port on your router instead: that would put LearnHarness
on the open internet.

## Keeping it running: the 7-day limit

With a free Apple ID, Apple makes sideloaded apps **expire after 7 days**, and you
can have at most 3 at once.

- **To renew,** connect the iPhone and click **Start** in Sideloadly again with the
  same `.ipa` and Apple ID, before the 7 days are up.
- Sideloadly also offers automatic refresh in its settings. Check its
  documentation for how it works on your setup.
- **An expired app keeps its data.** Reinstall it over itself and it opens still
  paired. If you delete it, pair again with the same code.

## Updating the app

When a new version is built, it replaces the file on the
[ios-beta release](https://github.com/xtreaptor/learnharness-mobile/releases/tag/ios-beta).
Download it and repeat Part 3, step 5. Your pairing is kept.

To build a new version yourself: on GitHub, go to **Actions → iOS beta → Run
workflow**.

---

## Troubleshooting

**The app can't reach the server.**
- Check that `npm run companion` is still running, and that the phone is on the
  same Wi-Fi (or on Tailscale).
- Check that Windows Firewall allows Node.js on private networks.
- Try the address in Safari on the phone. If Safari can't open it either, the
  problem is the network, not the app.

**"This device is not paired" or the pairing page appears again.**
The code was reset with `--reset`. Enter the new code that `npm run companion`
prints.

**Developer Mode isn't in Settings.**
It only appears after a sideloaded app has been installed. Install the app first,
then look at the very bottom of Settings → Privacy & Security.

**Dictation doesn't work in the app.**
iOS only allows the microphone on HTTPS pages, and the companion server uses
plain HTTP. Typing works normally.

### Using AltStore instead of Sideloadly

[AltStore](https://altstore.io) also works for some setups. On the PC where this
guide was tested, it failed, and Sideloadly worked. If you try it:

- **The AltServer icon doesn't appear.** AltServer has no window, only an icon
  near the clock, which Windows 11 often hides. Go to Settings → Personalization →
  Taskbar → **Other system tray icons** and switch **AltServer** on. Taskbar mods
  such as Windhawk's *Taskbar Styler* can hide the icon area completely.
- **Clicking the shortcut again starts another AltServer.** Make sure only one is
  running (check Task Manager). Two copies can interfere with each other.
- **"Failed to verify code signature … 0xe8008018 (The identity used to sign the
  executable is no longer valid.)"** In our test this didn't go away after running
  AltServer as administrator, removing a duplicate AltServer, or switching Apple
  IDs. Use Sideloadly instead.
- **AltStore shows as "archived" and says its integrity can't be verified.** The
  install failed partway. Delete the icon (long-press → Remove App → Delete App)
  before trying again.
