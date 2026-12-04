package cl.latgps.kmp

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val Red = Color(0xFFCA181A)
private val Ink = Color(0xFF1D1D1B)
private val Muted = Color(0xFF5A5A56)
private val Bone = Color(0xFFF4F3F0)
private val Line = Color(0xFFE6E5E1)
private val Green = Color(0xFF15803D)
private val GreenSoft = Color(0xFFEAF7EF)

private enum class HomeTab { Mapa, Recorridos, Alertas, Cuenta }
private enum class MapFilter { Todo, Vehiculos, Familia }

@Composable
fun FleetScreen(session: PortalSession, onLogout: () -> Unit) {
    var current by remember(session.accessToken) { mutableStateOf(session) }
    var vehicles by remember { mutableStateOf<List<VehiclePin>>(emptyList()) }
    var alerts by remember { mutableStateOf<List<AlertRow>>(emptyList()) }
    var problem by remember { mutableStateOf<String?>(null) }
    var selectedId by remember { mutableStateOf<String?>(null) }
    var dest by remember { mutableStateOf(AppDest.Mapa) }
    var backTo by remember { mutableStateOf(AppDest.Mapa) }
    var satellite by remember { mutableStateOf(false) }
    var filter by remember { mutableStateOf(MapFilter.Todo) }
    var menu by remember { mutableStateOf(false) }
    var focusToken by remember { mutableIntStateOf(0) }
    var fitToken by remember { mutableIntStateOf(0) }
    var focus by remember { mutableStateOf<Pair<Double, Double>?>(null) }
    val scope = rememberCoroutineScope()
    val tab = when (dest) {
        AppDest.Recorridos -> HomeTab.Recorridos
        AppDest.Alertas -> HomeTab.Alertas
        AppDest.Cuenta, AppDest.Familia, AppDest.Vehiculos, AppDest.Contactos,
        AppDest.Mantencion, AppDest.Vencimientos, AppDest.Plan, AppDest.Clave, AppDest.Notificaciones,
        -> HomeTab.Cuenta
        else -> HomeTab.Mapa
    }
    fun open(next: AppDest, back: AppDest = AppDest.Mapa) {
        backTo = back
        dest = next
    }

    LaunchedEffect(current.accessToken, current.activeCompanyId) {
        while (true) {
            val (next, payload) = try {
                loadFleet(current)
            } catch (_: Exception) {
                current to FleetPayload(emptyList(), emptyList(), "No pudimos conectarnos con GPSCONTROL.")
            }
            current = next
            vehicles = payload.vehicles
            alerts = payload.alerts
            problem = payload.problem
            delay(20_000)
        }
    }

    LaunchedEffect(vehicles) {
        if (selectedId == null || vehicles.none { it.id == selectedId }) {
            selectedId = vehicles.firstOrNull { it.lat != null }?.id ?: vehicles.firstOrNull()?.id
        }
    }

    val visible = vehicles.filter { vehicle ->
        when (filter) {
            MapFilter.Familia -> false
            else -> true
        }.let { shown ->
            shown && vehicle.plate.isNotBlank()
        }
    }
    val selected = visible.firstOrNull { it.id == selectedId } ?: visible.firstOrNull()
    var address by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(selected?.id) {
        val lat = selected?.lat
        val lng = selected?.lng
        address = if (lat == null || lng == null) null else reversePlace(lat, lng).ifBlank { null }
    }
    val markers = if (filter == MapFilter.Familia) {
        emptyList()
    } else {
        visible.mapNotNull { vehicle ->
            val lat = vehicle.lat ?: return@mapNotNull null
            val lng = vehicle.lng ?: return@mapNotNull null
            MapMarker(
                id = vehicle.id,
                lat = lat,
                lng = lng,
                label = vehicle.plate,
                moving = (vehicle.speedKmh ?: 0) > 0,
                heading = vehicle.heading,
            )
        }
    }

    fun focusVehicle(vehicle: VehiclePin) {
        selectedId = vehicle.id
        val lat = vehicle.lat ?: return
        val lng = vehicle.lng ?: return
        focus = lat to lng
        focusToken += 1
    }

    Box(Modifier.fillMaxSize().background(Bone)) {
        if (dest == AppDest.Mapa) {
            OsmMap(
                markers = markers,
                selectedId = selected?.id,
                focusToken = focusToken,
                focus = focus,
                fitToken = fitToken,
                satellite = satellite,
                bottomInset = 250.dp,
                onMarker = { id -> visible.firstOrNull { it.id == id }?.let(::focusVehicle) },
                modifier = Modifier.fillMaxSize(),
            )
            MapChrome(
                vehicles = visible,
                selected = selected,
                filter = filter,
                onFilter = { filter = it },
                menu = menu,
                onMenu = { menu = it },
                onPick = ::focusVehicle,
                onRoute = { open(AppDest.Ruta) },
            )
            Column(
                Modifier.align(Alignment.CenterEnd).padding(end = 14.dp, bottom = 70.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                MapButton(Glyph.Car) { selected?.let(::focusVehicle) }
                MapButton(Glyph.Locate) { fitToken += 1 }
                MapButton(Glyph.Layers) { satellite = !satellite }
            }
            Column(Modifier.align(Alignment.BottomCenter)) {
                VehicleSheet(selected = selected, filter = filter, problem = problem, address = address, onAction = { open(it) })
                HomeBar(
                    tab = tab,
                    alertCount = alerts.size,
                    onTab = { home ->
                        dest = when (home) {
                            HomeTab.Mapa -> AppDest.Mapa
                            HomeTab.Recorridos -> AppDest.Recorridos
                            HomeTab.Alertas -> AppDest.Alertas
                            HomeTab.Cuenta -> AppDest.Cuenta
                        }
                    },
                    onSos = { open(AppDest.Sos) },
                )
            }
        } else {
            Column(Modifier.fillMaxSize()) {
                Box(Modifier.weight(1f).fillMaxWidth()) {
                    AppPage(
                        dest = dest,
                        token = current.accessToken,
                        vehicle = selected,
                        alerts = alerts,
                        companies = current.companies,
                        activeCompanyId = current.activeCompanyId,
                        userLabel = current.userLabel,
                        onBack = { dest = backTo },
                        onOpenAlert = { alert ->
                            val lat = alert.lat
                            val lng = alert.lng
                            if (lat != null && lng != null) {
                                focus = lat to lng
                                focusToken += 1
                            }
                            dest = AppDest.Mapa
                        },
                        onCompany = { companyId ->
                            scope.launch {
                                current = try {
                                    selectCompany(current, companyId)
                                } catch (_: Exception) {
                                    current
                                }
                                fitToken += 1
                                dest = AppDest.Mapa
                            }
                        },
                        onLogout = onLogout,
                        onOpen = { next -> open(next, AppDest.Cuenta) },
                    )
                }
                HomeBar(
                    tab = tab,
                    alertCount = alerts.size,
                    onTab = { home ->
                        dest = when (home) {
                            HomeTab.Mapa -> AppDest.Mapa
                            HomeTab.Recorridos -> AppDest.Recorridos
                            HomeTab.Alertas -> AppDest.Alertas
                            HomeTab.Cuenta -> AppDest.Cuenta
                        }
                    },
                    onSos = { open(AppDest.Sos) },
                )
            }
        }
    }
}

@Composable
private fun MapChrome(
    vehicles: List<VehiclePin>,
    selected: VehiclePin?,
    filter: MapFilter,
    onFilter: (MapFilter) -> Unit,
    menu: Boolean,
    onMenu: (Boolean) -> Unit,
    onPick: (VehiclePin) -> Unit,
    onRoute: () -> Unit,
) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            LogoPill()
            Spacer(Modifier.weight(1f))
            Box {
                Pill(onClick = { onMenu(true) }) {
                    Text(
                        selected?.let { it.subtitle.ifBlank { formatPlate(it.plate) } } ?: "Vehículo",
                        color = Ink,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 14.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.width(150.dp),
                    )
                    Text("▾", color = Muted, fontSize = 12.sp)
                }
                DropdownMenu(expanded = menu, onDismissRequest = { onMenu(false) }) {
                    vehicles.forEach { vehicle ->
                        DropdownMenuItem(
                            text = { Text("${formatPlate(vehicle.plate)}  ${vehicle.subtitle}") },
                            onClick = {
                                onMenu(false)
                                onPick(vehicle)
                            },
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(Glyph.Grid, "Todo", filter == MapFilter.Todo) { onFilter(MapFilter.Todo) }
            FilterChip(Glyph.Car, "Vehículos", filter == MapFilter.Vehiculos) { onFilter(MapFilter.Vehiculos) }
            FilterChip(Glyph.People, "Familia", filter == MapFilter.Familia) { onFilter(MapFilter.Familia) }
        }
        Spacer(Modifier.height(10.dp))
        Row(
            Modifier
                .fillMaxWidth()
                .shadow(8.dp, RoundedCornerShape(28.dp))
                .clip(RoundedCornerShape(28.dp))
                .background(Color.White)
                .clickable(onClick = onRoute)
                .padding(horizontal = 16.dp, vertical = 13.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            GlyphIcon(Glyph.Search, Muted, Modifier.size(18.dp))
            Text("¿A dónde vas?", color = Muted, fontSize = 16.sp, modifier = Modifier.weight(1f))
            GlyphIcon(Glyph.Sign, Red, Modifier.size(18.dp))
        }
    }
}

@Composable
private fun VehicleSheet(
    selected: VehiclePin?,
    filter: MapFilter,
    problem: String?,
    address: String?,
    onAction: (AppDest) -> Unit,
) {
    Column(
        Modifier
            .fillMaxWidth()
            .shadow(16.dp, RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
            .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
            .background(Color.White)
            .padding(horizontal = 20.dp, vertical = 10.dp),
    ) {
        Box(
            Modifier
                .align(Alignment.CenterHorizontally)
                .padding(bottom = 12.dp)
                .size(width = 42.dp, height = 5.dp)
                .clip(RoundedCornerShape(99.dp))
                .background(Line),
        )
        when {
            problem != null -> Text(problem, color = Red, fontSize = 14.sp)
            filter == MapFilter.Familia -> {
                Text("Familia", color = Muted, fontSize = 13.sp)
                Text("Esta cuenta es de flota. No trae integrantes.", color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 18.sp)
            }
            selected == null -> Text("Sin vehículos en esta empresa.", color = Ink, fontSize = 18.sp)
            else -> {
                Row(verticalAlignment = Alignment.Top) {
                    Column(Modifier.weight(1f)) {
                        Text(selected.subtitle.ifBlank { "Vehículo" }, color = Muted, fontSize = 13.sp)
                        Text(formatPlate(selected.plate), color = Ink, fontWeight = FontWeight.Bold, fontSize = 34.sp)
                        Spacer(Modifier.height(6.dp))
                        val moving = (selected.speedKmh ?: 0) > 0
                        val stopped = selected.lat == null
                        Row(
                            Modifier
                                .clip(RoundedCornerShape(99.dp))
                                .background(if (moving) GreenSoft else Bone)
                                .padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Box(Modifier.size(8.dp).clip(CircleShape).background(if (moving) Green else Muted))
                            Text(
                                if (stopped) "Sin señal" else if (moving) "En movimiento · ${selected.speedKmh} km/h" else "Detenido · ${selected.speedKmh ?: 0} km/h",
                                color = if (moving) Green else Ink,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 14.sp,
                            )
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            GlyphIcon(Glyph.Pin, Muted, Modifier.size(16.dp))
                            Text(
                                address ?: selected.company ?: "Buscando dirección…",
                                color = Muted,
                                fontSize = 14.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                    Box(
                        Modifier
                            .padding(start = 12.dp)
                            .size(72.dp)
                            .clip(RoundedCornerShape(18.dp))
                            .background(Red),
                        contentAlignment = Alignment.Center,
                    ) {
                        GlyphIcon(Glyph.Car, Color.White, Modifier.size(34.dp))
                    }
                }
                Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    Text("Cómo llegar", color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, modifier = Modifier.clickable { onAction(AppDest.Ruta) })
                    Text("Recorrido de hoy", color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, modifier = Modifier.clickable { onAction(AppDest.Recorridos) })
                    Text("Geocercas", color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, modifier = Modifier.clickable { onAction(AppDest.Geocercas) })
                }
            }
        }
        Spacer(Modifier.height(8.dp))
    }
}

@Composable
private fun HomeBar(tab: HomeTab, alertCount: Int, onTab: (HomeTab) -> Unit, onSos: () -> Unit) {
    val slot = when (tab) {
        HomeTab.Mapa -> 0
        HomeTab.Recorridos -> 1
        HomeTab.Alertas -> 3
        HomeTab.Cuenta -> 4
    }
    Box(Modifier.fillMaxWidth().background(Color.White)) {
        Canvas(Modifier.fillMaxWidth().height(6.dp)) {
            val w = 36.dp.toPx()
            val cell = size.width / 5f
            val left = slot * cell + (cell - w) / 2f
            val h = size.height
            val slope = h * 0.85f
            drawPath(
                Path().apply {
                    moveTo(left, 0f)
                    lineTo(left + w, 0f)
                    lineTo(left + w - slope, h)
                    lineTo(left + slope, h)
                    close()
                },
                Red,
            )
        }
        Row(
            Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 8.dp),
            verticalAlignment = Alignment.Bottom,
        ) {
            BarItem(Glyph.Map, "Mapa", tab == HomeTab.Mapa, Modifier.weight(1f)) { onTab(HomeTab.Mapa) }
            BarItem(Glyph.Route, "Recorridos", tab == HomeTab.Recorridos, Modifier.weight(1f)) { onTab(HomeTab.Recorridos) }
            Spacer(Modifier.weight(1f))
            BarItem(Glyph.Bell, "Alertas", tab == HomeTab.Alertas, Modifier.weight(1f), badge = alertCount) { onTab(HomeTab.Alertas) }
            BarItem(Glyph.User, "Cuenta", tab == HomeTab.Cuenta, Modifier.weight(1f)) { onTab(HomeTab.Cuenta) }
        }
        Box(
            Modifier
                .align(Alignment.TopCenter)
                .offset(y = (-18).dp)
                .size(64.dp)
                .shadow(10.dp, CircleShape)
                .border(4.dp, Color.White, CircleShape)
                .clip(CircleShape)
                .background(Red)
                .clickable(onClick = onSos),
            contentAlignment = Alignment.Center,
        ) {
            Text("SOS", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 16.sp)
        }
    }
}

@Composable
private fun BarItem(
    icon: Glyph,
    label: String,
    selected: Boolean,
    modifier: Modifier,
    badge: Int = 0,
    onClick: () -> Unit,
) {
    val tint = if (selected) Ink else Muted
    Column(
        modifier.clickable(onClick = onClick).padding(vertical = 2.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box {
            GlyphIcon(icon, tint, Modifier.size(22.dp))
            if (badge > 0) {
                Text(
                    if (badge > 9) "9+" else badge.toString(),
                    color = Color.White,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .offset(x = 8.dp, y = (-6).dp)
                        .clip(CircleShape)
                        .background(Red)
                        .padding(horizontal = 4.dp),
                )
            }
        }
        Text(label, color = tint, fontSize = 11.sp, fontWeight = FontWeight.Medium)
    }
}

@Composable
private fun LogoPill() {
    Row(
        Modifier.shadow(8.dp, RoundedCornerShape(16.dp)).clip(RoundedCornerShape(16.dp)).background(Color.White).padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text("LAT", color = Red, fontWeight = FontWeight.Black, fontSize = 16.sp)
        Text("GPS", color = Ink, fontWeight = FontWeight.Black, fontSize = 16.sp)
    }
}

@Composable
private fun Pill(onClick: () -> Unit, content: @Composable () -> Unit) {
    Row(
        Modifier
            .shadow(8.dp, RoundedCornerShape(22.dp))
            .clip(RoundedCornerShape(22.dp))
            .background(Color.White)
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        content()
    }
}

@Composable
private fun FilterChip(icon: Glyph, label: String, selected: Boolean, onClick: () -> Unit) {
    val tint = if (selected) Bone else Ink
    Row(
        Modifier
            .shadow(6.dp, RoundedCornerShape(99.dp))
            .clip(RoundedCornerShape(99.dp))
            .background(if (selected) Ink else Color.White)
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        GlyphIcon(icon, tint, Modifier.size(16.dp))
        Text(label, color = tint, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
    }
}

private enum class Glyph { Grid, Car, People, Search, Sign, Map, Route, Bell, User, Locate, Layers, Pin }

@Composable
private fun MapButton(glyph: Glyph, onClick: () -> Unit) {
    Box(
        Modifier
            .size(46.dp)
            .shadow(8.dp, CircleShape)
            .clip(CircleShape)
            .background(Color.White)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        GlyphIcon(glyph, Ink, Modifier.size(20.dp))
    }
}

@Composable
private fun GlyphIcon(glyph: Glyph, tint: Color, modifier: Modifier) {
    Canvas(modifier) {
        val s = size.minDimension
        val stroke = Stroke(width = s * 0.09f, cap = StrokeCap.Round, join = androidx.compose.ui.graphics.StrokeJoin.Round)
        when (glyph) {
            Glyph.Grid -> {
                val cell = s * 0.34f
                val gap = s * 0.12f
                listOf(gap to gap, gap + cell + gap to gap, gap to gap + cell + gap, gap + cell + gap to gap + cell + gap).forEach { (x, y) ->
                    drawRoundRect(tint, Offset(x, y), Size(cell, cell), CornerRadius(s * 0.08f, s * 0.08f))
                }
            }
            Glyph.Car -> {
                drawRoundRect(
                    tint,
                    Offset(s * 0.08f, s * 0.38f),
                    Size(s * 0.84f, s * 0.32f),
                    CornerRadius(s * 0.12f, s * 0.12f),
                    style = stroke,
                )
                drawCircle(tint, s * 0.08f, Offset(s * 0.28f, s * 0.74f))
                drawCircle(tint, s * 0.08f, Offset(s * 0.72f, s * 0.74f))
                drawLine(tint, Offset(s * 0.22f, s * 0.38f), Offset(s * 0.34f, s * 0.18f), stroke.width, StrokeCap.Round)
                drawLine(tint, Offset(s * 0.78f, s * 0.38f), Offset(s * 0.66f, s * 0.18f), stroke.width, StrokeCap.Round)
                drawLine(tint, Offset(s * 0.34f, s * 0.18f), Offset(s * 0.66f, s * 0.18f), stroke.width, StrokeCap.Round)
            }
            Glyph.People -> {
                drawCircle(tint, s * 0.12f, Offset(s * 0.36f, s * 0.28f), style = stroke)
                drawCircle(tint, s * 0.12f, Offset(s * 0.66f, s * 0.28f), style = stroke)
                drawArc(tint, 200f, 140f, false, Offset(s * 0.16f, s * 0.48f), Size(s * 0.4f, s * 0.36f), style = stroke)
                drawArc(tint, 200f, 140f, false, Offset(s * 0.46f, s * 0.48f), Size(s * 0.4f, s * 0.36f), style = stroke)
            }
            Glyph.Search -> {
                drawCircle(tint, s * 0.28f, Offset(s * 0.42f, s * 0.42f), style = stroke)
                drawLine(tint, Offset(s * 0.62f, s * 0.62f), Offset(s * 0.84f, s * 0.84f), stroke.width, StrokeCap.Round)
            }
            Glyph.Sign -> {
                drawLine(tint, Offset(s * 0.5f, s * 0.18f), Offset(s * 0.5f, s * 0.88f), stroke.width, StrokeCap.Round)
                drawRoundRect(tint, Offset(s * 0.18f, s * 0.16f), Size(s * 0.46f, s * 0.28f), CornerRadius(s * 0.06f, s * 0.06f))
            }
            Glyph.Map -> {
                drawRoundRect(tint, Offset(s * 0.16f, s * 0.2f), Size(s * 0.68f, s * 0.58f), CornerRadius(s * 0.08f, s * 0.08f), style = stroke)
                drawLine(tint, Offset(s * 0.5f, s * 0.2f), Offset(s * 0.5f, s * 0.78f), stroke.width)
                drawLine(tint, Offset(s * 0.16f, s * 0.48f), Offset(s * 0.84f, s * 0.48f), stroke.width)
            }
            Glyph.Route -> {
                drawCircle(tint, s * 0.1f, Offset(s * 0.28f, s * 0.28f), style = stroke)
                drawCircle(tint, s * 0.1f, Offset(s * 0.72f, s * 0.72f), style = stroke)
                drawLine(tint, Offset(s * 0.36f, s * 0.36f), Offset(s * 0.64f, s * 0.64f), stroke.width, StrokeCap.Round)
            }
            Glyph.Bell -> {
                drawArc(tint, 200f, 140f, false, Offset(s * 0.2f, s * 0.12f), Size(s * 0.6f, s * 0.62f), style = stroke)
                drawLine(tint, Offset(s * 0.28f, s * 0.62f), Offset(s * 0.72f, s * 0.62f), stroke.width, StrokeCap.Round)
                drawCircle(tint, s * 0.07f, Offset(s * 0.5f, s * 0.78f))
            }
            Glyph.User -> {
                drawCircle(tint, s * 0.16f, Offset(s * 0.5f, s * 0.32f), style = stroke)
                drawArc(tint, 200f, 140f, false, Offset(s * 0.18f, s * 0.52f), Size(s * 0.64f, s * 0.42f), style = stroke)
            }
            Glyph.Locate -> {
                val arrow = Path().apply {
                    moveTo(s * 0.2f, s * 0.78f)
                    lineTo(s * 0.82f, s * 0.18f)
                    lineTo(s * 0.48f, s * 0.48f)
                    close()
                }
                drawPath(arrow, tint)
            }
            Glyph.Layers -> {
                drawRoundRect(tint, Offset(s * 0.22f, s * 0.18f), Size(s * 0.56f, s * 0.22f), CornerRadius(s * 0.06f, s * 0.06f), style = stroke)
                drawRoundRect(tint, Offset(s * 0.16f, s * 0.4f), Size(s * 0.68f, s * 0.22f), CornerRadius(s * 0.06f, s * 0.06f), style = stroke)
                drawRoundRect(tint, Offset(s * 0.22f, s * 0.62f), Size(s * 0.56f, s * 0.22f), CornerRadius(s * 0.06f, s * 0.22f), style = stroke)
            }
            Glyph.Pin -> {
                drawCircle(tint, s * 0.22f, Offset(s * 0.5f, s * 0.38f), style = stroke)
                drawLine(tint, Offset(s * 0.5f, s * 0.58f), Offset(s * 0.5f, s * 0.86f), stroke.width, StrokeCap.Round)
            }
        }
    }
}

@Composable
private fun InfoPage(title: String, body: String) {
    Column(Modifier.fillMaxSize().padding(24.dp)) {
        Text(title, color = Ink, fontWeight = FontWeight.Bold, fontSize = 28.sp)
        Spacer(Modifier.height(8.dp))
        Text(body, color = Muted, fontSize = 16.sp)
    }
}

@Composable
private fun AlertsPage(alerts: List<AlertRow>, onOpen: (AlertRow) -> Unit) {
    Column(Modifier.fillMaxSize().padding(horizontal = 20.dp, vertical = 16.dp)) {
        Text("Alertas", color = Ink, fontWeight = FontWeight.Bold, fontSize = 28.sp)
        Spacer(Modifier.height(8.dp))
        if (alerts.isEmpty()) {
            Text("No hay alertas para hoy.", color = Muted, fontSize = 16.sp)
        } else {
            LazyColumn(Modifier.weight(1f)) {
                items(alerts, key = { it.id + it.whenLabel.orEmpty() }) { alert ->
                    Column(
                        Modifier.fillMaxWidth().clickable { onOpen(alert) }.padding(vertical = 10.dp),
                    ) {
                        Text(alert.title, color = if (alert.severity == "critical") Red else Ink, fontWeight = FontWeight.SemiBold)
                        Text(alert.detail, color = Ink, fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        Text(listOfNotNull(alert.plate?.let(::formatPlate), alert.whenLabel).joinToString(" · "), color = Muted, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

@Composable
private fun AccountPage(session: PortalSession, onLogout: () -> Unit, onCompany: (Int) -> Unit) {
    Column(Modifier.fillMaxSize().padding(24.dp)) {
        Text("Cuenta", color = Ink, fontWeight = FontWeight.Bold, fontSize = 28.sp)
        Spacer(Modifier.height(16.dp))
        Text(session.userLabel, color = Ink, fontWeight = FontWeight.Bold, fontSize = 22.sp)
        Text(session.activeCompanyName ?: "Sin empresa", color = Muted, fontSize = 15.sp)
        Spacer(Modifier.height(12.dp))
        Text(
            "Inicio de sesión válido.",
            color = Green,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.clip(RoundedCornerShape(99.dp)).background(GreenSoft).padding(horizontal = 12.dp, vertical = 6.dp),
        )
        if (session.companies.size > 1) {
            Spacer(Modifier.height(18.dp))
            Text("Empresas", color = Muted, fontSize = 13.sp)
            session.companies.forEach { company ->
                Text(
                    company.name,
                    color = if (company.id == session.activeCompanyId) Red else Ink,
                    fontWeight = if (company.id == session.activeCompanyId) FontWeight.Bold else FontWeight.Normal,
                    modifier = Modifier.clickable { onCompany(company.id) }.padding(vertical = 6.dp),
                )
            }
        }
        Spacer(Modifier.height(24.dp))
        Text(
            "Cerrar sesión",
            color = Color.White,
            fontWeight = FontWeight.Bold,
            modifier = Modifier
                .clip(RoundedCornerShape(14.dp))
                .background(Red)
                .clickable(onClick = onLogout)
                .padding(horizontal = 18.dp, vertical = 12.dp),
        )
    }
}

private fun formatPlate(plate: String): String {
    val clean = plate.uppercase().filter { it.isLetterOrDigit() }
    val chile = Regex("^[A-Z]{4}\\d{2}$").matches(clean) || Regex("^[A-Z]{2}\\d{4}$").matches(clean)
    return if (chile) "${clean.take(2)}·${clean.drop(2).take(2)}·${clean.drop(4)}" else clean
}

@Composable
private fun SosSheet(onClose: () -> Unit) {
    Box(Modifier.fillMaxSize().background(Color(0x66000000)).clickable(onClick = onClose)) {
        Column(
            Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                .background(Color.White)
                .clickable { }
                .padding(24.dp),
        ) {
            Text("¿Necesitas ayuda?", color = Ink, fontWeight = FontWeight.Bold, fontSize = 28.sp)
            Spacer(Modifier.height(8.dp))
            Text(
                "El aviso a tu familia y a los contactos se envía desde el teléfono. Desde aquí puedes ver los números de emergencia.",
                color = Muted,
                fontSize = 15.sp,
            )
            Spacer(Modifier.height(16.dp))
            listOf("Carabineros 133", "Ambulancia 131", "Bomberos 132").forEach { line ->
                Text(line, color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 18.sp, modifier = Modifier.padding(vertical = 6.dp))
            }
            Spacer(Modifier.height(12.dp))
            Text(
                "Cerrar",
                color = Red,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.clickable(onClick = onClose).padding(vertical = 8.dp),
            )
        }
    }
}
