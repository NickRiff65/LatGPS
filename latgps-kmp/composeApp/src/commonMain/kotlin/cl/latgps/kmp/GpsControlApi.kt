package cl.latgps.kmp

import io.ktor.client.HttpClient
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.request.accept
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.contentType
import io.ktor.serialization.kotlinx.json.json
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/**
 * Login del portal GPSCONTROL.
 * Misma cuenta que https://tracking.gpscontrol.cl/login
 * Contrato: POST /api/v1/portal/auth/login
 */
private const val API = "https://heartgps.gpscontrol.cl/api/v1"

data class LoginOutcome(
    val ok: Boolean,
    val headline: String,
    val details: List<String> = emptyList(),
    val session: PortalSession? = null,
)

data class PortalSession(
    val accessToken: String,
    val refreshToken: String?,
    val userLabel: String,
    val activeCompanyId: Int?,
    val activeCompanyName: String?,
    val companies: List<CompanyOption>,
)

data class CompanyOption(val id: Int, val name: String)

data class VehiclePin(
    val id: String,
    val plate: String,
    val subtitle: String,
    val company: String?,
    val lat: Double?,
    val lng: Double?,
    val speedKmh: Int?,
    val ignitionOn: Boolean?,
    val heading: Float = 0f,
    val gsm: Int? = null,
    val satellites: Int? = null,
)

data class AlertRow(
    val id: String,
    val title: String,
    val detail: String,
    val plate: String?,
    val whenLabel: String?,
    val severity: String?,
    val lat: Double?,
    val lng: Double?,
)

data class FleetPayload(
    val vehicles: List<VehiclePin>,
    val alerts: List<AlertRow>,
    val problem: String?,
)

@Serializable
private data class LoginRequest(
    val usernameOrEmail: String,
    val password: String,
)

@Serializable
private data class SelectCompanyRequest(val companyId: Int)

@Serializable
private data class RefreshRequest(val refreshToken: String)

private val json = Json { ignoreUnknownKeys = true; isLenient = true }

private val client = HttpClient {
    install(ContentNegotiation) { json(json) }
    install(HttpTimeout) {
        requestTimeoutMillis = 20_000
        connectTimeoutMillis = 12_000
    }
}

suspend fun login(usernameOrEmail: String, password: String): LoginOutcome {
    val response = try {
        client.post("$API/portal/auth/login") {
            contentType(ContentType.Application.Json)
            accept(ContentType.Application.Json)
            setBody(LoginRequest(usernameOrEmail.trim(), password))
        }
    } catch (_: Exception) {
        return LoginOutcome(
            ok = false,
            headline = "No pudimos conectarnos con GPSCONTROL. Revisa tu conexión.",
        )
    }
    val raw = response.bodyAsText()
    return parseLogin(response.status.value, raw)
}

internal fun parseLogin(status: Int, raw: String): LoginOutcome {
    val root = runCatching { json.parseToJsonElement(raw).jsonObject }.getOrNull()
    // El portal responde { success, data, timestamp }. El error plano trae message en la raíz.
    val payload = (root?.get("data") as? JsonObject) ?: root
    val serverMessage = (payload?.messageText() ?: root?.messageText())?.takeIf { it.isNotBlank() }
    val token = payload?.primitive("accessToken")
        ?: payload?.primitive("access_token")
        ?: payload?.primitive("token")
    val accepted = (root?.bool("success") != false) && responseOk(status) && !token.isNullOrBlank()
    if (accepted && payload != null) {
        val user = payload["user"] as? JsonObject
        val username = user?.primitive("username")
            ?: user?.primitive("name")
            ?: user?.primitive("fullName")
            ?: user?.primitive("email")
        val company = payload.primitive("activeCompanyId")
        val expiresIn = payload.primitive("expiresIn")?.toIntOrNull()
        val details = buildList {
            username?.let { add("Usuario: $it") }
            company?.let { add("Empresa activa: $it") }
            expiresIn?.let { add("La sesión dura ${it / 60} min.") }
        }
        return LoginOutcome(ok = true, headline = "Inicio de sesión válido.", details = details, session = sessionFrom(payload))
    }
    val twoFactor = payload?.bool("requires2fa") == true ||
        payload?.bool("twoFactorRequired") == true ||
        !payload?.primitive("pendingToken").isNullOrBlank()
    val headline = when {
        twoFactor && token.isNullOrBlank() -> "La cuenta pide verificación en dos pasos. El servidor no entregó la sesión."
        !serverMessage.isNullOrBlank() -> serverMessage
        status == 401 || status == 400 || status == 403 -> "Credenciales inválidas"
        else -> "No se pudo validar el inicio de sesión (HTTP $status)."
    }
    return LoginOutcome(ok = false, headline = headline)
}

suspend fun selectCompany(session: PortalSession, companyId: Int): PortalSession {
    val response = client.post("$API/portal/auth/select-company") {
        contentType(ContentType.Application.Json)
        accept(ContentType.Application.Json)
        header(HttpHeaders.Authorization, "Bearer ${session.accessToken}")
        setBody(SelectCompanyRequest(companyId))
    }
    val raw = response.bodyAsText()
    if (!responseOk(response.status.value)) {
        val message = runCatching { json.parseToJsonElement(raw).jsonObject.messageText() }.getOrNull()
        error(message ?: "No se pudo cambiar de empresa.")
    }
    val payload = runCatching { json.parseToJsonElement(raw).jsonObject }.getOrNull()
        ?.let { (it["data"] as? JsonObject) ?: it }
    return sessionFrom(payload, session) ?: session.copy(
        activeCompanyId = companyId,
        activeCompanyName = session.companies.firstOrNull { it.id == companyId }?.name,
    )
}

suspend fun loadFleet(session: PortalSession): Pair<PortalSession, FleetPayload> {
    var current = session
    var vehiclesResponse = rawGet("/portal/vehicles", current.accessToken)
    if (vehiclesResponse.first == 401) {
        val refreshed = refresh(current)
        if (refreshed != null) {
            current = refreshed
            vehiclesResponse = rawGet("/portal/vehicles", current.accessToken)
        }
    }
    val positionsResponse = rawGet(
        "/portal/fleet/positions?updatedSince=1970-01-01T00:00:00.000Z",
        current.accessToken,
    )
    val alertsResponse = rawGet("/portal/alerts/feed?timezone=America/Santiago&limit=40", current.accessToken)
    if (!responseOk(vehiclesResponse.first) && !responseOk(positionsResponse.first)) {
        val message = messageOf(vehiclesResponse.second) ?: "No se pudo cargar la flota."
        return current to FleetPayload(emptyList(), emptyList(), message)
    }
    val byId = parseVehicles(vehiclesResponse.second).associateBy { it.primitive("id").orEmpty() }
    val positions = parsePositions(positionsResponse.second)
    val ids = (byId.keys + positions.keys).filter { it.isNotBlank() }
    val vehicles = ids.map { id -> pin(id, byId[id], positions[id]) }.sortedBy { it.plate }
    val alerts = if (responseOk(alertsResponse.first)) parseAlerts(alertsResponse.second) else emptyList()
    return current to FleetPayload(vehicles, alerts, null)
}

private suspend fun refresh(session: PortalSession): PortalSession? {
    val token = session.refreshToken ?: return null
    val response = try {
        client.post("$API/portal/auth/refresh") {
            contentType(ContentType.Application.Json)
            accept(ContentType.Application.Json)
            setBody(RefreshRequest(token))
        }
    } catch (_: Exception) {
        return null
    }
    if (!responseOk(response.status.value)) return null
    val payload = runCatching { json.parseToJsonElement(response.bodyAsText()).jsonObject }.getOrNull()
        ?.let { (it["data"] as? JsonObject) ?: it }
    return sessionFrom(payload, session)
}

private suspend fun rawGet(path: String, token: String): Pair<Int, String> = try {
    val response = client.get(API + path) {
        accept(ContentType.Application.Json)
        header(HttpHeaders.Authorization, "Bearer $token")
    }
    response.status.value to response.bodyAsText()
} catch (_: Exception) {
    0 to ""
}

private fun messageOf(raw: String): String? =
    runCatching { json.parseToJsonElement(raw).jsonObject.messageText() }.getOrNull()

private fun sessionFrom(payload: JsonObject?, fallback: PortalSession? = null): PortalSession? {
    if (payload == null) return null
    val token = payload.primitive("accessToken") ?: fallback?.accessToken ?: return null
    val user = payload["user"] as? JsonObject
    val label = listOfNotNull(user?.primitive("firstName"), user?.primitive("lastName"))
        .joinToString(" ")
        .ifBlank { user?.primitive("username") ?: user?.primitive("name") ?: fallback?.userLabel ?: "Usuario" }
    val companies = payload.array("memberships").mapNotNull { membership ->
        val id = membership.primitive("companyId")?.toIntOrNull() ?: return@mapNotNull null
        CompanyOption(id, membership.primitive("companyName") ?: "Empresa $id")
    }.distinctBy { it.id }.ifEmpty { fallback?.companies.orEmpty() }
    val active = payload.primitive("activeCompanyId")?.toIntOrNull() ?: fallback?.activeCompanyId
    return PortalSession(
        accessToken = token,
        refreshToken = payload.primitive("refreshToken") ?: fallback?.refreshToken,
        userLabel = label,
        activeCompanyId = active,
        activeCompanyName = companies.firstOrNull { it.id == active }?.name ?: fallback?.activeCompanyName,
        companies = companies,
    )
}

private fun parseVehicles(raw: String): List<JsonObject> {
    val data = runCatching { json.parseToJsonElement(raw).jsonObject["data"] }.getOrNull()
    return (data as? JsonArray)?.mapNotNull { it as? JsonObject }.orEmpty()
}

private fun parsePositions(raw: String): Map<String, JsonObject> {
    val data = runCatching { json.parseToJsonElement(raw).jsonObject["data"] as? JsonObject }.getOrNull()
    val list = (data?.get("positions") as? JsonArray)?.mapNotNull { it as? JsonObject }.orEmpty()
    return list.mapNotNull { position ->
        val id = position.primitive("vehicleId") ?: return@mapNotNull null
        id to position
    }.toMap()
}

private fun parseAlerts(raw: String): List<AlertRow> {
    val data = runCatching { json.parseToJsonElement(raw).jsonObject["data"] as? JsonObject }.getOrNull()
    val items = (data?.get("items") as? JsonArray)?.mapNotNull { it as? JsonObject }.orEmpty()
    return items.map { item ->
        AlertRow(
            id = item.primitive("id") ?: item.primitive("occurredAt").orEmpty(),
            title = item.primitive("label") ?: item.primitive("code") ?: "Alerta",
            detail = item.primitive("message").orEmpty(),
            plate = item.primitive("plateNumber") ?: item.primitive("internalCode"),
            whenLabel = item.primitive("occurredAt")?.replace('T', ' ')?.take(16),
            severity = item.primitive("severity"),
            lat = item.primitive("latitude")?.toDoubleOrNull(),
            lng = item.primitive("longitude")?.toDoubleOrNull(),
        )
    }
}

private fun pin(id: String, vehicle: JsonObject?, position: JsonObject?): VehiclePin {
    val plate = vehicle?.primitive("plateNumber")
        ?: position?.primitive("plateNumber")
        ?: vehicle?.primitive("internalCode")
        ?: id
    val brand = listOfNotNull(vehicle?.primitive("brand"), vehicle?.primitive("model"))
        .joinToString(" ")
        .ifBlank { vehicle?.primitive("vehicleType") ?: position?.primitive("vehicleType").orEmpty() }
    return VehiclePin(
        id = id,
        plate = plate,
        subtitle = brand,
        company = vehicle?.primitive("companyName"),
        lat = position?.primitive("lat")?.toDoubleOrNull(),
        lng = position?.primitive("lng")?.toDoubleOrNull(),
        speedKmh = position?.primitive("speed")?.toDoubleOrNull()?.toInt(),
        ignitionOn = position?.bool("ignitionOn"),
        heading = position?.primitive("heading")?.toFloatOrNull() ?: 0f,
        gsm = position?.primitive("gsmSignal")?.toIntOrNull(),
        satellites = position?.primitive("satellites")?.toIntOrNull(),
    )
}

private fun JsonObject.array(key: String): List<JsonObject> =
    (this[key] as? JsonArray)?.mapNotNull { it as? JsonObject }.orEmpty()

private fun responseOk(status: Int) = status in 200..299

data class TripDay(val date: String, val km: Double, val hasData: Boolean)

data class GeoZone(val id: String, val name: String, val kind: String)

suspend fun requestPasswordReset(login: String): String {
    val response = try {
        client.post("$API/portal/auth/forgot-password") {
            contentType(ContentType.Application.Json)
            accept(ContentType.Application.Json)
            setBody(ForgotRequest(login.trim()))
        }
    } catch (_: Exception) {
        return "No pudimos conectarnos con GPSCONTROL."
    }
    val raw = response.bodyAsText()
    val message = runCatching { json.parseToJsonElement(raw).jsonObject.messageText() }.getOrNull()
    return message ?: if (responseOk(response.status.value)) {
        "Si la cuenta existe, el portal envió las instrucciones."
    } else {
        "No se pudo pedir el cambio de contraseña."
    }
}

suspend fun loadTripDays(token: String, vehicleId: String): List<TripDay> {
    val to = todayIso()
    val from = daysAgoIso(89)
    val response = rawGet("/portal/history/calendar?vehicleId=$vehicleId&from=$from&to=$to", token)
    if (!responseOk(response.first)) return emptyList()
    val data = runCatching { json.parseToJsonElement(response.second).jsonObject["data"] as? JsonObject }.getOrNull()
    return data?.array("days")?.map { day ->
        TripDay(
            date = day.primitive("date").orEmpty(),
            km = day.primitive("distanceKm")?.toDoubleOrNull() ?: 0.0,
            hasData = day.bool("hasData") == true,
        )
    }.orEmpty().reversed()
}

data class DayTrack(
    val line: List<Pair<Double, Double>>,
    val minutes: Int,
    val maxKmh: Int,
)

suspend fun loadTrack(token: String, vehicleId: String, day: String): DayTrack {
    val empty = DayTrack(emptyList(), 0, 0)
    val response = rawGet("/portal/history/track?vehicleId=$vehicleId&from=$day&to=$day", token)
    if (!responseOk(response.first)) return empty
    val points = runCatching {
        json.parseToJsonElement(response.second).jsonObject["data"] as? JsonObject
    }.getOrNull()?.get("points") as? JsonObject ?: return empty
    val lats = (points["lat"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull?.toDoubleOrNull() }.orEmpty()
    val lngs = (points["lng"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull?.toDoubleOrNull() }.orEmpty()
    val times = (points["t"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull?.toDoubleOrNull() }.orEmpty()
    val speeds = (points["spd"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull?.toDoubleOrNull() }.orEmpty()
    val count = minOf(lats.size, lngs.size)
    if (count == 0) return empty
    val step = (count / 350).coerceAtLeast(1)
    val line = (0 until count step step).map { lats[it] to lngs[it] }
    val minutes = if (times.size >= 2) ((times.last() - times.first()) / 60000.0).toInt().coerceAtLeast(0) else 0
    val maxKmh = speeds.maxOrNull()?.toInt() ?: 0
    return DayTrack(line, minutes, maxKmh)
}

suspend fun loadZones(token: String): List<GeoZone> {
    val response = rawGet("/portal/geofences/geojson", token)
    if (!responseOk(response.first)) return emptyList()
    val data = runCatching { json.parseToJsonElement(response.second).jsonObject["data"] as? JsonObject }.getOrNull()
    val features = (data?.get("features") as? JsonArray)?.mapNotNull { it as? JsonObject }.orEmpty()
    return features.map { feature ->
        val props = feature["properties"] as? JsonObject
        GeoZone(
            id = feature.primitive("id") ?: props?.primitive("id").orEmpty(),
            name = props?.primitive("name") ?: props?.primitive("code") ?: "Zona",
            kind = props?.primitive("geofenceType") ?: feature.obj("geometry")?.primitive("type") ?: "zona",
        )
    }
}

data class PlaceHit(val name: String, val lat: Double, val lng: Double)

data class DriveRoute(val km: Double, val minutes: Int, val line: List<Pair<Double, Double>>)

suspend fun searchPlaces(query: String): List<PlaceHit> {
    if (query.isBlank()) return emptyList()
    val url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=" +
        java.net.URLEncoder.encode(query, "UTF-8")
    val response = try {
        client.get(url) {
            header(HttpHeaders.UserAgent, "LATGPS-KMP/1.0")
            accept(ContentType.Application.Json)
        }
    } catch (_: Exception) {
        return emptyList()
    }
    val array = runCatching { json.parseToJsonElement(response.bodyAsText()) as? JsonArray }.getOrNull() ?: return emptyList()
    return array.mapNotNull { item ->
        val obj = item as? JsonObject ?: return@mapNotNull null
        val lat = obj.primitive("lat")?.toDoubleOrNull() ?: return@mapNotNull null
        val lng = obj.primitive("lon")?.toDoubleOrNull() ?: return@mapNotNull null
        PlaceHit(obj.primitive("display_name") ?: "Lugar", lat, lng)
    }
}

suspend fun reversePlace(lat: Double, lng: Double): String {
    val url = "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=$lat&lon=$lng"
    val response = try {
        client.get(url) {
            header(HttpHeaders.UserAgent, "LATGPS-KMP/1.0")
            accept(ContentType.Application.Json)
        }
    } catch (_: Exception) {
        return ""
    }
    val name = runCatching { json.parseToJsonElement(response.bodyAsText()).jsonObject.primitive("display_name") }.getOrNull()
        ?: return ""
    return name.split(",").map { it.trim() }.filter { it.isNotBlank() }.take(2).joinToString(", ")
}

suspend fun driveRoute(fromLat: Double, fromLng: Double, toLat: Double, toLng: Double): DriveRoute? {
    val url = "https://router.project-osrm.org/route/v1/driving/$fromLng,$fromLat;$toLng,$toLat?overview=simplified&geometries=geojson"
    val response = try {
        client.get(url) { accept(ContentType.Application.Json) }
    } catch (_: Exception) {
        return null
    }
    val root = runCatching { json.parseToJsonElement(response.bodyAsText()).jsonObject }.getOrNull() ?: return null
    val route = (root["routes"] as? JsonArray)?.firstOrNull() as? JsonObject ?: return null
    val km = (route.primitive("distance")?.toDoubleOrNull() ?: return null) / 1000.0
    val minutes = ((route.primitive("duration")?.toDoubleOrNull() ?: 0.0) / 60.0).toInt()
    val coords = ((route["geometry"] as? JsonObject)?.get("coordinates") as? JsonArray).orEmpty()
    val line = coords.mapNotNull { pair ->
        val values = pair as? JsonArray ?: return@mapNotNull null
        val lng = (values.getOrNull(0) as? JsonPrimitive)?.contentOrNull?.toDoubleOrNull() ?: return@mapNotNull null
        val lat = (values.getOrNull(1) as? JsonPrimitive)?.contentOrNull?.toDoubleOrNull() ?: return@mapNotNull null
        lat to lng
    }
    return DriveRoute(km, minutes, line)
}

private fun JsonObject.obj(key: String) = this[key] as? JsonObject

fun portalToday(): String = isoDaysFromNow(0)

fun portalRecentDays(count: Int): List<String> = (count - 1 downTo 0).map { isoDaysFromNow(-it) }

private fun todayIso(): String = isoDaysFromNow(0)

private fun daysAgoIso(days: Int) = isoDaysFromNow(-days)

private fun isoDaysFromNow(delta: Int): String {
    val calendar = java.util.Calendar.getInstance()
    calendar.add(java.util.Calendar.DAY_OF_YEAR, delta)
    val year = calendar.get(java.util.Calendar.YEAR)
    val month = calendar.get(java.util.Calendar.MONTH) + 1
    val day = calendar.get(java.util.Calendar.DAY_OF_MONTH)
    return "%04d-%02d-%02d".format(year, month, day)
}

@Serializable
private data class ForgotRequest(val login: String)

private fun JsonObject.messageText(): String? {
    val element = this["message"] ?: return null
    return when (element) {
        is JsonArray -> element.mapNotNull { (it as? JsonPrimitive)?.contentOrNull }.joinToString(" ")
        is JsonPrimitive -> element.contentOrNull
        else -> null
    }
}

private fun JsonObject.primitive(key: String): String? =
    (this[key] as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() && it != "null" }

private fun JsonObject.bool(key: String): Boolean? =
    (this[key] as? JsonPrimitive)?.booleanOrNull
