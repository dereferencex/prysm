# Changelog

All notable changes to Prysm are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versioning: [SemVer](https://semver.org/).

---

## [Unreleased]

## [1.5.3] — 2026-12-08

### Fixed
- **Large playlists now save completely** — raised the Android AsyncStorage cap
  from 6 MB to 256 MB so 50k+ channel playlists no longer stop mid-save with
  `SQLITE_FULL`. Thanks to [@pgfsim](https://github.com/pgfsim) for the
  contribution.
- **VLC engine no longer crashes on launch in release builds** — R8 stripped the
  libvlc classes that JNI resolves by name, so selecting VLC as the player
  engine exited the whole app. The keep rules are now shipped as real consumer
  rules and injected into the generated `proguard-rules.pro`.
- VLC no longer crashes when the TextureView surface is destroyed during a back
  gesture or view teardown.
- Dynamic color no longer derives a random vivid accent from near-black or
  near-gray wallpapers; the most chromatic wallpaper seed is preferred and
  low-chroma seeds stay neutral.
- Entering playback uses the same slide transition regardless of the
  always-landscape setting.

## [1.5.2] — 2026-12-06

### Added
- **Always Landscape** playback option for watching every channel in landscape.
- An opt-in setting to show the seek bar on live streams with a seekable window.
- **Donation link** in Settings.
- **App-wide motion** with reduced-motion support across buttons, cards, focus,
  and screen transitions.

### Changed
- Updated the app logo, launcher icons, Android TV banner, and fallback theme colors.
- Improved log diagnostics with explicit native capture status, restart recovery,
  clearer filtering, and direct copy / text export actions.
- Added an Auto / hardware / software decoder preference for ExoPlayer and VLC.
- Removed manual TV interface selection; TV layouts now follow device detection.
- Updated Expo SDK 58 dependencies and resolved audit findings.

### Fixed
- System media controls now show the current channel's title, artist, and artwork.
- Corrected Picture-in-Picture source bounds and video sizing, and smoothed the
  PiP entry/exit transitions.
- Fixed player retry and engine fallback state.
- Applied DRM license headers correctly, improved DRM diagnostics, and scoped
  M3U DRM metadata to its own entry.
- Improved ExoPlayer buffering resilience and fixed radio stream cutouts by using
  native user agents.
- Moved the LIVE badge to the left of the progress row and hid elapsed/duration
  labels for live channels, even if the stream reports a finite duration.
- Hid the live seek bar when it is disabled.
- Added slide-out transitions when leaving playback and avoided pausing the
  native player before its view cleanup to prevent exit flicker.
- Fixed the logcat reader's coroutine activity check.

## [1.5.1] — 2026-11-28

### Added
- **Xtream Codes login** — add playlists with server URL, username and password,
  then load live channels through the provider API. Thanks to
  [@pgfsim](https://github.com/pgfsim) for the contribution.
- **Responsive shared screens on TV** — adapt setup, network stream and logs
  screens for TV layouts and remote navigation.

### Changed
- Improved performance and focus handling across TV Home, Live TV, channels,
  favorites, search and the program guide.
- Repeated D-pad navigation is throttled to keep focus aligned with TV lists.
- Android release builds now use SDK 36, Build Tools 36.0.0 and NDK
  27.1.12297006.

### Fixed
- Corrected Android video resize modes and picture-in-picture sizing.
- Prevented playlist import crashes on empty responses and duplicate Xtream
  API requests.
- Made update release notes scroll on touch screens and TV remotes.
- Disabled Android app-data backup to avoid restoring stale state on reinstall.

---

## [1.5.0] — 2026-10-15

### Added
- **Android TV 3-column interface** — home, channels, favorites, search and Live TV
  layouts with a live *Now Showing* panel and a persistent top navigation bar.
- **TV remote UX overhaul** — flat square focus indicators with a traveling solid
  fill, correct D-pad focus routing between control rows, and focus restoration
  when panels open and close.
- **Home tab on launch** — TV now opens on the Home screen instead of the last tab.
- **EPG / XMLTV program guide** — auto-detected from M3U (`tvg-id`, `x-tvg-url`),
  with a full guide view (grid on TV, list on mobile), *Now / Next* badges on
  channel cards, and *Now / Next* inside the player. On by default.
- **Material You dynamic color** — wallpaper-synthesized palettes on Android 12+
  via a new native module, plus a **manual seed color** picker and a true
  **Pitch Black** AMOLED theme.
- **System media controls** — play/pause, skip and metadata exposed through the
  Android media session for all playback.
- **In-app log viewer** — live native logcat, native crash traces, and copy /
  share / export, backed by `logcat-reader` and `crash-handler` modules.
- **Manual rotate control in the player** — toggle the screen between landscape
  and portrait without relying on system auto-rotate.
- **KODIPROP / EXTHTTP parsing** — `#KODIPROP stream_headers` and `#EXTHTTP`
  header blocks are now honoured when building stream requests.
- **x86 and x86_64 release APKs** — CI now publishes per-ABI builds for
  `arm64-v8a`, `armeabi-v7a`, `x86` and `x86_64`, plus a universal APK.

### Changed
- **Orientation policy** — non-player screens are portrait-locked, player screens
  rotate freely, and backing out of a landscape video restores portrait.
- **Seed color menu** on TV is now a compact 4-column swatch grid instead of a
  long vertical list.
- **Playlist import** on TV got larger inputs with visible D-pad focus rings, a
  preferred focus on *Choose File*, and scaled-up buttons and dialogs.
- TV typography now binds Rubik weight-specific families; palette is theme-aware
  with pitch-black dynamic accents.
- Expo packages bumped to the SDK 54 expected patch versions.

---

## [1.4.2] — 2026-07-02

- F-Droid build gating (`PRYSM_FDROID`) and `app.config.js` resolution fix.
- HLS AES-128 DRM fix.
- Added `android.versionCode` (F-Droid requires a real integer).
- Settings now reads the app version dynamically via `expo-application`.

---

## [1.4.1] / [1.4.0]

- Playlist management: multiple saved playlists, edit, delete, auto-refresh.
- Network stream player with custom headers, User-Agent presets and DRM config.
- In-app APK updater.

---

## [1.3.x] and earlier

- Initial public releases: M3U loading from URL/file, categories, search,
  favorites, adaptive streaming (HLS/DASH/MSS), quality selection, and the
  Android TV remote experience.

[1.5.3]: https://github.com/dereferencex/prysm/compare/v1.5.2...v1.5.3
[1.5.2]: https://github.com/dereferencex/prysm/compare/v1.5.1...v1.5.2
[1.5.1]: https://github.com/dereferencex/prysm/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/dereferencex/prysm/compare/v1.4.2...v1.5.0
[1.4.2]: https://github.com/dereferencex/prysm/compare/v1.4.1...v1.4.2
[1.4.1]: https://github.com/dereferencex/prysm/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/dereferencex/prysm/compare/v1.3.1...v1.4.0
