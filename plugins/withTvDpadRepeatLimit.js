const { withMainActivity } = require("expo/config-plugins");

const REPEAT_LIMITER_MARKER = "private object TvDpadRepeatLimiter";

function insertBefore(contents, anchor, insertion, description) {
  const index = contents.indexOf(anchor);
  if (index === -1) {
    throw new Error(`Could not add TV D-pad repeat handling: ${description}`);
  }
  return contents.slice(0, index) + insertion + contents.slice(index);
}

function withTvDpadRepeatLimit(config) {
  return withMainActivity(config, (config) => {
    const mainActivity = config.modResults;
    if (mainActivity.language !== "kt") {
      throw new Error(
        "TV D-pad repeat handling requires a Kotlin MainActivity",
      );
    }

    let contents = mainActivity.contents;
    if (contents.includes(REPEAT_LIMITER_MARKER)) {
      return config;
    }

    contents = insertBefore(
      contents,
      "import android.os.Bundle\n",
      "import android.os.SystemClock\nimport android.view.KeyEvent\n",
      "Android key event imports",
    );
    contents = insertBefore(
      contents,
      "class MainActivity : ReactActivity() {\n",
      `private object TvDpadRepeatLimiter {
  private const val REPEAT_INTERVAL_MS = 140L
  private var lastDpadRepeatAt = 0L

  fun shouldSuppress(event: KeyEvent, isTvDevice: Boolean): Boolean {
    if (!isTvDevice || event.action != KeyEvent.ACTION_DOWN || !isDpadDirection(event.keyCode)) {
      return false
    }

    val now = SystemClock.uptimeMillis()
    if (event.repeatCount > 0 && now - lastDpadRepeatAt < REPEAT_INTERVAL_MS) {
      return true
    }
    lastDpadRepeatAt = now
    return false
  }

  private fun isDpadDirection(keyCode: Int): Boolean =
    keyCode == KeyEvent.KEYCODE_DPAD_UP ||
      keyCode == KeyEvent.KEYCODE_DPAD_DOWN ||
      keyCode == KeyEvent.KEYCODE_DPAD_LEFT ||
      keyCode == KeyEvent.KEYCODE_DPAD_RIGHT
}

`,
      "TV repeat limiter",
    );
    contents = insertBefore(
      contents,
      "  override fun onCreate(savedInstanceState: Bundle?) {\n",
      `  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    val isTvDevice =
      packageManager.hasSystemFeature("android.hardware.type.television") ||
        packageManager.hasSystemFeature("android.software.leanback")
    if (TvDpadRepeatLimiter.shouldSuppress(event, isTvDevice)) return true
    return super.dispatchKeyEvent(event)
  }

`,
      "directional key repeat filter",
    );

    mainActivity.contents = contents;
    return config;
  });
}

module.exports = withTvDpadRepeatLimit;
