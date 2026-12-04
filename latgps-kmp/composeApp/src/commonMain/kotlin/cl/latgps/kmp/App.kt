package cl.latgps.kmp

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

private val LatRed = Color(0xFFCA181A)
private val Ink = Color(0xFF1D1D1B)
private val Muted = Color(0xFF5A5A56)
private val Paper = Color(0xFFF4F3F0)
private val Field = Color(0xFFE6E5E1)
private val OkGreen = Color(0xFF0E7A3D)
private val OkWash = Color(0xFFE7F6EE)
private val ErrWash = Color(0xFFFDECEC)

@Composable
fun App() {
    MaterialTheme(colorScheme = lightColorScheme(primary = LatRed, onPrimary = Color.White, background = Paper)) {
        var username by remember { mutableStateOf("") }
        var password by remember { mutableStateOf("") }
        var loading by remember { mutableStateOf(false) }
        var outcome by remember { mutableStateOf<LoginOutcome?>(null) }
        var resetNote by remember { mutableStateOf<String?>(null) }
        var resetting by remember { mutableStateOf(false) }
        val scope = rememberCoroutineScope()

        val session = outcome?.session
        if (outcome?.ok == true && session != null) {
            FleetScreen(
                session = session,
                onLogout = { outcome = null },
            )
            return@MaterialTheme
        }

        Column(
            Modifier
                .fillMaxSize()
                .background(Paper)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 28.dp),
        ) {
            BrandLogo(width = 168.dp)
            Spacer(Modifier.height(22.dp))
            Text("Te damos la bienvenida", color = Ink, fontWeight = FontWeight.Black, fontSize = 32.sp)
            Spacer(Modifier.height(6.dp))
            Text("Protegemos lo que más valoras.", color = Muted, fontSize = 16.sp)
            Spacer(Modifier.height(28.dp))
            WelcomeField("Usuario o correo de GPSCONTROL", username, { username = it })
            Spacer(Modifier.height(12.dp))
            WelcomeField("Contraseña", password, { password = it }, password = true)
            Text(
                "¿Olvidaste tu contraseña?",
                color = LatRed,
                fontWeight = FontWeight.SemiBold,
                fontSize = 15.sp,
                modifier = Modifier.padding(top = 14.dp).clickable {
                    if (username.isBlank() || resetting) return@clickable
                    resetting = true
                    resetNote = null
                    scope.launch {
                        resetNote = requestPasswordReset(username.trim())
                        resetting = false
                    }
                },
            )
            resetNote?.let { note ->
                Spacer(Modifier.height(8.dp))
                Text(note, color = Ink, fontSize = 13.sp)
            }
            outcome?.let { result ->
                Spacer(Modifier.height(16.dp))
                MessageCard(result)
            }
            Spacer(Modifier.height(18.dp))
            TrapezoidButton(if (loading) "" else "Iniciar sesión", loading) {
                if (username.isBlank() || password.isBlank() || loading) return@TrapezoidButton
                loading = true
                outcome = null
                scope.launch {
                    outcome = login(username, password)
                    loading = false
                }
            }
            Spacer(Modifier.height(12.dp))
            Text(
                "Tengo una invitación familiar",
                color = Ink,
                fontWeight = FontWeight.Bold,
                fontSize = 16.sp,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(Field)
                    .padding(vertical = 16.dp),
                textAlign = androidx.compose.ui.text.style.TextAlign.Center,
            )
            Spacer(Modifier.height(36.dp))
            Text("¿Necesitas ayuda? Escríbenos por WhatsApp", color = Ink, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
            Spacer(Modifier.height(8.dp))
            Text(
                "Al ingresar aceptas los Términos de uso y la Política de privacidad de LATGPS.",
                color = Muted,
                fontSize = 13.sp,
            )
        }
    }
}

@Composable
private fun WelcomeField(label: String, value: String, onChange: (String) -> Unit, password: Boolean = false) {
    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(22.dp))
            .background(Color.White)
            .padding(horizontal = 16.dp, vertical = 12.dp),
    ) {
        Text(label, color = Muted, fontSize = 13.sp)
        BasicTextField(
            value = value,
            onValueChange = onChange,
            singleLine = true,
            visualTransformation = if (password) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
            textStyle = TextStyle(color = Ink, fontSize = 16.sp),
            cursorBrush = SolidColor(LatRed),
            modifier = Modifier.fillMaxWidth().padding(top = 2.dp),
        )
    }
}

@Composable
private fun TrapezoidButton(label: String, loading: Boolean, onClick: () -> Unit) {
    Box(Modifier.fillMaxWidth().height(56.dp).clickable(onClick = onClick), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val inset = size.height * 0.64f
            drawPath(
                Path().apply {
                    moveTo(0f, size.height)
                    lineTo(inset, 0f)
                    lineTo(size.width - inset, 0f)
                    lineTo(size.width, size.height)
                    close()
                },
                LatRed,
            )
        }
        if (loading) {
            CircularProgressIndicator(modifier = Modifier.height(22.dp).padding(0.dp), color = Color.White, strokeWidth = 2.dp)
        } else {
            Text(label, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
        }
    }
}

@Composable
private fun MessageCard(outcome: LoginOutcome) {
    val color = if (outcome.ok) OkGreen else LatRed
    val wash = if (outcome.ok) OkWash else ErrWash
    Column(
        Modifier.fillMaxWidth().background(wash, RoundedCornerShape(12.dp)).padding(14.dp),
    ) {
        Text("Validación de inicio de sesión", color = Muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
        Spacer(Modifier.height(4.dp))
        Text(outcome.headline, color = color, fontWeight = FontWeight.Bold, fontSize = 16.sp)
        outcome.details.forEach { line ->
            Text(line, color = Ink, fontSize = 13.sp)
        }
    }
}
