package expo.modules.tvplayer

enum class PlayerEngine {
    EXOPLAYER,
    VLC
}

enum class DecoderPreference {
    AUTO,
    HARDWARE,
    SOFTWARE;

    companion object {
        fun from(value: String?): DecoderPreference = when (value?.lowercase()) {
            "hardware" -> HARDWARE
            "software" -> SOFTWARE
            else -> AUTO
        }
    }
}
