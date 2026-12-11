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

## 2. Install the APK

1. On your phone, open the
   [android-beta release](https://github.com/xtreaptor/learnharness-mobile/releases/tag/android-beta)
   and tap **LearnHarnessBeta.apk** to download it.
2. Open the download. Android asks to allow installs from your browser: tap
   **Settings** → turn on **Allow from this source** → go back.
3. Tap **Install**.
4. **If Google Play Protect warns about an unknown app:** tap **More details** →
   **Install anyway**. It warns because the app isn't from the Play Store, not because
   anything was found in it.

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

A new build replaces the file on the
[android-beta release](https://github.com/xtreaptor/learnharness-mobile/releases/tag/android-beta).
Download and install it over the old app: your pairing is kept.

If Android says **"App not installed"** or reports a signature conflict, the new
build was signed with a different key. Uninstall the old app first, then pair
again with the same code. To avoid this, the repository owner sets up a permanent
signing key once (below).

## For the repository owner

**Build and publish:** on GitHub, go to Actions → **Android beta** → Run workflow
(keep "Publish" ticked). It takes a few minutes on GitHub's free Linux runners. Every
push that changes `mobile/` also builds an APK as a run artifact.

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
