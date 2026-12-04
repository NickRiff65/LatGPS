package cl.latgps.kmp

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.foundation.border
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.ktor.client.HttpClient
import io.ktor.client.call.body
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.http.HttpHeaders
import io.ktor.http.isSuccess
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlin.math.PI
import kotlin.math.atan
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sinh

private const val TILE_PX = 256
private const val USER_AGENT = "LATGPS-KMP/1.0 (mapa de demostracion; uso ligero)"

/**
 * Datos del mapa: OpenStreetMap.
 * "Calles" es la visualización de calles (CARTO Voyager, hecha con datos OSM):
 * el aspecto de mapa de rutas, sin usar las teselas de Google, que exigen clave de Maps.
 */
data class MapMarker(
    val id: String,
    val lat: Double,
    val lng: Double,
    val label: String,
    val moving: Boolean,
    val heading: Float = 0f,
)

enum class MapLayer(val label: String) {
    OpenStreetMap("Estándar"),
    Satellite("Satélite"),
    ;

    fun url(z: Int, x: Int, y: Int): String = when (this) {
        OpenStreetMap -> "https://tile.openstreetmap.org/$z/$x/$y.png"
        Satellite -> "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/$z/$y/$x"
    }
}

private class MapCamera {
    var lat by mutableStateOf(-36.8201)
    var lng by mutableStateOf(-73.0444)
    var zoom by mutableStateOf(13)

    fun fit(points: List<MapMarker>) {
        val minLat = points.minOf { it.lat }
        val maxLat = points.maxOf { it.lat }
        val minLng = points.minOf { it.lng }
        val maxLng = points.maxOf { it.lng }
        var z = 16
        while (z > 3) {
            val height = kotlin.math.abs(latToY(minLat, z) - latToY(maxLat, z))
            val width = kotlin.math.abs(lngToX(minLng, z) - lngToX(maxLng, z))
            if (height < 420 && width < 760) break
            z--
        }
        zoom = z
        lat = (minLat + maxLat) / 2
        lng = (minLng + maxLng) / 2
    }
}

@Composable
private fun VehicleMarker(
    marker: MapMarker,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier,
) {
    Box(modifier.size(if (selected) 54.dp else 40.dp).clickable(onClick = onClick)) {
        Canvas(Modifier.fillMaxSize()) {
            val radius = size.minDimension / 2f
            drawCircle(Color.White, radius)
            drawCircle(if (marker.moving) Color(0xFFCA181A) else Color(0xFF1D1D1B), radius * 0.76f)
            rotate(marker.heading, center) {
                val arrow = Path().apply {
                    moveTo(center.x, center.y - radius * 0.36f)
                    lineTo(center.x + radius * 0.28f, center.y + radius * 0.24f)
                    lineTo(center.x - radius * 0.28f, center.y + radius * 0.24f)
                    close()
                }
                drawPath(arrow, Color.White)
            }
        }
    }
}

@Composable
fun OsmMap(
    markers: List<MapMarker> = emptyList(),
    selectedId: String? = null,
    focusToken: Int = 0,
    focus: Pair<Double, Double>? = null,
    fitToken: Int = 0,
    satellite: Boolean = false,
    polyline: List<Pair<Double, Double>> = emptyList(),
    bottomInset: androidx.compose.ui.unit.Dp = 0.dp,
    onMarker: (String) -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val camera = remember { MapCamera() }
    val layer = if (satellite) MapLayer.Satellite else MapLayer.OpenStreetMap
    val density = LocalDensity.current
    val markerKey = markers.joinToString("|") { it.id }
    LaunchedEffect(markerKey, fitToken) {
        if (markers.isNotEmpty()) camera.fit(markers)
    }
    LaunchedEffect(focusToken) {
        val point = focus ?: return@LaunchedEffect
        camera.lat = point.first
        camera.lng = point.second
        if (camera.zoom < 14) camera.zoom = 14
    }

    Box(modifier.fillMaxSize().background(Color(0xFFD5DDE3))) {
        BoxWithConstraints(
            Modifier
                .fillMaxSize()
                .clipToBounds()
                .pointerInput(camera) {
                    detectDragGestures { change, drag ->
                        change.consume()
                        val cx = lngToX(camera.lng, camera.zoom) - drag.x
                        val cy = latToY(camera.lat, camera.zoom) - drag.y
                        camera.lng = xToLng(cx, camera.zoom)
                        camera.lat = yToLat(cy, camera.zoom).coerceIn(-85.0, 85.0)
                    }
                },
        ) {
            val widthPx = with(density) { maxWidth.toPx() }
            val heightPx = with(density) { maxHeight.toPx() }
            if (widthPx > 1f && heightPx > 1f) {
                val zoom = camera.zoom
                val left = lngToX(camera.lng, zoom) - widthPx / 2.0
                val top = latToY(camera.lat, zoom) - heightPx / 2.0
                val x0 = floor(left / TILE_PX).toInt()
                val y0 = floor(top / TILE_PX).toInt()
                val x1 = floor((left + widthPx) / TILE_PX).toInt()
                val y1 = floor((top + heightPx) / TILE_PX).toInt()
                val n = 1 shl zoom
                val tileSize = with(density) { TILE_PX.toDp() }
                for (tx in x0..x1) {
                    for (ty in y0..y1) {
                        if (ty !in 0 until n) continue
                        val px = (tx * TILE_PX - left).roundToInt()
                        val py = (ty * TILE_PX - top).roundToInt()
                        MapTile(
                            layer = layer,
                            z = zoom,
                            x = floorMod(tx, n),
                            y = ty,
                            modifier = Modifier
                                .offset { IntOffset(px, py) }
                                .size(tileSize),
                        )
                    }
                }
                markers.forEach { marker ->
                    val px = (lngToX(marker.lng, zoom) - left).roundToInt()
                    val py = (latToY(marker.lat, zoom) - top).roundToInt()
                    val box = if (marker.id == selectedId) 54.dp else 40.dp
                    val half = with(density) { box.roundToPx() } / 2
                    VehicleMarker(
                        marker = marker,
                        selected = marker.id == selectedId,
                        onClick = { onMarker(marker.id) },
                        modifier = Modifier.offset { IntOffset(px - half, py - half) }.size(box),
                    )
                }
                if (polyline.size > 1) {
                    Canvas(Modifier.fillMaxSize()) {
                        var previous: androidx.compose.ui.geometry.Offset? = null
                        polyline.forEach { (lat, lng) ->
                            val point = androidx.compose.ui.geometry.Offset(
                                (lngToX(lng, zoom) - left).toFloat(),
                                (latToY(lat, zoom) - top).toFloat(),
                            )
                            previous?.let { drawLine(Color(0xFFCA181A), it, point, strokeWidth = 5f) }
                            previous = point
                        }
                    }
                }
            }
        }

        Column(
            Modifier.align(Alignment.CenterStart).padding(start = 14.dp, bottom = bottomInset / 3),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            ZoomButton("+") { camera.zoom = (camera.zoom + 1).coerceAtMost(18) }
            ZoomButton("−") { camera.zoom = (camera.zoom - 1).coerceAtLeast(3) }
        }

        Text(
            text = "© OpenStreetMap",
            color = Color(0xFF1C2430),
            fontSize = 11.sp,
            modifier = Modifier
                .align(Alignment.BottomStart)
                .padding(start = 10.dp, end = 10.dp, bottom = bottomInset + 10.dp)
                .clip(RoundedCornerShape(6.dp))
                .background(Color.White.copy(alpha = 0.9f))
                .padding(horizontal = 8.dp, vertical = 4.dp),
        )
    }
}

@Composable
private fun ZoomButton(label: String, onClick: () -> Unit) {
    Box(
        Modifier
            .size(40.dp)
            .shadow(6.dp, RoundedCornerShape(12.dp))
            .clip(RoundedCornerShape(12.dp))
            .background(Color.White)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(label, color = Color(0xFF1D1D1B), fontSize = 22.sp, fontWeight = FontWeight.Medium)
    }
}

@Composable
private fun MapTile(
    layer: MapLayer,
    z: Int,
    x: Int,
    y: Int,
    modifier: Modifier,
) {
    var image by remember(layer, z, x, y) { mutableStateOf<ImageBitmap?>(null) }
    LaunchedEffect(layer, z, x, y) {
        image = TileCache.image(layer, z, x, y)
    }
    val bitmap = image
    if (bitmap == null) {
        Box(modifier.background(Color(0xFFE4EAEF)))
    } else {
        Image(
            bitmap = bitmap,
            contentDescription = null,
            modifier = modifier,
            contentScale = ContentScale.FillBounds,
        )
    }
}

private object TileCache {
    private val client = HttpClient {
        install(HttpTimeout) {
            requestTimeoutMillis = 15_000
            connectTimeoutMillis = 10_000
        }
    }
    private val mutex = Mutex()
    private val cache = LinkedHashMap<String, ImageBitmap>()

    suspend fun image(layer: MapLayer, z: Int, x: Int, y: Int): ImageBitmap? {
        val key = "${layer.name}/$z/$x/$y"
        mutex.withLock { cache[key] }?.let { return it }
        val bytes = try {
            val response = client.get(layer.url(z, x, y)) {
                header(HttpHeaders.UserAgent, USER_AGENT)
                header(HttpHeaders.Accept, "image/png,image/*;q=0.8")
            }
            if (!response.status.isSuccess()) null else response.body<ByteArray>()
        } catch (_: Exception) {
            null
        } ?: return null
        val bitmap = try {
            decodeTile(bytes)
        } catch (_: Exception) {
            return null
        }
        mutex.withLock {
            if (cache.size > 160) {
                cache.keys.take(40).forEach { cache.remove(it) }
            }
            cache[key] = bitmap
        }
        return bitmap
    }
}

private fun worldSize(zoom: Int) = TILE_PX.toDouble() * (1 shl zoom)

private fun lngToX(lng: Double, zoom: Int) = (lng + 180.0) / 360.0 * worldSize(zoom)

private fun latToY(lat: Double, zoom: Int): Double {
    val clamped = lat.coerceIn(-85.05112878, 85.05112878)
    val s = sin(clamped * PI / 180.0)
    return (0.5 - ln((1 + s) / (1 - s)) / (4 * PI)) * worldSize(zoom)
}

private fun xToLng(x: Double, zoom: Int) = x / worldSize(zoom) * 360.0 - 180.0

private fun yToLat(y: Double, zoom: Int): Double {
    val n = PI - 2.0 * PI * y / worldSize(zoom)
    return atan(sinh(n)) * 180.0 / PI
}

private fun floorMod(value: Int, mod: Int): Int {
    val remainder = value % mod
    return if (remainder < 0) remainder + mod else remainder
}
