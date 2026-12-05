package expo.modules.tvplayer

import android.content.Context
import android.graphics.SurfaceTexture
import android.media.MediaDrm
import android.net.Uri
import android.util.Base64
import android.util.Log
import android.view.Surface
import android.view.SurfaceView
import android.view.TextureView
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.DrmInitData
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaItem.DrmConfiguration
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.TrackGroup
import androidx.media3.common.text.CueGroup
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.okhttp.OkHttpDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.drm.DefaultDrmSessionManager
import androidx.media3.exoplayer.drm.ExoMediaDrm
import androidx.media3.exoplayer.drm.FrameworkMediaDrm
import androidx.media3.exoplayer.drm.HttpMediaDrmCallback
import androidx.media3.exoplayer.drm.MediaDrmCallback
import androidx.media3.exoplayer.mediacodec.MediaCodecSelector
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.source.MediaPeriod
import androidx.media3.exoplayer.source.MediaSource
import androidx.media3.exoplayer.source.SampleStream
import androidx.media3.exoplayer.source.TrackGroupArray
import androidx.media3.exoplayer.trackselection.DefaultTrackSelector
import androidx.media3.exoplayer.trackselection.ExoTrackSelection
import androidx.media3.exoplayer.upstream.Allocator
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy
import androidx.media3.exoplayer.upstream.LoadErrorHandlingPolicy
import okhttp3.OkHttpClient
import java.nio.ByteBuffer
import java.util.UUID
import java.util.concurrent.TimeUnit

private val sharedOkHttpClient: OkHttpClient = OkHttpClient.Builder()
    .connectTimeout(15, TimeUnit.SECONDS)
    .readTimeout(15, TimeUnit.SECONDS)
    .build()

private fun isRawClearKey(value: String): Boolean {
    val parts = value.split(":")
    if (parts.size != 2) return false

    fun isHex(s: String): Boolean =
        s.length == 32 && s.all { it in "0123456789abcdefABCDEF" }

    fun isBase64Url(s: String): Boolean {
        val stripped = s.trimEnd('=')
        if (stripped.length != 22 && stripped.length != 24) return false
        return stripped.all { it in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_" }
    }

    return parts.all { isHex(it) } || parts.all { isBase64Url(it) }
}

private fun isClearKeyJson(value: String): Boolean {
    val trimmed = value.trimStart()
    if (!trimmed.startsWith("{")) return false
    if (!trimmed.contains("\"keys\"")) return false
    return trimmed.contains("\"kty\"") &&
        trimmed.contains("\"kid\"") &&
        trimmed.contains("\"k\"")
}

private fun hexToByteArray(hex: String): ByteArray {
    val cleanHex = hex.lowercase()
    require(cleanHex.length % 2 == 0) { "Hex string must have even length" }
    return ByteArray(cleanHex.length / 2) { i ->
        cleanHex.substring(i * 2, i * 2 + 2).toInt(16).toByte()
    }
}

private fun normalizeToBase64Url(value: String): String? {
    val stripped = value.trimEnd('=')
    val isHex = value.length == 32 && value.all { it in "0123456789abcdefABCDEF" }
    return if (isHex) {
        val bytes = hexToByteArray(value)
        Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    } else if (stripped.length == 22 || stripped.length == 24) {
        if (stripped.all { it in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_" }) {
            stripped
        } else null
    } else {
        null
    }
}

private fun buildClearKeyPssh(keyId: String): ByteArray {
    val stripped = keyId.trimEnd('=')
    val keyIdBytes = if (stripped.length == 22 || stripped.length == 24) {
        Base64.decode(keyId, Base64.URL_SAFE or Base64.NO_WRAP)
    } else {
        hexToByteArray(keyId)
    }

    require(keyIdBytes.size == 16) {
        "ClearKey KID must be exactly 16 bytes (128 bits), got ${keyIdBytes.size} bytes"
    }

    val clearKeyUuid = byteArrayOf(
        0x10, 0x77, 0xef.toByte(), 0xec.toByte(),
        0xc0.toByte(), 0xb2.toByte(), 0x4d, 0x02,
        0xac.toByte(), 0xe3.toByte(), 0x3c, 0x1e,
        0x52, 0xe2.toByte(), 0xfb.toByte(), 0x4b,
    )
    val kidCount = 1
    val dataSize = 0
    val boxSize = 4 + 4 + 4 + 16 + 4 + keyIdBytes.size + 4
    val buf = ByteBuffer.allocate(boxSize).order(java.nio.ByteOrder.BIG_ENDIAN)
    buf.putInt(boxSize)
    buf.put("pssh".toByteArray(Charsets.US_ASCII))
    buf.put(1)
    buf.put(byteArrayOf(0, 0, 0))
    buf.put(clearKeyUuid)
    buf.putInt(kidCount)
    buf.put(keyIdBytes)
    buf.putInt(dataSize)
    return buf.array()
}

/** Decodes a caller-supplied PSSH (base64, standard or URL-safe) to raw bytes.
 *  Returns null on failure so the caller can fall back to deriving a PSSH from
 *  the ClearKey KID. */
private fun decodePssh(value: String): ByteArray? = try {
    val normalized = value.replace('+', '-').replace('/', '_').trimEnd('=')
    val decoded = Base64.decode(normalized, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    if (decoded.isNotEmpty()) decoded else null
} catch (e: Exception) {
    Log.w("ExoPlayerController", "Invalid drmPssh encoding: ${e.message}")
    null
}

/** Extracts the first "kid" from a ClearKey JSON document so we can build a
 *  PSSH box when the key was supplied as embedded JSON (not raw kid:key). */
private fun extractFirstClearKeyKid(json: String): String? {
    return try {
        val obj = org.json.JSONObject(json)
        val keys = obj.optJSONArray("keys") ?: return null
        if (keys.length() == 0) return null
        val kid = keys.getJSONObject(0).optString("kid", "")
        kid.takeIf { it.isNotEmpty() }
    } catch (e: Exception) {
        Log.w("ExoPlayerController", "Failed to parse ClearKey JSON for KID: ${e.message}")
        null
    }
}

private class LocalClearKeyCallback(
    keyIdHex: String,
    keyHex: String,
) : MediaDrmCallback {

    private val keyIdB64: String
    private val keyB64: String

    init {
        keyIdB64 = normalizeToBase64Url(keyIdHex)
            ?: throw IllegalArgumentException("Invalid ClearKey keyId encoding: $keyIdHex")
        keyB64 = normalizeToBase64Url(keyHex)
            ?: throw IllegalArgumentException("Invalid ClearKey key encoding: $keyHex")
    }

    override fun executeProvisionRequest(
        uuid: UUID,
        request: ExoMediaDrm.ProvisionRequest,
    ): MediaDrmCallback.Response {
        throw UnsupportedOperationException("ClearKey provisioning not supported")
    }

    override fun executeKeyRequest(
        uuid: UUID,
        request: ExoMediaDrm.KeyRequest,
    ): MediaDrmCallback.Response {
        Log.d(TAG, "LocalClearKeyCallback: returning embedded key for ClearKey")
        return MediaDrmCallback.Response(
            """{"keys":[{"kty":"oct","kid":"$keyIdB64","k":"$keyB64"}]}"""
                .toByteArray(Charsets.UTF_8),
        )
    }

    companion object {
        private const val TAG = "ExoPlayerController"
    }
}

private class LocalClearKeyJsonCallback(
    private val jsonResponse: String,
) : MediaDrmCallback {

    override fun executeProvisionRequest(
        uuid: UUID,
        request: ExoMediaDrm.ProvisionRequest,
    ): MediaDrmCallback.Response {
        throw UnsupportedOperationException("ClearKey provisioning not supported")
    }

    override fun executeKeyRequest(
        uuid: UUID,
        request: ExoMediaDrm.KeyRequest,
    ): MediaDrmCallback.Response {
        Log.d(TAG, "LocalClearKeyJsonCallback: returning embedded JSON for ClearKey")
        return MediaDrmCallback.Response(jsonResponse.toByteArray(Charsets.UTF_8))
    }

    companion object {
        private const val TAG = "ExoPlayerController"
    }
}

/**
 * Result of probing the platform Widevine CDM for diagnostics.
 * - [mediaDrm]: the constructed CDM, reused as the DRM session manager's
 *   provider so we don't open a second CDM just for the probe. Null when the
 *   device has no Widevine CDM at all.
 * - [securityLevel]: the CDM's reported security level (e.g. "L1", "L3") or
 *   a short label describing why it's unavailable. Surfaced in DRM playback
 *   errors so a black-screen DRM failure is diagnosable.
 */
@UnstableApi
private data class WidevineProbe(
    val mediaDrm: ExoMediaDrm?,
    val securityLevel: String,
)

/**
 * Probes the platform Widevine CDM for diagnostics (security level, vendor,
 * description, version). Returns the constructed [ExoMediaDrm] instance
 * so the caller can reuse it as the [DefaultDrmSessionManager] provider
 * (avoids constructing a second CDM just for the probe).
 *
 * On devices without a Widevine CDM, [FrameworkMediaDrm.DEFAULT_PROVIDER.acquireExoMediaDrm]
 * throws and we log a clear "not available" line — the subsequent session creation will
 * then fail with a [PlaybackException] that surfaces in the player error path
 * rather than silently producing a black screen.
 */
@UnstableApi
private fun probeWidevineCdm(): WidevineProbe {
    return try {
        val mediaDrm = FrameworkMediaDrm.DEFAULT_PROVIDER.acquireExoMediaDrm(C.WIDEVINE_UUID)
        fun prop(name: String): String = try {
            mediaDrm.getPropertyString(name)
        } catch (e: Exception) {
            "unknown"
        }
        val securityLevel = prop("securityLevel").ifEmpty { "unknown" }
        Log.i(
            "ExoPlayerController",
            "Widevine CDM probe: securityLevel=$securityLevel, " +
                "vendor=${prop(MediaDrm.PROPERTY_VENDOR)}, " +
                "description=${prop(MediaDrm.PROPERTY_DESCRIPTION)}, " +
                "version=${prop(MediaDrm.PROPERTY_VERSION)}",
        )
        WidevineProbe(mediaDrm, securityLevel)
    } catch (e: Exception) {
        Log.w(
            "ExoPlayerController",
            "Widevine CDM not available on this device — DRM playback will fail: ${e.message}",
        )
        WidevineProbe(null, "not-available")
    }
}

@UnstableApi
private class PsshInjectingMediaSourceFactory(
    private val delegate: MediaSource.Factory,
    private val psshData: ByteArray,
) : MediaSource.Factory {

    private val drmInitData = DrmInitData(
        listOf(DrmInitData.SchemeData(C.CLEARKEY_UUID, "cenc", psshData)),
    )

    override fun createMediaSource(mediaItem: MediaItem): MediaSource {
        val source = delegate.createMediaSource(mediaItem)
        return PsshInjectingMediaSource(source, drmInitData)
    }

    override fun setDrmSessionManagerProvider(
        drmSessionManagerProvider: androidx.media3.exoplayer.drm.DrmSessionManagerProvider,
    ): MediaSource.Factory {
        return PsshInjectingMediaSourceFactory(
            delegate.setDrmSessionManagerProvider(drmSessionManagerProvider),
            psshData,
        )
    }

    override fun setLoadErrorHandlingPolicy(
        loadErrorHandlingPolicy: LoadErrorHandlingPolicy,
    ): MediaSource.Factory {
        return PsshInjectingMediaSourceFactory(
            delegate.setLoadErrorHandlingPolicy(loadErrorHandlingPolicy),
            psshData,
        )
    }

    override fun getSupportedTypes(): IntArray = delegate.supportedTypes
}

@UnstableApi
private class PsshInjectingMediaSource(
    private val delegate: MediaSource,
    private val drmInitData: DrmInitData,
) : MediaSource by delegate {

    override fun createPeriod(
        id: MediaSource.MediaPeriodId,
        allocator: Allocator,
        startPositionUs: Long,
    ): MediaPeriod {
        val period = delegate.createPeriod(id, allocator, startPositionUs)
        return PsshInjectingMediaPeriod(period, drmInitData)
    }

    override fun releasePeriod(mediaPeriod: MediaPeriod) {
        if (mediaPeriod is PsshInjectingMediaPeriod) {
            delegate.releasePeriod(mediaPeriod.delegate)
        } else {
            delegate.releasePeriod(mediaPeriod)
        }
    }
}

@UnstableApi
private class PsshInjectingMediaPeriod(
    val delegate: MediaPeriod,
    private val drmInitData: DrmInitData,
) : MediaPeriod by delegate {

    private var injectedTrackGroups: TrackGroupArray? = null
    private val injectedToOriginal = HashMap<TrackGroup, TrackGroup>()

    override fun getTrackGroups(): TrackGroupArray {
        injectedTrackGroups?.let { return it }

        val original = delegate.trackGroups
        val injectedGroups = Array(original.length) { groupIndex ->
            val group = original[groupIndex]
            val injectedTracks = Array(group.length) { trackIndex ->
                group.getFormat(trackIndex).buildUpon()
                    .setDrmInitData(drmInitData)
                    .build()
            }
            TrackGroup(*injectedTracks).also { injectedToOriginal[it] = group }
        }
        val result = TrackGroupArray(*injectedGroups)
        injectedTrackGroups = result
        return result
    }

    override fun selectTracks(
        selections: Array<out ExoTrackSelection?>,
        mayRetainStreamFlags: BooleanArray,
        streams: Array<out SampleStream?>,
        streamResetFlags: BooleanArray,
        positionUs: Long,
    ): Long {
        val mappedSelections = Array(selections.size) { i ->
            val sel = selections[i] ?: return@Array null
            val originalGroup = injectedToOriginal[sel.trackGroup] ?: return@Array sel
            object : ExoTrackSelection by sel {
                override fun getTrackGroup(): TrackGroup = originalGroup
            }
        }
        @Suppress("UNCHECKED_CAST")
        return delegate.selectTracks(
            mappedSelections as Array<ExoTrackSelection?>,
            mayRetainStreamFlags,
            streams as Array<SampleStream?>,
            streamResetFlags,
            positionUs,
        )
    }
}

@UnstableApi
class ExoPlayerController(
    private val context: Context,
) : PlayerController {

    private var exoPlayer: ExoPlayer? = null
    private var decoderPreference = DecoderPreference.AUTO
    private var callbacks: PlayerController.Callbacks? = null
    private var surfaceView: SurfaceView? = null
    private var textureView: TextureView? = null
    // When set, the player renders through media3 PlayerView (mobile / PiP).
    private var playerView: androidx.media3.ui.PlayerView? = null

    private var currentUrl: String = ""
    private var currentHeaders: Map<String, String> = emptyMap()
    private var currentDrmType: String? = null
    private var currentDrmLicenseUrl: String? = null
    private var currentDrmLicenseKey: String? = null
    private var currentDrmHeaders: Map<String, String>? = null
    private var currentDrmPssh: String? = null
    private var currentAutoPlay: Boolean = true
    // Most recent Widevine security level probed at load time (e.g. "L1",
    // "L3", "unknown", "not-available"). Appended to DRM playback errors so a
    // black-screen DRM failure is diagnosable without logcat.
    private var lastWidevineSecurityLevel: String? = null
    private var savedPosition: Long = 0L
    private var pendingHlsFallback = false

    // Pending system-media metadata (channel title / EPG now-playing / logo).
    // Also applied to the current MediaItem because Android's system controls
    // read current-item metadata rather than playlist metadata.
    private var pendingMediaTitle: String? = null
    private var pendingMediaArtist: String? = null
    private var pendingArtworkUri: String? = null

    private var currentTextureSurface: Surface? = null
    private var currentSurfaceTextureListener: TextureView.SurfaceTextureListener? = null

    @Volatile
    private var released = false

    companion object {
        private const val TAG = "ExoPlayerController"
    }

    override fun setCallbacks(callbacks: PlayerController.Callbacks) {
        this.callbacks = callbacks
    }

    override fun setDecoderPreference(preference: DecoderPreference) {
        decoderPreference = preference
    }

    override fun load(
        url: String,
        headers: Map<String, String>,
        drmType: String?,
        drmLicenseUrl: String?,
        drmLicenseKey: String?,
        drmHeaders: Map<String, String>?,
        drmPssh: String?,
        autoPlay: Boolean,
    ) {
        Log.d(TAG, "Loading URL: $url with DRM: ${drmType ?: "none"}")
        currentUrl = url
        currentHeaders = headers
        currentDrmType = drmType
        currentDrmLicenseUrl = drmLicenseUrl
        currentDrmLicenseKey = drmLicenseKey
        currentDrmHeaders = drmHeaders
        currentDrmPssh = drmPssh
        currentAutoPlay = autoPlay
        buildPlayer()
    }

    override fun setVideoSurfaceView(surfaceView: SurfaceView) {
        if (playerView != null) return // PlayerView owns the surface
        this.surfaceView = surfaceView
        exoPlayer?.setVideoSurfaceView(surfaceView)
    }

    override fun setTextureView(textureView: TextureView) {
        if (playerView != null) return // PlayerView owns the surface
        this.textureView = textureView
        exoPlayer?.let { attachTextureView(it, textureView) }
    }

    override fun setPlayerView(view: androidx.media3.ui.PlayerView?) {
        // Binding through PlayerView is mutually exclusive with a raw surface:
        // PlayerView manages its own surface + aspect lifecycle (robust PiP).
        playerView?.player = null
        playerView = view
        if (view != null) {
            surfaceView = null
            textureView = null
            releaseTextureSurface()
        }
        exoPlayer?.let { view?.player = it }
    }

    override fun clearVideoSurface() {
        // When rendering through PlayerView, PlayerView owns the surface
        // lifecycle and detaches/reattaches it internally around PiP. Manually
        // nulling the surface here would fight PlayerView and cause the
        // black / mis-scaled frame on PiP re-entry.
        if (playerView != null) return
        exoPlayer?.let {
            it.setVideoSurface(null)
            it.setVideoSurfaceView(null)
        }
        releaseTextureSurface()
    }

    override fun play() {
        exoPlayer?.play()
        Log.d(TAG, "play() called")
    }

    override fun pause() {
        exoPlayer?.pause()
        Log.d(TAG, "pause() called")
    }

    override fun seekTo(positionMs: Long) {
        exoPlayer?.seekTo(positionMs)
    }

    override fun setVolume(volume: Float) {
        exoPlayer?.volume = volume
    }

    override fun selectAudioTrack(groupIndex: Int, trackIndex: Int) {
        val player = exoPlayer ?: return
        val tracks = player.currentTracks
        val group = tracks.groups.getOrNull(groupIndex) ?: return
        if (group.type != C.TRACK_TYPE_AUDIO) {
            Log.w(TAG, "selectAudioTrack: group $groupIndex is not audio (type=${group.type})")
            return
        }
        player.trackSelectionParameters = player.trackSelectionParameters
            .buildUpon()
            .setOverrideForType(
                androidx.media3.common.TrackSelectionOverride(group.mediaTrackGroup, trackIndex),
            )
            .build()
        Log.d(TAG, "Selected audio track: group=$groupIndex, track=$trackIndex")
    }

    override fun selectSubtitleTrack(groupIndex: Int, trackIndex: Int) {
        val player = exoPlayer ?: return
        val params = player.trackSelectionParameters.buildUpon()
        if (groupIndex < 0) {
            params.setIgnoredTextSelectionFlags(C.SELECTION_FLAG_DEFAULT)
            params.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
            Log.d(TAG, "Subtitles disabled")
        } else {
            val tracks = player.currentTracks
            val group = tracks.groups.getOrNull(groupIndex) ?: return
            if (group.type != C.TRACK_TYPE_TEXT) {
                Log.w(TAG, "selectSubtitleTrack: group $groupIndex is not text (type=${group.type})")
                return
            }
            params.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
            params.setOverrideForType(
                androidx.media3.common.TrackSelectionOverride(group.mediaTrackGroup, trackIndex),
            )
            Log.d(TAG, "Selected subtitle track: group=$groupIndex, track=$trackIndex")
        }
        player.trackSelectionParameters = params.build()
    }

    override fun getCurrentPosition(): Long = exoPlayer?.currentPosition ?: 0L
    override fun getDuration(): Long = exoPlayer?.duration?.takeIf { it != C.TIME_UNSET } ?: 0L
    override fun isPlaying(): Boolean = exoPlayer?.isPlaying ?: false

    /**
     * Updates the metadata shown in the system media UI (notification shade
     * player, lock screen, Quick Settings media tile, Bluetooth / Auto).
     *
     * Applied to the current MediaItem for Android's system media controls,
     * and to playlist metadata for the queue title. Safe to call before a
     * player exists — values are stored and applied on the next buildPlayer().
     */
    fun setMediaMetadata(title: String, artist: String, artworkUri: String?) {
        pendingMediaTitle = title.ifBlank { null }
        pendingMediaArtist = artist.ifBlank { null }
        pendingArtworkUri = artworkUri?.ifBlank { null }
        exoPlayer?.let { applyPendingMetadata(it) }
    }

    private fun buildPendingMediaMetadata(): MediaMetadata? {
        val title = pendingMediaTitle ?: return null
        val builder = MediaMetadata.Builder().setTitle(title)
        pendingMediaArtist?.let { builder.setArtist(it) }
        pendingArtworkUri?.let { builder.setArtworkUri(Uri.parse(it)) }
        return builder.build()
    }

    private fun applyPendingMetadata(player: ExoPlayer) {
        val metadata = buildPendingMediaMetadata() ?: return
        try {
            player.setPlaylistMetadata(metadata)
            val currentItem = player.currentMediaItem
            if (
                currentItem != null &&
                (currentItem.mediaMetadata.title != metadata.title ||
                    currentItem.mediaMetadata.artist != metadata.artist ||
                    currentItem.mediaMetadata.artworkUri != metadata.artworkUri)
            ) {
                player.replaceMediaItem(
                    player.currentMediaItemIndex,
                    currentItem.buildUpon().setMediaMetadata(metadata).build(),
                )
            }
            Log.d(TAG, "Applied system media metadata: title=${metadata.title}")
        } catch (e: Exception) {
            Log.w(TAG, "Failed to apply media metadata: ${e.message}")
        }
    }

    fun releasePlayer(silent: Boolean = false) {
        if (released) return
        released = true
        savedPosition = getCurrentPosition()
        exoPlayer?.let { player ->
            PlayerRegistry.unregisterPlayer()
            player.removeListener(aspectRatioListener)
            player.removeListener(playerListener)
            player.removeListener(subtitleListener)
            playerView?.player = null
            player.setVideoSurface(null)
            player.setVideoSurfaceView(null)
            player.stop()
            player.release()
        }
        exoPlayer = null
        releaseTextureSurface()
        if (!silent) {
            Log.d(TAG, "Player released, saved position: $savedPosition")
        }
    }

    override fun release() {
        releasePlayer()
    }

    private fun getStreamMimeType(url: String, forceHls: Boolean = false): String? {
        if (forceHls) return "application/x-mpegURL"
        val lower = url.lowercase().split("?")[0]
        return when {
            lower.endsWith(".m3u8") || lower.endsWith(".m3u") -> "application/x-mpegURL"
            lower.endsWith(".ts") -> "video/mp2t"
            lower.endsWith(".mpd") -> "application/dash+xml"
            lower.endsWith(".ism/") || lower.endsWith(".ismc") ||
                lower.contains(".ism/manifest") -> "application/vnd.ms-sstr+xml"
            lower.endsWith(".mp4") || lower.endsWith(".m4s") -> "video/mp4"
            lower.endsWith(".aac") -> "audio/aac"
            lower.endsWith(".mp3") -> "audio/mpeg"
            lower.endsWith(".mkv") || lower.endsWith(".webm") -> "video/x-matroska"
            lower.endsWith(".flv") -> "video/x-flv"
            lower.endsWith(".mpg") || lower.endsWith(".mpeg") || lower.endsWith(".mpe") -> "video/mpeg"
            lower.endsWith(".3gp") -> "video/3gpp"
            lower.endsWith(".avi") -> "video/x-msvideo"
            lower.endsWith(".wav") -> "audio/wav"
            lower.endsWith(".ogg") || lower.endsWith(".oga") -> "audio/ogg"
            lower.endsWith(".ac3") || lower.endsWith(".ec3") -> "audio/eac3"
            lower.endsWith(".f4v") -> "video/x-flv"
            lower.contains("/stream/") && lower.contains("channel") -> "video/mp2t"
            lower.contains("/play/") && lower.contains("stream") -> "video/mp2t"
            lower.contains("/live/") ||
                lower.contains("/stream/") ||
                lower.contains("/channel/") ||
                lower.contains("/hls/") ||
                lower.contains("/dash/") ||
                lower.contains("m3u8") -> "application/x-mpegURL"
            else -> null
        }
    }

    private fun buildPlayer() {
        releasePlayer(silent = true)
        released = false
        lastWidevineSecurityLevel = null

        val streamMimeType = getStreamMimeType(currentUrl, forceHls = pendingHlsFallback)
        val isAudioStream = isDirectAudioStream(currentUrl)
        val okHttpClient = sharedOkHttpClient.newBuilder()
            .addInterceptor { chain ->
                val req = chain.request().newBuilder()
                // Preserve an explicit playlist User-Agent. Some radio servers
                // truncate direct audio streams when they receive a browser UA,
                // so let OkHttp supply its native UA for those streams.
                val customUserAgent = currentHeaders.entries
                    .firstOrNull { it.key.equals("User-Agent", ignoreCase = true) }
                    ?.value
                val effectiveUA = customUserAgent
                    ?: PLAYER_DEFAULT_USER_AGENT.takeUnless { isAudioStream }
                effectiveUA?.let { req.header("User-Agent", it) }
                currentHeaders.filterKeys { !it.equals("User-Agent", ignoreCase = true) }
                    .forEach { (k, v) -> req.addHeader(k, v) }
                chain.proceed(req.build())
            }
            .build()

        val dataSourceFactory = DefaultDataSource.Factory(
            context, OkHttpDataSource.Factory(okHttpClient),
        )

        val rawClearKeyParts = if (currentDrmType?.lowercase() == "clearkey"
            && !currentDrmLicenseKey.isNullOrEmpty()
            && isRawClearKey(currentDrmLicenseKey!!)
        ) {
            currentDrmLicenseKey!!.split(":")
        } else {
            null
        }
        val isClearKeyJsonBody = currentDrmType?.lowercase() == "clearkey"
            && !currentDrmLicenseKey.isNullOrEmpty()
            && rawClearKeyParts == null
            && isClearKeyJson(currentDrmLicenseKey!!)

        val drmSessionManager: DefaultDrmSessionManager? = when {
            rawClearKeyParts != null || isClearKeyJsonBody -> {
                val callback: MediaDrmCallback = if (rawClearKeyParts != null) {
                    Log.d(TAG, "Using local ClearKey callback (raw key detected)")
                    LocalClearKeyCallback(rawClearKeyParts[0], rawClearKeyParts[1])
                } else {
                    Log.d(TAG, "Using local ClearKey JSON callback (embedded JSON detected)")
                    LocalClearKeyJsonCallback(currentDrmLicenseKey!!)
                }
                DefaultDrmSessionManager.Builder()
                    .setUuidAndExoMediaDrmProvider(C.CLEARKEY_UUID, FrameworkMediaDrm.DEFAULT_PROVIDER)
                    .build(callback)
            }

            currentDrmType?.lowercase()?.let { it == "widevine" || it == "playready" } == true
                && !currentDrmLicenseUrl.isNullOrBlank() -> {
                val drmCallback = HttpMediaDrmCallback(
                    currentDrmLicenseUrl!!,
                    dataSourceFactory,
                )
                currentDrmHeaders?.forEach { (name, value) ->
                    drmCallback.setKeyRequestProperty(name, value)
                }
                val isWidevine = currentDrmType!!.lowercase() == "widevine"
                val drmUuid = if (isWidevine) C.WIDEVINE_UUID else C.PLAYREADY_UUID

                val probe = if (isWidevine) probeWidevineCdm() else null
                lastWidevineSecurityLevel = probe?.securityLevel

                Log.d(TAG, "Built HttpMediaDrmCallback for $currentDrmType " +
                    "(license URL: $currentDrmLicenseUrl)")

                DefaultDrmSessionManager.Builder()
                    .setUuidAndExoMediaDrmProvider(
                        drmUuid,
                        { probe?.mediaDrm ?: FrameworkMediaDrm.DEFAULT_PROVIDER.acquireExoMediaDrm(drmUuid) },
                    )
                    .setMultiSession(true)
                    .setUseDrmSessionsForClearContent(
                        C.TRACK_TYPE_AUDIO,
                        C.TRACK_TYPE_VIDEO,
                    )
                    .build(drmCallback)
            }

            else -> null
        }

        // Let transient manifest/segment failures retry before stopping playback.
        var mediaSourceFactory: MediaSource.Factory =
            DefaultMediaSourceFactory(dataSourceFactory)
                .setLoadErrorHandlingPolicy(DefaultLoadErrorHandlingPolicy(6))

        if (drmSessionManager != null) {
            mediaSourceFactory = mediaSourceFactory
                .setDrmSessionManagerProvider { drmSessionManager }
        }

        val clearKeyKidForPssh: String? = when {
            rawClearKeyParts != null -> rawClearKeyParts[0]
            isClearKeyJsonBody -> extractFirstClearKeyKid(currentDrmLicenseKey!!)
            else -> null
        }
        if (clearKeyKidForPssh != null && drmSessionManager != null) {
            val psshData = currentDrmPssh?.let { decodePssh(it) }
                ?: buildClearKeyPssh(clearKeyKidForPssh)
            Log.d(
                TAG,
                "ClearKey PSSH ready (${psshData.size} bytes)" +
                    if (currentDrmPssh != null) " from drmPssh" else " derived from keyId",
            )
            mediaSourceFactory = PsshInjectingMediaSourceFactory(mediaSourceFactory, psshData)
        }

        val audioAttrs = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build()

        val codecSelector = when (decoderPreference) {
            DecoderPreference.HARDWARE -> MediaCodecSelector { mimeType, secure, tunneling ->
                MediaCodecSelector.DEFAULT
                    .getDecoderInfos(mimeType, secure, tunneling)
                    .sortedBy { it.softwareOnly }
            }
            DecoderPreference.SOFTWARE -> MediaCodecSelector.PREFER_SOFTWARE
            DecoderPreference.AUTO -> MediaCodecSelector.DEFAULT
        }

        val renderersFactory = DefaultRenderersFactory(context)
            .setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON)
            .setMediaCodecSelector(codecSelector)
            .setEnableDecoderFallback(true)

        val trackSelector = DefaultTrackSelector(context).apply {
            setParameters(
                buildUponParameters()
                    .setAllowAudioMixedMimeTypeAdaptiveness(true)
                    .setAllowAudioMixedChannelCountAdaptiveness(true)
                    .setAllowAudioMixedDecoderSupportAdaptiveness(true)
                    .setAllowVideoMixedMimeTypeAdaptiveness(true)
                    .build(),
            )
        }

        val player = ExoPlayer.Builder(context)
            .setRenderersFactory(renderersFactory)
            .setTrackSelector(trackSelector)
            // Keep the default buffer limits, but refill farther after a stall.
            .setLoadControl(
                DefaultLoadControl.Builder()
                    .setBufferDurationsMs(
                        50_000,
                        50_000,
                        2_500,
                        10_000,
                    )
                    .build(),
            )
            .setMediaSourceFactory(mediaSourceFactory)
            // handleAudioFocus=true: pause on calls/transient loss, resume on
            // gain — standard music-app behaviour for the system media UI.
            .setAudioAttributes(audioAttrs, true)
            .setHandleAudioBecomingNoisy(true)
            .build()

        if (playerView != null) {
            // Mobile: render through PlayerView (owns surface + aspect frame),
            // which survives PiP enter/exit without black/mis-scale issues.
            playerView?.player = player
        } else {
            surfaceView?.let { player.setVideoSurfaceView(it) }
            textureView?.let { attachTextureView(player, it) }
        }

        player.addListener(aspectRatioListener)
        player.addListener(playerListener)
        player.addListener(subtitleListener)

        val mediaItemBuilder = MediaItem.Builder()
            .setUri(Uri.parse(currentUrl))
            .setMimeType(streamMimeType)
        buildPendingMediaMetadata()?.let(mediaItemBuilder::setMediaMetadata)

        val drmType = currentDrmType
        val drmHeaders = currentDrmHeaders
        val effectiveDrmType = drmType?.lowercase()?.takeIf {
            it.isNotEmpty() && it != "fairplay"
        }
        if (effectiveDrmType != null && drmSessionManager == null) {
            val uuid = when (effectiveDrmType) {
                "widevine" -> C.WIDEVINE_UUID
                "playready" -> C.PLAYREADY_UUID
                "clearkey" -> C.CLEARKEY_UUID
                else -> {
                    Log.w(TAG, "Unknown DRM type '$drmType' — skipping DRM configuration")
                    null
                }
            }
            if (uuid != null) {
                if (!currentDrmLicenseUrl.isNullOrBlank()) {
                    val drmCfg = DrmConfiguration.Builder(uuid)
                        .setLicenseUri(currentDrmLicenseUrl)
                    if (!drmHeaders.isNullOrEmpty()) drmCfg.setLicenseRequestHeaders(drmHeaders)
                    Log.d(TAG, "DRM config (MediaItem): $effectiveDrmType, uuid=$uuid, " +
                        "licenseUri=$currentDrmLicenseUrl, headers=${drmHeaders?.keys}")
                    mediaItemBuilder.setDrmConfiguration(drmCfg.build())
                } else {
                    Log.w(TAG, "DRM type '$drmType' set but no license URL/key provided " +
                        "— skipping DRM configuration")
                }
            }
        }

        player.setMediaItem(mediaItemBuilder.build())
        if (savedPosition > 0) {
            player.seekTo(savedPosition)
        }
        player.prepare()
        if (currentAutoPlay) player.playWhenReady = true

        exoPlayer = player
        applyPendingMetadata(player)
        PlayerRegistry.registerPlayer(player)
        Log.d(TAG, "ExoPlayer built and prepared")
    }

    private fun attachTextureView(player: ExoPlayer, tv: TextureView) {
        removeTextureViewListener(tv)

        if (tv.isAvailable) {
            val surface = Surface(tv.surfaceTexture)
            currentTextureSurface = surface
            player.setVideoSurface(surface)
        }

        val listener = object : TextureView.SurfaceTextureListener {
            override fun onSurfaceTextureAvailable(st: SurfaceTexture, w: Int, h: Int) {
                if (released) return
                releaseTextureSurface()
                val surface = Surface(st)
                currentTextureSurface = surface
                player.setVideoSurface(surface)
            }

            override fun onSurfaceTextureSizeChanged(st: SurfaceTexture, w: Int, h: Int) {
                // The TextureView buffer was resized (PiP window shrink/grow,
                // rotation, etc.). Rebind a fresh Surface so the renderer
                // reconfigures to the new buffer dimensions. Without this the
                // renderer keeps pushing its previous fullscreen-sized frames
                // into the smaller buffer, which shows as black / zoomed /
                // cropped video until an unrelated event (e.g. dragging the
                // PiP window) forces a repaint.
                if (released) return
                releaseTextureSurface()
                val surface = Surface(st)
                currentTextureSurface = surface
                player.setVideoSurface(surface)
            }

            override fun onSurfaceTextureDestroyed(st: SurfaceTexture): Boolean {
                releaseTextureSurface()
                player.setVideoSurface(null)
                return true
            }

            override fun onSurfaceTextureUpdated(st: SurfaceTexture) {}
        }
        currentSurfaceTextureListener = listener
        tv.surfaceTextureListener = listener
    }

    private fun releaseTextureSurface() {
        currentTextureSurface?.let { surface ->
            try {
                surface.release()
            } catch (e: Exception) {
                Log.w(TAG, "Error releasing TextureView Surface: ${e.message}")
            }
        }
        currentTextureSurface = null
    }

    private fun removeTextureViewListener(tv: TextureView) {
        if (tv.surfaceTextureListener === currentSurfaceTextureListener) {
            tv.surfaceTextureListener = null
        }
        currentSurfaceTextureListener = null
    }

    private val aspectRatioListener = object : Player.Listener {
        override fun onVideoSizeChanged(videoSize: androidx.media3.common.VideoSize) {
            if (videoSize.width > 0 && videoSize.height > 0) {
                callbacks?.onVideoSizeChanged(
                    videoSize.width,
                    videoSize.height,
                    videoSize.pixelWidthHeightRatio.toFloat(),
                )
            }
        }
    }

    private val subtitleListener = object : Player.Listener {
        override fun onCues(cueGroup: CueGroup) {
        }
    }

    private val playerListener = object : Player.Listener {
        override fun onPlaybackStateChanged(state: Int) {
            when (state) {
                Player.STATE_READY -> {
                    pendingHlsFallback = false
                    callbacks?.onReady()
                    callbacks?.onBufferingChanged(false)
                }
                Player.STATE_BUFFERING -> {
                    callbacks?.onBufferingChanged(true)
                }
                Player.STATE_ENDED,
                Player.STATE_IDLE -> {}
            }
        }

        override fun onIsPlayingChanged(isPlaying: Boolean) {
            callbacks?.onPlayingChanged(isPlaying)
        }

        override fun onPlayerError(error: PlaybackException) {
            Log.e(TAG, "Playback error: ${error.errorCodeName} (${error.errorCode}) " +
                "- ${error.message}")

            if (!pendingHlsFallback &&
                error.errorCode == PlaybackException.ERROR_CODE_IO_UNSPECIFIED
            ) {
                val mimeType = getStreamMimeType(currentUrl)
                val looksLikeIptv = currentUrl.lowercase().let { url ->
                    url.contains("/live/") || url.contains("/stream/") ||
                        url.contains("/channel/") || url.contains("/hls/") ||
                        url.contains("m3u8")
                }
                if (mimeType == null && looksLikeIptv) {
                    Log.w(TAG, "Unrecognized IPTV stream format — retrying with HLS fallback")
                    pendingHlsFallback = true
                    load(
                        currentUrl,
                        currentHeaders,
                        currentDrmType,
                        currentDrmLicenseUrl,
                        currentDrmLicenseKey,
                        currentDrmHeaders,
                        currentDrmPssh,
                        currentAutoPlay,
                    )
                    return
                }
            }
            pendingHlsFallback = false

            val levelSuffix = lastWidevineSecurityLevel?.let { " [device Widevine securityLevel=$it]" } ?: ""
            val message = when (error.errorCode) {
                PlaybackException.ERROR_CODE_DRM_SCHEME_UNSUPPORTED ->
                    "DRM_ERROR: DRM scheme not supported on this device (${error.errorCodeName})$levelSuffix"
                PlaybackException.ERROR_CODE_DRM_PROVISIONING_FAILED ->
                    "DRM_ERROR: Device provisioning failed — try clearing app data (${error.errorCodeName})$levelSuffix"
                PlaybackException.ERROR_CODE_DRM_CONTENT_ERROR ->
                    "DRM_ERROR: Stream is encrypted but no valid DRM session could be established (${error.errorCodeName})$levelSuffix"
                PlaybackException.ERROR_CODE_DRM_LICENSE_ACQUISITION_FAILED ->
                    "DRM_ERROR: License acquisition failed — check license server URL and network (${error.errorCodeName})$levelSuffix"
                PlaybackException.ERROR_CODE_DRM_DISALLOWED_OPERATION ->
                    "DRM_ERROR: Operation not permitted by the DRM license (${error.errorCodeName})$levelSuffix"
                PlaybackException.ERROR_CODE_DRM_SYSTEM_ERROR ->
                    "DRM_ERROR: DRM system error (${error.errorCodeName})$levelSuffix"
                2006 ->
                    "DRM_ERROR: DRM session could not be opened (${error.errorCodeName})$levelSuffix"
                PlaybackException.ERROR_CODE_DRM_DEVICE_REVOKED ->
                    "DRM_ERROR: Device has been revoked by the DRM system (${error.errorCodeName})$levelSuffix"
                else -> error.message ?: "Unknown playback error (${error.errorCodeName})"
            }
            callbacks?.onError(message)
        }

        override fun onTracksChanged(tracks: androidx.media3.common.Tracks) {
            val audioTracks = mutableListOf<Map<String, Any>>()
            val subtitleTracks = mutableListOf<Map<String, Any>>()

            tracks.groups.forEachIndexed { groupIdx, group ->
                when (group.type) {
                    C.TRACK_TYPE_AUDIO -> {
                        for (trackIdx in 0 until group.length) {
                            val format = group.getTrackFormat(trackIdx)
                            audioTracks.add(
                                mapOf(
                                    "groupIndex" to groupIdx,
                                    "trackIndex" to trackIdx,
                                    "id" to "audio_${groupIdx}_${trackIdx}",
                                    "label" to (format.label ?: format.language
                                        ?: "Track ${audioTracks.size + 1}"),
                                    "language" to (format.language ?: ""),
                                    "isSelected" to group.isTrackSelected(trackIdx),
                                ),
                            )
                        }
                    }
                    C.TRACK_TYPE_TEXT -> {
                        for (trackIdx in 0 until group.length) {
                            val format = group.getTrackFormat(trackIdx)
                            subtitleTracks.add(
                                mapOf(
                                    "groupIndex" to groupIdx,
                                    "trackIndex" to trackIdx,
                                    "id" to "sub_${groupIdx}_${trackIdx}",
                                    "label" to (format.label ?: format.language
                                        ?: "Subtitle ${subtitleTracks.size + 1}"),
                                    "language" to (format.language ?: ""),
                                    "isSelected" to group.isTrackSelected(trackIdx),
                                ),
                            )
                        }
                    }
                    else -> {}
                }
            }

            callbacks?.onTracksChanged(audioTracks, subtitleTracks)
        }
    }
}
