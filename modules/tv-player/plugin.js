const {
  withAndroidManifest,
  withAppBuildGradle,
  withSettingsGradle,
  withDangerousMod,
} = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

/**
 * Expo config plugin for tv-player.
 *
 * Wires the native ExoPlayer module into the Android build and injects:
 *  - FOREGROUND_SERVICE + FOREGROUND_SERVICE_MEDIA_PLAYBACK permissions
 *  - TvPlayerService declaration (needed for background audio on TV)
 *  - PiP state relaying in MainActivity (onPictureInPictureModeChanged)
 *  - settings.gradle / app/build.gradle entries
 */
function withTvPlayer(config) {
  // 1. AndroidManifest — permissions + service declaration
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;

    // Permissions
    if (!manifest["uses-permission"]) manifest["uses-permission"] = [];
    const existingPerms = manifest["uses-permission"].map(
      (p) => p.$["android:name"],
    );

    const requiredPerms = [
      "android.permission.FOREGROUND_SERVICE",
      "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
      // Required to post the media playback notification on Android 13+ (API 33)
      "android.permission.POST_NOTIFICATIONS",
    ];
    for (const perm of requiredPerms) {
      if (!existingPerms.includes(perm)) {
        manifest["uses-permission"].push({ $: { "android:name": perm } });
      }
    }

    // Picture-in-Picture support on the main activity
    const activities = manifest.application?.[0]?.activity ?? [];
    const isLauncherActivity = (a) =>
      (a["intent-filter"] ?? []).some(
        (f) =>
          (f.action ?? []).some(
            (x) => x.$?.["android:name"] === "android.intent.action.MAIN",
          ) &&
          (f.category ?? []).some(
            (c) =>
              c.$?.["android:name"] === "android.intent.category.LAUNCHER",
          ),
      );
    const mainActivity =
      activities.find((a) => a.$?.["android:name"] === ".MainActivity") ??
      activities.find((a) =>
        a.$?.["android:name"]?.endsWith(".MainActivity"),
      ) ??
      activities.find(isLauncherActivity);
    if (mainActivity) {
      mainActivity.$["android:supportsPictureInPicture"] = "true";
      // Ensure configChanges includes smallestScreenSize so the activity
      // doesn't recreate when entering/exiting PiP
      const existing = mainActivity.$["android:configChanges"] ?? "";
      if (!existing.includes("smallestScreenSize")) {
        mainActivity.$["android:configChanges"] =
          existing + "|smallestScreenSize";
      }
    }

    // Service declaration inside <application>
    const application = manifest.application?.[0];
    if (application) {
      if (!application.service) application.service = [];
      const serviceNames = application.service.map(
        (s) => s.$?.["android:name"],
      );
      if (!serviceNames.includes("expo.modules.tvplayer.TvPlayerService")) {
        application.service.push({
          $: {
            "android:name": "expo.modules.tvplayer.TvPlayerService",
            "android:exported": "true",
            "android:foregroundServiceType": "mediaPlayback",
          },
          "intent-filter": [
            {
              action: [
                {
                  $: {
                    "android:name":
                      "androidx.media3.session.MediaSessionService",
                  },
                },
              ],
            },
          ],
        });
      }
    }

    return cfg;
  });

  // 2. settings.gradle — include the local module project
  config = withSettingsGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(":tv-player")) {
      cfg.modResults.contents += `\ninclude ':tv-player'\nproject(':tv-player').projectDir = new File(rootProject.projectDir, '../modules/tv-player/android')\n`;
    }
    return cfg;
  });

  // 3. app/build.gradle — add implementation dependency
  config = withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes("tv-player")) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /dependencies\s*\{/,
        "dependencies {\n    implementation project(':tv-player')",
      );
    }
    return cfg;
  });

  // 4. MainActivity.kt — relay PiP state changes to the player view
  config = withDangerousMod(config, [
    "android",
    async (cfg) => {
      const pkg = cfg.android?.package ?? "com.prysmplayer.app";
      const mainActivityPath = path.join(
        cfg.modRequest.platformProjectRoot,
        "app",
        "src",
        "main",
        "java",
        ...pkg.split("."),
        "MainActivity.kt",
      );

      if (!fs.existsSync(mainActivityPath)) return cfg;

      let src = fs.readFileSync(mainActivityPath, "utf-8");

      // Skip if already patched
      if (src.includes("PipRegistry")) return cfg;

      // --- Add imports ---
      const pipImports = [
        "import android.content.res.Configuration",
        "import expo.modules.tvplayer.PipRegistry",
      ];
      for (const imp of pipImports) {
        if (!src.includes(imp)) {
          // Insert after the last existing import
          src = src.replace(/(import [^\n]+\n)(?!import)/, `$1${imp}\n`);
        }
      }

      const pipMethods = `
    override fun onPictureInPictureModeChanged(
        isInPictureInPictureMode: Boolean,
        newConfig: Configuration,
    ) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        PipRegistry.isInPipMode = isInPictureInPictureMode

        // Deliver to the player view while the transition is still in
        // progress; the intent flag is cleared afterwards.
        PipRegistry.dispatchPipModeChanged(isInPictureInPictureMode)

        // Force the entire view tree to re-measure after the PiP window resize.
        window.decorView.rootView.requestLayout()

        PipRegistry.isEnteringPip = false
    }
`;

      // Insert before the last closing brace of the class
      const lastBrace = src.lastIndexOf("}");
      src = src.slice(0, lastBrace) + pipMethods + src.slice(lastBrace);

      fs.writeFileSync(mainActivityPath, src, "utf-8");
      return cfg;
    },
  ]);

  // 5. app/proguard-rules.pro — keep the libvlc classes that JNI resolves by
  //    name. android/ is gitignored and regenerated by `expo prebuild` in CI, so
  //    these rules have to be injected here rather than hand-edited. The module
  //    also ships them via consumerProguardFiles; this is the belt-and-braces
  //    copy so they are visible (and present) even if the module wiring changes.
  config = withDangerousMod(config, [
    "android",
    async (cfg) => {
      const proguardPath = path.join(
        cfg.modRequest.platformProjectRoot,
        "app",
        "proguard-rules.pro",
      );
      if (!fs.existsSync(proguardPath)) return cfg;

      const rules = `
# VLC player engine (org.videolan.android:libvlc-all)
# libvlc-all ships no ProGuard rules, and libvlcjni.so resolves its Java classes
# by name from JNI_OnLoad via FindClass("org/videolan/libvlc/..."). Classes that
# are only ever reached from JNI (MediaDiscoverer, RendererDiscoverer, Dialog and
# their inner types) look dead to R8, which strips them; FindClass then fails,
# JNI_OnLoad returns JNI_ERR, and LibVLC calls System.exit(1) — the whole app
# dies the moment a LibVLC is constructed.
-keep class org.videolan.libvlc.** { *; }
-keep class org.videolan.libvlc.util.** { *; }
-keep interface org.videolan.libvlc.** { *; }
-keep class org.videolan.medialibrary.** { *; }
-dontwarn org.videolan.libvlc.**
-dontwarn org.videolan.medialibrary.**
`;

      let src = fs.readFileSync(proguardPath, "utf-8");
      if (src.includes("org.videolan.libvlc")) return cfg;
      fs.writeFileSync(proguardPath, src.trimEnd() + "\n" + rules, "utf-8");
      return cfg;
    },
  ]);

  return config;
}

module.exports = withTvPlayer;
