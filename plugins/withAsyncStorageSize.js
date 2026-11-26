const { withGradleProperties } = require("expo/config-plugins");

/**
 * Raises AsyncStorage's Android database cap (default 6 MB).
 *
 * Playlists are saved in AsyncStorage chunks; large providers (50k+
 * channels) overflow 6 MB, the save stops with SQLITE_FULL and only part of
 * the playlist survives a restart. The value is a ceiling, not an
 * allocation, so raising it costs nothing for small playlists.
 */
function withAsyncStorageSize(config, { sizeMB = 256 } = {}) {
  return withGradleProperties(config, (config) => {
    const key = "AsyncStorage_db_size_in_MB";
    config.modResults = config.modResults.filter(
      (item) => !(item.type === "property" && item.key === key),
    );
    config.modResults.push({
      type: "property",
      key,
      value: String(sizeMB),
    });
    return config;
  });
}

module.exports = withAsyncStorageSize;
