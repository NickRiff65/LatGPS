package cl.latgps.kmp

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

private val Ink = Color(0xFF1D1D1B)
private val Muted = Color(0xFF5A5A56)
private val Bone = Color(0xFFF4F3F0)
private val Red = Color(0xFFCA181A)
private val Line = Color(0xFFE6E5E1)

enum class AppDest {
    Mapa,
    Recorridos,
    Alertas,
    Cuenta,
    Sos,
    Geocercas,
    Ruta,
    Familia,
    Vehiculos,
    Mantencion,
    Vencimientos,
    Contactos,
    Plan,
    Clave,
    Notificaciones,
}

@Composable
fun AppPage(
    dest: AppDest,
    token: String,
    vehicle: VehiclePin?,
    alerts: List<AlertRow>,
    companies: List<CompanyOption>,
    activeCompanyId: Int?,
    userLabel: String,
    onBack: () -> Unit,
    onOpenAlert: (AlertRow) -> Unit,
    onCompany: (Int) -> Unit,
    onLogout: () -> Unit,
    onOpen: (AppDest) -> Unit,
) {
    when (dest) {
        AppDest.Recorridos -> TripsPage(token, vehicle, onBack)
        AppDest.Alertas -> AlertsBrowser(alerts, onBack, onOpenAlert)
        AppDest.Geocercas -> ZonesPage(token, onBack)
        AppDest.Ruta -> RoutePage(vehicle, onBack)
        AppDest.Cuenta -> AccountMenu(userLabel, companies, activeCompanyId, onBack, onCompany, onLogout, onOpen)
        AppDest.Sos -> SimplePage("SOS", onBack) {
            Text("Mantén presionado el botón rojo del mapa para pedir ayuda.", color = Ink, fontSize = 16.sp)
            Text("Carabineros 133", color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 18.sp, modifier = Modifier.padding(top = 12.dp))
            Text("Ambulancia 131", color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 18.sp)
            Text("Bomberos 132", color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 18.sp)
            Text("El aviso a la familia sale desde el teléfono. Esta cuenta de flota no tiene integrantes.", color = Muted, modifier = Modifier.padding(top = 12.dp))
        }
        AppDest.Familia -> SimplePage("Mi familia", onBack) {
            Text("Esta cuenta es de flota. El portal no trae integrantes, invitaciones ni fichas.", color = Ink, fontSize = 16.sp)
        }
        AppDest.Vehiculos -> SimplePage("Vehículos", onBack) {
            Text(vehicle?.let { "${formatPlate(it.plate)} · ${it.subtitle}" } ?: "Sin vehículo elegido.", color = Ink, fontSize = 16.sp)
            Text("La patente y el plan los gestiona LATGPS.", color = Muted, modifier = Modifier.padding(top = 8.dp))
        }
        AppDest.Mantencion -> SimplePage("Mantenimiento", onBack) {
            Text("Aceite, neumáticos, frenos y filtros se calculan con los km del GPS.", color = Ink, fontSize = 16.sp)
            Text("El odómetro de servicio todavía no llega en esta API.", color = Muted, modifier = Modifier.padding(top = 8.dp))
        }
        AppDest.Vencimientos -> SimplePage("Vencimientos", onBack) {
            Text("Permiso de circulación, SOAP, revisión técnica y licencia.", color = Ink, fontSize = 16.sp)
            Text("Los avisos de 30, 15, 7 y 1 día se programan en el teléfono.", color = Muted, modifier = Modifier.padding(top = 8.dp))
        }
        AppDest.Contactos -> SimplePage("Contactos de emergencia", onBack) {
            Text("Son las personas a las que avisa el SOS. El portal de flota no entregó esa lista.", color = Ink, fontSize = 16.sp)
        }
        AppDest.Plan -> SimplePage("Plan", onBack) {
            Text(companies.firstOrNull { it.id == activeCompanyId }?.name ?: "Empresa activa", color = Ink, fontWeight = FontWeight.Bold, fontSize = 20.sp)
            Text("Los planes de la app son Basic, Lite, Seguimiento Activo y Sistema Antirrobo. Esta sesión usa el portal de la empresa.", color = Muted, modifier = Modifier.padding(top = 8.dp))
        }
        AppDest.Notificaciones -> SimplePage("Notificaciones", onBack) {
            Text("Canales: SOS de la familia, seguridad del vehículo, alertas, avisos y recordatorios.", color = Ink, fontSize = 16.sp)
            Text("En el escritorio no hay push. Las alertas de hoy están en la pestaña Alertas.", color = Muted, modifier = Modifier.padding(top = 8.dp))
        }
        AppDest.Clave -> PasswordPage(userLabel, onBack)
        else -> Unit
    }
}

@Composable
private fun TripsPage(token: String, vehicle: VehiclePin?, onBack: () -> Unit) {
    var days by remember { mutableStateOf<List<TripDay>>(emptyList()) }
    var line by remember { mutableStateOf<List<Pair<Double, Double>>>(emptyList()) }
    var minutes by remember { mutableStateOf(0) }
    var maxKmh by remember { mutableStateOf(0) }
    var picked by remember { mutableStateOf(portalToday()) }
    val strip = remember { portalRecentDays(90) }
    LaunchedEffect(token, vehicle?.id) {
        val id = vehicle?.id ?: return@LaunchedEffect
        days = loadTripDays(token, id)
        val today = portalToday()
        picked = if (days.any { it.date == today && it.hasData }) today else days.firstOrNull { it.hasData }?.date ?: today
    }
    LaunchedEffect(token, vehicle?.id, picked) {
        val id = vehicle?.id ?: return@LaunchedEffect
        val track = loadTrack(token, id, picked)
        line = track.line
        minutes = track.minutes
        maxKmh = track.maxKmh
    }
    val km = days.firstOrNull { it.date == picked }?.km ?: 0.0
    val active = days.filter { it.hasData }.map { it.date }.toSet()
    Column(Modifier.fillMaxSize().background(Bone)) {
        Row(
            Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Recorridos", color = Ink, fontWeight = FontWeight.Black, fontSize = 34.sp, modifier = Modifier.weight(1f))
            Text(
                "Día",
                color = Ink,
                fontWeight = FontWeight.SemiBold,
                fontSize = 14.sp,
                modifier = Modifier.clip(RoundedCornerShape(99.dp)).background(Color.White).padding(horizontal = 14.dp, vertical = 8.dp),
            )
        }
        Row(
            Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            strip.forEach { date ->
                val selected = date == picked
                Column(
                    Modifier
                        .width(56.dp)
                        .height(72.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(if (selected) Ink else Color.White)
                        .clickable { picked = date },
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                ) {
                    Text(weekdayOf(date), color = if (selected) Bone else Muted, fontSize = 12.sp)
                    Text(date.takeLast(2).trimStart('0'), color = if (selected) Color.White else Ink, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    Box(
                        Modifier
                            .padding(top = 2.dp)
                            .size(6.dp)
                            .clip(CircleShape)
                            .background(if (date in active) Red else Color.Transparent),
                    )
                }
            }
        }
        Text(
            "Tu plan guarda 90 días de historial.",
            color = Muted,
            fontSize = 13.sp,
            modifier = Modifier.padding(horizontal = 20.dp, vertical = 10.dp),
        )
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp)) {
            if (line.isNotEmpty()) {
                OsmMap(
                    polyline = line,
                    fitToken = line.size,
                    bottomInset = 0.dp,
                    modifier = Modifier.fillMaxWidth().height(210.dp).clip(RoundedCornerShape(20.dp)),
                )
            }
            Row(Modifier.fillMaxWidth().padding(top = 14.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(if (picked == portalToday()) "HOY" else picked, color = Muted, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, modifier = Modifier.weight(1f))
                Text("Compartir", color = Red, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                StatCard("Recorridos", "${"%.1f".format(km)} km", Modifier.weight(1f))
                StatCard("En marcha", formatHours(minutes), Modifier.weight(1f))
            }
            if (maxKmh > 0) {
                Spacer(Modifier.height(10.dp))
                StatCard("Velocidad máx.", "$maxKmh km/h", Modifier.fillMaxWidth())
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}

@Composable
private fun StatCard(label: String, value: String, modifier: Modifier) {
    Column(
        modifier.clip(RoundedCornerShape(18.dp)).background(Color.White).padding(16.dp),
    ) {
        Text(value, color = Ink, fontWeight = FontWeight.Black, fontSize = 28.sp)
        Text(label, color = Muted, fontSize = 13.sp)
    }
}

@Composable
private fun ZonesPage(token: String, onBack: () -> Unit) {
    var zones by remember { mutableStateOf<List<GeoZone>>(emptyList()) }
    LaunchedEffect(token) { zones = loadZones(token) }
    PageFrame("Geocercas", "Entran y salen del vehículo", onBack) {
        if (zones.isEmpty()) Text("Esta empresa no tiene zonas.", color = Muted)
        zones.forEach { zone ->
            Column(Modifier.fillMaxWidth().padding(vertical = 8.dp)) {
                Text(zone.name, color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
                Text(zone.kind, color = Muted, fontSize = 13.sp)
            }
        }
    }
}

@Composable
private fun RoutePage(vehicle: VehiclePin?, onBack: () -> Unit) {
    var query by remember { mutableStateOf("") }
    var places by remember { mutableStateOf<List<PlaceHit>>(emptyList()) }
    var route by remember { mutableStateOf<DriveRoute?>(null) }
    var status by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    PageFrame("Cómo llegar", vehicle?.let { formatPlate(it.plate) }, onBack) {
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Color.White).padding(12.dp),
        ) {
            BasicTextField(
                value = query,
                onValueChange = { query = it },
                singleLine = true,
                textStyle = TextStyle(color = Ink, fontSize = 16.sp),
                cursorBrush = SolidColor(Red),
                modifier = Modifier.weight(1f),
                decorationBox = { inner ->
                    if (query.isEmpty()) Text("¿A dónde vas?", color = Muted)
                    inner()
                },
            )
            Text(
                "Buscar",
                color = Red,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.clickable {
                    val origin = vehicle
                    if (origin?.lat == null || origin.lng == null) {
                        status = "Este vehículo no tiene posición."
                        return@clickable
                    }
                    scope.launch {
                        status = "Buscando…"
                        places = searchPlaces(query)
                        status = if (places.isEmpty()) "Sin resultados." else ""
                    }
                },
            )
        }
        if (status.isNotBlank()) Text(status, color = Muted, modifier = Modifier.padding(top = 8.dp))
        places.forEach { place ->
            Text(
                place.name,
                color = Ink,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.fillMaxWidth().clickable {
                    val lat = vehicle?.lat ?: return@clickable
                    val lng = vehicle.lng ?: return@clickable
                    scope.launch {
                        status = "Calculando la ruta…"
                        route = driveRoute(lat, lng, place.lat, place.lng)
                        status = if (route == null) "No hay ruta." else ""
                    }
                }.padding(vertical = 8.dp),
            )
        }
        route?.let { drive ->
            Text("${drive.minutes} min  ·  ${"%.1f".format(drive.km)} km", color = Ink, fontWeight = FontWeight.Bold, fontSize = 20.sp)
            OsmMap(
                polyline = drive.line,
                fitToken = drive.line.size,
                modifier = Modifier.fillMaxWidth().height(260.dp).clip(RoundedCornerShape(16.dp)),
            )
        }
    }
}

@Composable
private fun AlertsBrowser(alerts: List<AlertRow>, onBack: () -> Unit, onOpen: (AlertRow) -> Unit) {
    PageFrame("Alertas", "Hoy", onBack) {
        if (alerts.isEmpty()) Text("No hay alertas para hoy.", color = Muted)
        alerts.forEach { alert ->
            Column(Modifier.fillMaxWidth().clickable { onOpen(alert) }.padding(vertical = 8.dp)) {
                Text(alert.title, color = if (alert.severity == "critical") Red else Ink, fontWeight = FontWeight.SemiBold)
                Text(alert.detail, color = Ink, fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(listOfNotNull(alert.plate, alert.whenLabel).joinToString(" · "), color = Muted, fontSize = 12.sp)
            }
        }
    }
}

@Composable
private fun AccountMenu(
    userLabel: String,
    companies: List<CompanyOption>,
    activeCompanyId: Int?,
    onBack: () -> Unit,
    onCompany: (Int) -> Unit,
    onLogout: () -> Unit,
    onOpen: (AppDest) -> Unit,
) {
    PageFrame("Cuenta", userLabel, onBack) {
        Text("Inicio de sesión válido.", color = Color(0xFF15803D), fontWeight = FontWeight.SemiBold)
        MenuRow("Mi familia") { onOpen(AppDest.Familia) }
        MenuRow("Vehículos") { onOpen(AppDest.Vehiculos) }
        MenuRow("Contactos de emergencia") { onOpen(AppDest.Contactos) }
        MenuRow("Mantenimiento por kilometraje") { onOpen(AppDest.Mantencion) }
        MenuRow("Recordatorios de vencimientos") { onOpen(AppDest.Vencimientos) }
        MenuRow("Notificaciones") { onOpen(AppDest.Notificaciones) }
        MenuRow("Planes") { onOpen(AppDest.Plan) }
        MenuRow("Cambiar contraseña") { onOpen(AppDest.Clave) }
        MenuRow("Geocercas") { onOpen(AppDest.Geocercas) }
        if (companies.size > 1) {
            Text("Empresas", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(top = 12.dp))
            companies.forEach { company ->
                Text(
                    company.name,
                    color = if (company.id == activeCompanyId) Red else Ink,
                    fontWeight = if (company.id == activeCompanyId) FontWeight.Bold else FontWeight.Normal,
                    modifier = Modifier.fillMaxWidth().clickable { onCompany(company.id) }.padding(vertical = 6.dp),
                )
            }
        }
        Text(
            "Cerrar sesión",
            color = Color.White,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(top = 16.dp).clip(RoundedCornerShape(12.dp)).background(Red).clickable(onClick = onLogout).padding(horizontal = 16.dp, vertical = 12.dp),
        )
    }
}

@Composable
private fun PasswordPage(login: String, onBack: () -> Unit) {
    var message by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    PageFrame("Cambiar contraseña", "Te escribimos al correo de la cuenta", onBack) {
        Text(
            "Pedir enlace",
            color = Color.White,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.clip(RoundedCornerShape(12.dp)).background(Red).clickable {
                scope.launch { message = requestPasswordReset(login) }
            }.padding(horizontal = 16.dp, vertical = 12.dp),
        )
        message?.let { Text(it, color = Ink, modifier = Modifier.padding(top = 12.dp)) }
    }
}

@Composable
private fun SimplePage(title: String, onBack: () -> Unit, content: @Composable () -> Unit) {
    PageFrame(title, null, onBack) { content() }
}

@Composable
private fun PageFrame(title: String, subtitle: String?, onBack: () -> Unit, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxSize().background(Bone)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 8.dp)) {
            Text("←", color = Ink, fontSize = 22.sp, modifier = Modifier.clickable(onClick = onBack).padding(8.dp))
            Column {
                Text(title, color = Ink, fontWeight = FontWeight.Bold, fontSize = 22.sp)
                if (!subtitle.isNullOrBlank()) Text(subtitle, color = Muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            content()
            Spacer(Modifier.height(24.dp))
        }
    }
}

@Composable
private fun MenuRow(label: String, onClick: () -> Unit) {
    Text(label, color = Ink, fontSize = 16.sp, modifier = Modifier.fillMaxWidth().clickable(onClick = onClick).padding(vertical = 10.dp))
}

private fun formatPlate(plate: String): String {
    val clean = plate.uppercase().filter { it.isLetterOrDigit() }
    val chile = Regex("^[A-Z]{4}\\d{2}$").matches(clean) || Regex("^[A-Z]{2}\\d{4}$").matches(clean)
    return if (chile) "${clean.take(2)}·${clean.drop(2).take(2)}·${clean.drop(4)}" else clean
}

private fun weekdayOf(iso: String): String {
    val parts = iso.split("-")
    if (parts.size != 3) return ""
    val calendar = java.util.Calendar.getInstance()
    calendar.set(parts[0].toInt(), parts[1].toInt() - 1, parts[2].toInt())
    return listOf("dom", "lun", "mar", "mié", "jue", "vie", "sáb")[calendar.get(java.util.Calendar.DAY_OF_WEEK) - 1]
}

private fun formatHours(minutes: Int): String {
    val hours = minutes / 60
    val rest = minutes % 60
    return if (hours > 0) "$hours h $rest min" else "$rest min"
}
