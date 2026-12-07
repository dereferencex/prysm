# Consumer ProGuard rules for expo.modules.tvplayer.
#
# libvlc-all-3.6.0.aar ships NO rules of its own, and libvlcjni.so resolves its
# Java classes by NAME from JNI_OnLoad via FindClass("org/videolan/libvlc/...").
# Those classes (MediaDiscoverer, RendererDiscoverer, Dialog, and the inner
# $Description/$Track types) are never referenced from Kotlin, so R8 treats them
# as dead code and strips them. FindClass then fails, JNI_OnLoad returns
# JNI_ERR, and LibVLC calls System.exit(1) — the whole app dies the moment a
# LibVLC instance is created (i.e. as soon as VLC is chosen as the player
# engine and a channel is opened).
#
# Keep every libvlc class and member so JNI can always resolve them.
-keep class org.videolan.libvlc.** { *; }
-keep class org.videolan.libvlc.util.** { *; }
-keep interface org.videolan.libvlc.** { *; }
-keep class org.videolan.medialibrary.** { *; }
-dontwarn org.videolan.libvlc.**
-dontwarn org.videolan.medialibrary.**
