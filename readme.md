<div align="center">

<img src="assets/images/icon.png" width="112" alt="Prysm app icon" />

# 📺 Prysm

**Your playlists. Your streams. Your screen.**

A modern, lightweight **M3U &amp; Xtream Codes IPTV player** for Android and Android TV — with a purpose-built native playback engine and an interface that feels at home on a 10-foot screen.

[![Download the latest APK](https://img.shields.io/badge/Download-Latest%20APK-3DDC84?style=for-the-badge&logo=android&logoColor=white)](../../releases/latest)
[![Visit prysmplayer.com](https://img.shields.io/badge/Website-prysmplayer.com-1E88E5?style=for-the-badge&logo=googlechrome&logoColor=white)](https://prysmplayer.com)

[![Platform](https://img.shields.io/badge/Platform-Android%20%7C%20Android%20TV-3DDC84?logo=android&logoColor=white)](#-supported-platforms)
[![Framework](https://img.shields.io/badge/Framework-Expo%20SDK%2058%20%7C%20React%20Native-000020?logo=expo&logoColor=white)](#-tech-stack)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.x-3178C6?logo=typescript&logoColor=white)](#-tech-stack)
[![Version](https://img.shields.io/badge/version-1.5.2-blue.svg)](../../releases)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](#-license)
[![GitHub stars](https://img.shields.io/github/stars/dereferencex/prysm?style=flat&logo=github)](https://github.com/dereferencex/prysm/stargazers)
![GitHub Downloads (all assets, all releases)](https://img.shields.io/github/downloads/dereferencex/prysm/total?style=flat)

[**Features**](#-features) · [**Screenshots**](#-screenshots) · [**Install**](#-install) · [**Build**](#-build-from-source) · [**Contributing**](#-contributing)

</div>

---

## 💡 Why Prysm?

- ⚡ **Fast with big playlists** — virtualized lists and a native player keep 10,000+ channels smooth.
- 🎬 **Native playback engine** — Media3/ExoPlayer with a VLC fallback, hardware or software decoding, and HLS, DASH &amp; MSS support.
- 📺 **Made for the couch** — a true 3-column Android TV layout with full D-pad and remote navigation.
- 🗂️ **Every source in one place** — M3U, M3U8, PLS, XSPF, JSON, Xtream Codes, direct URLs and local files.
- 📅 **EPG that keeps up** — Now/Next on every channel, a full program guide, and large XMLTV feeds that don't freeze.
- 🔐 **DRM without the fuss** — Widevine, PlayReady and ClearKey, with automatic extraction from the manifest.
- 🎨 **Looks like your device** — Material You, Light/Dark/Pitch Black, and adjustable text size.

**Free, open source (MIT), and yours to keep.** No account, no bundled content, no subscriptions — Prysm is just the player.

---

## ✨ Features

<table>
<tr>
<td width="50%" valign="top">

### 📡 Playlists

- **M3U / M3U8 / PLS / XSPF / JSON** support
- **Xtream Codes** — connect with a server URL, username and password; import live channels and categories
- Load from **URL or local file**
- **Multiple playlists** — save, switch, and manage
- **Auto-refresh** — off, 5 min, 15 min, daily, or custom
- Fast channel browsing backed by **FlashList** virtualization
- **Categories** with filtering + remembered last category

### 🎬 Playback

- Custom **native player** — Media3/ExoPlayer with **VLC fallback**
- Switch engines **globally or per-channel**
- **HLS**, **DASH (MPD)**, **Smooth Streaming (MSS/ISM)**
- **Quality selection** — auto or forced, plus manifest-derived ladders
- **Aspect ratio**, audio track &amp; subtitle track selection
- Live + VOD scrubbing, **recent channels**, in-player **favorites**
- **Picture-in-Picture** &amp; **background audio**

### 🔐 DRM

- **Widevine**, **PlayReady**, **ClearKey**
- License server URL **or** embedded license key
- Custom DRM headers, certificate URL, raw **PSSH**
- **Auto-extracts DRM** from the manifest when the playlist omits it

</td>
<td width="50%" valign="top">

### 📅 EPG (XMLTV)

- **Auto-detected** from M3U `tvg-id` / `x-tvg-url`
- **Now / Next** on channel cards and in the player
- Full **program guide** — grid on TV, list on mobile
- Handles **large gzip-compressed** XMLTV feeds without freezing
- Manual EPG source + one-tap refresh

### 📡 Network Stream Player

- Play **any URL directly** — no playlist needed
- Custom HTTP headers: **Cookie, Referer, Origin**
- **User-Agent** presets
- Full **DRM** configuration on the fly

### 🎨 Themes

- **Dark**, **Light**, and true **Pitch Black** (AMOLED)
- **Material You** dynamic color _(Android 12+)_
- **Manual seed color** — pick a base color for the whole app
- Adjustable **text size**

### 📺 Android TV

- **3-column layout** with a live _Now Showing_ panel + top navigation
- Full **D-pad / remote** navigation with clear focus rings

</td>
</tr>
</table>

### 🧰 Also included

- **In-app updater** — check for and install new APKs without leaving the app
- **In-app log viewer** + crash handler for painless bug reports
- **Per-ABI APKs** — `arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`, plus a universal build

---

## 📱 Screenshots

### Mobile

<table>
<tr>
<td align="center" valign="top" width="33%"><img src="screenshots/channels-dark.jpg" width="230" alt="Channels with now/next EPG"/><br><sub><b>Channels</b> — now/next on cards</sub></td>
<td align="center" valign="top" width="33%"><img src="screenshots/epg-dark.jpg" width="230" alt="Program guide"/><br><sub><b>Program guide</b></sub></td>
<td align="center" valign="top" width="33%"><img src="screenshots/favorites-dark.jpg" width="230" alt="Favorites"/><br><sub><b>Favorites</b></sub></td>
</tr>
<tr>
<td align="center" valign="top" width="33%"><img src="screenshots/channels-light.jpg" width="230" alt="Channels light theme"/><br><sub><b>Light theme</b></sub></td>
<td align="center" valign="top" width="33%"><img src="screenshots/settings-dark.jpg" width="230" alt="Settings"/><br><sub><b>Settings</b></sub></td>
<td align="center" valign="top" width="33%"><img src="screenshots/player-light.jpg" width="230" alt="Player light"/><br><sub><b>Player</b> — light</sub></td>
</tr>
</table>

<p align="center">
  <img src="screenshots/player-landscape.jpg" width="640" alt="Prysm player in landscape"/><br>
  <sub><b>Player</b> — landscape</sub>
</p>

<details>
<summary><b>More mobile screenshots</b></summary>
<br>

<table>
<tr>
<td align="center" valign="top" width="33%"><img src="screenshots/epg-light.jpg" width="230" alt="Program guide light"/><br><sub>Guide — light</sub></td>
<td align="center" valign="top" width="33%"><img src="screenshots/categories.jpg" width="230" alt="Categories"/><br><sub>Categories</sub></td>
<td align="center" valign="top" width="33%"><img src="screenshots/add-playlist.jpg" width="230" alt="Add playlist"/><br><sub>Add playlist</sub></td>
</tr>
</table>

<p align="center">
  <img src="screenshots/player-settings.jpg" width="640" alt="Player settings"/><br>
  <sub>Player settings</sub>
</p>

</details>

---

## 🚀 Install

Prysm is distributed as a signed APK through **GitHub Releases**. It takes about a minute to get streaming:

1. **Download the APK** that matches your device.
2. **Install it** — allow installs from your browser or file manager if prompted.
3. **Add your source** — an M3U URL, a local file, or your Xtream Codes login.

[![Download the latest APK](https://img.shields.io/badge/Download-Latest%20APK-3DDC84?style=for-the-badge&logo=android&logoColor=white)](../../releases/latest)

| APK                               | Best for                                                     |
| :-------------------------------- | :----------------------------------------------------------- |
| `prysm-<version>-arm64-v8a.apk`   | Most modern phones, tablets &amp; TV boxes **(recommended)** |
| `prysm-<version>-armeabi-v7a.apk` | Older 32-bit ARM devices                                     |
| `prysm-<version>-x86_64.apk`      | x86_64 emulators &amp; some Chromebooks                      |
| `prysm-<version>-x86.apk`         | 32-bit x86 emulators                                         |
| `prysm-<version>-universal.apk`   | When you're unsure — contains every ABI                      |

> **Android TV:** install the same APK, then add Prysm to your home screen from the TV launcher's **Apps** row.

### 🎯 Supported Platforms

| Platform                        | Status             |
| :------------------------------ | :----------------- |
| 🤖 **Android** (phone / tablet) | ✅ Fully supported |
| 📺 **Android TV**               | ✅ Fully supported |
| 🍎 iOS                          | ❌ Not a target    |
| 🌐 Web                          | ❌ Not a target    |

---

## 🏗️ Build from Source

### 📋 Requirements

- **Node.js** 18+
- **JDK 21** &amp; **Android Studio** (for an emulator or a physical device)

### 📦 Setup

```bash
git clone https://github.com/dereferencex/prysm.git
cd prysm
npm install
```

### ▶️ Run

```bash
npm start          # Expo dev server
npm run android    # Build & install on a connected device/emulator
```

### 📡 Add a playlist

On the setup screen, choose **Xtream Codes** and enter your provider's server URL,
username and password. Prysm validates the account and loads its live channels
and categories. To use an existing playlist instead, choose **Playlist URL** or
import a local M3U file.

### 📦 Build a release APK

```bash
npx expo prebuild --no-install
cd android && ./gradlew assembleRelease
```

Per-ABI APKs land in `android/app/build/outputs/apk/release/`. Pushing a `v*` tag
also triggers the **[GitHub Actions workflow](.github/workflows/build-apk.yml)**, which
builds, signs, and publishes every ABI to the release automatically.

---

## 🛠️ Tech Stack

<details>
<summary><b>Show stack &amp; native modules</b></summary>
<br>

| Layer      | Choice                                                       |
| :--------- | :----------------------------------------------------------- |
| Framework  | **Expo SDK 58** · React Native (`react-native-tvos` fork)    |
| Language   | **TypeScript** · **Kotlin**                                  |
| Navigation | React Navigation 7                                           |
| Lists      | **FlashList** virtualization                                 |
| Player     | **Custom native module** — Media3/ExoPlayer + VLC (`libvlc`) |
| Styling    | Theme system + `@material/material-color-utilities`          |
| State      | React Context · TanStack React Query                         |
| Storage    | AsyncStorage                                                 |
| Validation | Zod                                                          |

### 📂 Native modules

Prysm ships its own Expo modules rather than leaning on config plugins alone:

| Module                                   | Purpose                                                         |
| :--------------------------------------- | :-------------------------------------------------------------- |
| [`tv-player`](modules/tv-player)         | ExoPlayer/VLC engine, DRM, PiP, background audio, media session |
| [`tv-channel`](modules/tv-channel)       | Android TV launcher banner &amp; home-row channel tiles         |
| [`dynamic-color`](modules/dynamic-color) | Material You wallpaper colors on Android 12+                    |
| [`crash-handler`](modules/crash-handler) | Native crash capture                                            |
| [`logcat-reader`](modules/logcat-reader) | In-app log viewer                                               |

</details>

---

## 🤝 Contributing

Prysm is open source and built in public. Contributions of every size are welcome — bug reports, documentation, translations, and code.

1. Fork the repository
2. Create a feature branch — `git checkout -b feature/AmazingFeature`
3. Commit your changes — `git commit -m "feat(scope): description"`
4. Open a pull request

Please **open an issue first** for major changes or refactors so we can align on direction.

> Run `npm run check:types` and `npm run lint` before opening a PR.

### ⭐ Enjoying Prysm?

If Prysm makes your setup better, **star the repo** — it helps other cord-cutters find it and keeps the project moving. You can also support development with a coffee on Ko-fi.

[![Star Prysm on GitHub](https://img.shields.io/badge/Star-Prysm%20on%20GitHub-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/dereferencex/prysm/stargazers)
[![Support Prysm on Ko-fi](https://img.shields.io/badge/Support%20Prysm-Ko--fi-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white)](https://ko-fi.com/dereferencex)

---

## ⚠️ Disclaimer

**Prysm is a media player only.** It does not provide, host, or distribute any content,
streams, or playlists. Users must supply their own legally obtained IPTV sources. Prysm
is not affiliated with, endorsed by, or connected to any content provider.

---

## 📄 License

Licensed under the [MIT License](LICENSE).

---

<div align="center">

**Enjoying Prysm?** Give it a ⭐ on GitHub, or [buy me a coffee on Ko-fi](https://ko-fi.com/dereferencex) — it helps more than you'd think.

Built with 💙 by [**dereferencex**](https://github.com/dereferencex)

</div>
