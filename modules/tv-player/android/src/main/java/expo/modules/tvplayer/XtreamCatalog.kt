package expo.modules.tvplayer

import android.util.JsonReader
import android.util.JsonToken
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.InputStreamReader
import java.text.Normalizer
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

/**
 * In-memory search index for an Xtream Codes movie or series catalogue.
 *
 * The full `get_vod_streams` / `get_series` responses run to tens of MB
 * (≈185k movies on a large provider), too big to hand to JavaScript as a
 * string. This downloads the list once, stream-parses it with JsonReader,
 * keeps only the fields the UI needs, and answers searches natively.
 */
object XtreamCatalog {

    data class Entry(
        val id: String,
        val name: String,
        val key: String,
        val categoryId: String,
        val image: String,
        val extension: String,
        val rating: String,
        val num: Long,
    )

    private val client = OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .build()

    /** Keyed by the catalogue URL, so each account/kind has its own index. */
    private val indexes = ConcurrentHashMap<String, List<Entry>>()
    private val locks = ConcurrentHashMap<String, Any>()

    private val diacritics = Regex("\\p{Mn}+")

    fun normalize(s: String): String =
        diacritics.replace(Normalizer.normalize(s, Normalizer.Form.NFD), "")
            .lowercase()

    /** Downloads and indexes the catalogue if not already loaded. Returns its size. */
    fun load(url: String, kind: String, userAgent: String): Int {
        indexes[url]?.let { return it.size }
        val lock = locks.getOrPut(url) { Any() }
        synchronized(lock) {
            indexes[url]?.let { return it.size }
            val request = Request.Builder()
                .url(url)
                .addHeader("User-Agent", userAgent)
                .addHeader("Accept", "*/*")
                .build()
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    throw IllegalStateException("HTTP ${response.code}")
                }
                val body = response.body ?: throw IllegalStateException("Empty response")
                val entries = ArrayList<Entry>(1024)
                JsonReader(InputStreamReader(body.byteStream(), Charsets.UTF_8)).use { reader ->
                    if (reader.peek() != JsonToken.BEGIN_ARRAY) {
                        throw IllegalStateException("Server did not return a list")
                    }
                    reader.beginArray()
                    while (reader.hasNext()) {
                        readEntry(reader, kind)?.let { entries.add(it) }
                    }
                    reader.endArray()
                }
                entries.sortBy { it.num }
                indexes[url] = entries
                return entries.size
            }
        }
    }

    private fun readEntry(reader: JsonReader, kind: String): Entry? {
        if (reader.peek() != JsonToken.BEGIN_OBJECT) {
            reader.skipValue()
            return null
        }
        var id = ""
        var name = ""
        var categoryId = ""
        var image = ""
        var extension = ""
        var rating = ""
        var num = 0L
        val idField = if (kind == "series") "series_id" else "stream_id"
        val imageField = if (kind == "series") "cover" else "stream_icon"

        reader.beginObject()
        while (reader.hasNext()) {
            val field = reader.nextName()
            if (reader.peek() == JsonToken.NULL) {
                reader.nextNull()
                continue
            }
            when (field) {
                idField -> id = readScalar(reader)
                "name" -> name = readScalar(reader)
                "category_id" -> categoryId = readScalar(reader)
                imageField -> image = readScalar(reader)
                "container_extension" -> extension = readScalar(reader)
                "rating" -> rating = readScalar(reader)
                "num" -> num = readScalar(reader).toLongOrNull() ?: 0L
                else -> reader.skipValue()
            }
        }
        reader.endObject()

        if (id.isEmpty()) return null
        val title = name.trim().ifEmpty { "#$id" }
        return Entry(
            id = id,
            name = title,
            key = normalize(title),
            categoryId = categoryId,
            image = if (image.startsWith("http", ignoreCase = true)) image else "",
            extension = extension,
            rating = rating,
            num = num,
        )
    }

    /** Reads a string/number/bool as a string; skips nested values. */
    private fun readScalar(reader: JsonReader): String =
        when (reader.peek()) {
            JsonToken.STRING, JsonToken.NUMBER -> reader.nextString()
            JsonToken.BOOLEAN -> reader.nextBoolean().toString()
            else -> {
                reader.skipValue()
                ""
            }
        }

    fun isLoaded(url: String): Boolean = indexes.containsKey(url)

    /**
     * Case- and accent-insensitive search; every word of the query must
     * appear in the title. Titles starting with the query rank first.
     */
    fun search(
        url: String,
        query: String,
        limit: Int,
        excludedCategoryIds: Set<String>,
        excludePattern: Regex?,
    ): List<Map<String, String>> {
        val entries = indexes[url] ?: return emptyList()
        val q = normalize(query.trim())
        val words = q.split(Regex("\\s+")).filter { it.isNotEmpty() }
        if (words.isEmpty()) return emptyList()

        val prefix = ArrayList<Entry>()
        val other = ArrayList<Entry>()
        for (e in entries) {
            if (!words.all { e.key.contains(it) }) continue
            if (e.categoryId in excludedCategoryIds) continue
            if (excludePattern != null && excludePattern.containsMatchIn(e.name)) continue
            if (e.key.startsWith(q)) prefix.add(e) else other.add(e)
            if (prefix.size >= limit) break
        }
        return (prefix + other).take(limit).map {
            mapOf(
                "id" to it.id,
                "name" to it.name,
                "categoryId" to it.categoryId,
                "image" to it.image,
                "extension" to it.extension,
                "rating" to it.rating,
            )
        }
    }
}
