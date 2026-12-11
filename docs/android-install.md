# Install LearnHarness Beta on Android

The Android app works like the [iPhone app](ios-install.md): LearnHarness keeps
running on your computer, which holds your chats, knowledge graph and keys, and
the app connects to it. No Google account or Play Store needed: you install the
APK file directly. There's no 7-day limit.

## 1. Run LearnHarness on your computer

Follow **Parts 1 and 2** of the [iPhone guide](ios-install.md): set up the repository
(Windows, Linux including Gentoo, or macOS), then run:

```sh
npm run companion                  # or: npm run companion -- --desktop-data
```

Note the **pairing code** and **server address** it prints.

## 2. Install the app

### Option A: with Obtainium (recommended: automatic updates)

[Obtainium](https://obtainium.imranr.dev) installs apps straight from GitHub releases
and keeps them up to date. You don't need an account.

1. **Install Obtainium.** On your phone, download **`app-release.apk`** from
   [Obtainium's latest release](https://github.com/ImranR98/Obtainium/releases/latest)
   and install it. It's the universal version that works on every phone. Obtainium is
   also on [F-Droid](https://f-droid.org/packages/dev.imranr.obtainium.fdroid/).
2. **Add LearnHarness.** In Obtainium, go to **Add App**. In the source URL field,
   enter:
   ```
   https://github.com/xtreaptor/learnharness-mobile
   ```
   Leave the other settings at their defaults. In particular, leave the option to
   include **pre-releases** off: the iPhone build is a pre-release and isn't meant
   for Android. Then tap **Add**. If something looks different, see
   [Obtainium's wiki](https://wiki.obtainium.imranr.dev/).
3. **Install.** Tap **Install**. The first time, Android asks to allow installs from
   Obtainium: turn on **Allow from this source** and go back.
4. **Updates arrive by themselves.** Obtainium checks in the background and notifies
   you when a new build is out. Tap **Update**. Your pairing is kept.

If Google Play Protect warns about an unknown app, tap **More details** → **Install
anyway**. It warns because the app isn't from the Play Store, not because anything
was found in it.

### Option B: download the APK yourself

1. On your phone, open the
   [latest release](https://github.com/xtreaptor/learnharness-mobile/releases/latest)
   and tap **LearnHarnessBeta.apk**.
2. Open the download. Android asks to allow installs from your browser: tap
   **Settings** → turn on **Allow from this source** → go back.
3. Tap **Install**. If Play Protect warns, tap **More details** → **Install anyway**.

For updates, repeat these steps with the newest release.

## 3. Pair

Open **LearnHarness Beta**, enter the server address and pairing code, and tap
**Pair and connect**. Your phone must be on the same Wi-Fi as the computer, or
use Tailscale (below).

Next time it connects automatically. To switch servers, reopen the app and tap
**Change server** while it says "Connecting…".

## Away from home

Install [Tailscale](https://tailscale.com/download) on the computer and the phone
(same account), and use the computer's address `http://100.x.y.z:3000` in the app.

## Updates

Each published build is a new release named `android-v0.1.<build>`, and the app's
version number matches it (`0.1.<build>`). That's how Obtainium recognizes a new
version. With Option B, install the newest release over the old app. Either way,
your pairing is kept.

If Android or Obtainium says **"App not installed"** or reports a signature
conflict, the new build was signed with a different key. Each release's notes say
whether it was. Uninstall the old app first, then pair again with the same code.
To avoid this, the repository owner sets up a permanent signing key once (below).
Obtainium can only update automatically once that's done.

## For the repository owner

**Build and publish:** on GitHub, go to Actions → **Android beta** → Run workflow
(keep "Publish" ticked). It takes a few minutes on GitHub's free Linux runners, and:
- creates the release `android-v0.1.<run>`, marked **latest**, which Obtainium and
  the "latest release" link pick up;
- updates the older fixed `android-beta` pre-release link.

Every push that changes `mobile/` also builds an APK as a run artifact, without
publishing it.

**Permanent signing key (once):** without it, every build is signed with a
throwaway key, so updates need an uninstall. On Windows, with a Java JDK and the
GitHub CLI installed, run:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/android-signing-setup.ps1
```

It creates the key in `~/.learnharness/` (outside the repository) and stores it
as the `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PASSWORD` secrets. **Back up
that folder.** If the key is lost, the next build can't update installed apps.

**Build locally:** with Android Studio or the Android SDK and JDK 21:

```sh
cd mobile
npm ci
npx cap sync android
cd android && ./gradlew assembleRelease
```

## Known limitations

- Dictation doesn't work. Android, like iOS, only allows the microphone on HTTPS
  pages, and the companion server uses plain HTTP.
- On phones the sidebar acts as a drawer. Other screens aren't laid out for small
  screens yet. Tablets work best.
