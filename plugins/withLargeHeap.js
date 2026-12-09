const { withAndroidManifest } = require("expo/config-plugins");

/**
 * Sets android:largeHeap="true" on the application.
 *
 * Big Xtream providers serve a full XMLTV guide of ~70 MB plus a ~21 MB
 * live-stream list. Downloading the guide needs a single buffer that size,
 * which the default 256 MB heap cannot fit alongside a 50k+ channel
 * playlist, so the app was killed with OutOfMemoryError.
 */
function withLargeHeap(config) {
  return withAndroidManifest(config, (config) => {
    const app = config.modResults.manifest.application?.[0];
    if (app) app.$["android:largeHeap"] = "true";
    return config;
  });
}

module.exports = withLargeHeap;
