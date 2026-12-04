package cl.latgps.kmp

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.unit.Dp

private const val LOGO_W = 723.78f
private const val LOGO_H = 102.52f
private val Red = Color(0xFFCA181A)
private val Ink = Color(0xFF1D1D1B)

private val LAT = listOf(
    "0 0 34.86 0 34.86 71.76 96.37 71.76 148.65 0 170.18 0 235.79 102.52 194.78 102.52 158.9 43.06 122 102.52 0 102.52 0 0",
    "210.16 0 332.16 0 332.16 28.71 289.1 28.71 289.1 102.52 254.25 102.52 254.25 28.71 210.16 28.71 210.16 0",
    "417.61 39.27 417.39 39.59 412.2 46.92 401.3 62.29 442.86 62.29 445.2 62.29 445.2 75.77 421.02 75.77 421.02 102.52 464.26 102.52 464.26 102.42 465.45 102.42 465.45 85.71 465.45 39.59 465.45 39.27 417.61 39.27",
)

private const val ARROW = "158.96 58.46 180.31 95.82 158.96 86.03 137.61 95.82 158.96 58.46"

private val GPS = listOf(
    "M465.43,0h-76.89c-30.76,0-48.18,20.5-48.18,51.26s17.43,51.26,48.18,51.26h24.6v-26.65h-23.58c-14.35,0-21.53-8.2-21.53-24.6s7.18-24.6,21.53-24.6h75.86V0Z",
    "M503.37,26.65v22.55h45.11c8.2,0,13.33-4.1,13.33-11.28s-5.13-11.28-13.33-11.28h-45.11ZM475.69,0h75.86c24.6,0,39.98,14.35,39.98,37.93s-15.38,36.91-39.98,36.91h-48.18v27.68h-27.68V0Z",
    "M717.63,0h-79.96c-25.63,0-37.93,13.33-37.93,34.86,0,19.48,12.3,27.68,32.81,27.68h50.23c7.18,0,10.25,3.08,10.25,9.23,0,5.13-3.08,7.18-10.25,7.18h-79.96v23.58h83.04c24.6,0,37.93-12.3,37.93-33.83,0-19.48-12.3-29.73-32.81-29.73h-50.23c-7.18,0-11.28-2.05-11.28-7.18,0-4.1,4.1-6.15,11.28-6.15h76.89V0Z",
)

@Composable
fun BrandLogo(width: Dp, modifier: Modifier = Modifier) {
    val height = width * (LOGO_H / LOGO_W)
    Canvas(modifier.width(width).height(height)) {
        val sx = size.width / LOGO_W
        val sy = size.height / LOGO_H
        LAT.forEach { drawPolygon(it, Red, sx, sy) }
        drawPolygon(ARROW, Ink, sx, sy)
        GPS.forEach { drawSvg(it, Ink, sx, sy) }
    }
}

private fun androidx.compose.ui.graphics.drawscope.DrawScope.drawPolygon(
    data: String,
    color: Color,
    sx: Float,
    sy: Float,
) {
    val nums = data.split(" ").map { it.toFloat() }
    val path = Path()
    for (index in nums.indices step 2) {
        val x = nums[index] * sx
        val y = nums[index + 1] * sy
        if (index == 0) path.moveTo(x, y) else path.lineTo(x, y)
    }
    path.close()
    drawPath(path, color)
}

private fun androidx.compose.ui.graphics.drawscope.DrawScope.drawSvg(
    data: String,
    color: Color,
    sx: Float,
    sy: Float,
) {
    val path = Path()
    var index = 0
    var x = 0f
    var y = 0f
    var prevX = 0f
    var prevY = 0f
    fun skip() {
        while (index < data.length && (data[index] == ' ' || data[index] == ',')) index++
    }
    fun number(): Float {
        skip()
        val start = index
        if (index < data.length && (data[index] == '-' || data[index] == '+')) index++
        while (index < data.length && (data[index].isDigit() || data[index] == '.')) index++
        return data.substring(start, index).toFloat()
    }
    while (index < data.length) {
        skip()
        if (index >= data.length) break
        val command = data[index]
        if (!command.isLetter()) break
        index++
        when (command) {
            'M' -> {
                x = number() * sx
                y = number() * sy
                path.moveTo(x, y)
            }
            'h' -> {
                x += number() * sx
                path.lineTo(x, y)
            }
            'v' -> {
                y += number() * sy
                path.lineTo(x, y)
            }
            'V' -> {
                y = number() * sy
                path.lineTo(x, y)
            }
            'c' -> {
                val x1 = x + number() * sx
                val y1 = y + number() * sy
                val x2 = x + number() * sx
                val y2 = y + number() * sy
                val nx = x + number() * sx
                val ny = y + number() * sy
                path.cubicTo(x1, y1, x2, y2, nx, ny)
                prevX = x2
                prevY = y2
                x = nx
                y = ny
            }
            's' -> {
                val x1 = x * 2 - prevX
                val y1 = y * 2 - prevY
                val x2 = x + number() * sx
                val y2 = y + number() * sy
                val nx = x + number() * sx
                val ny = y + number() * sy
                path.cubicTo(x1, y1, x2, y2, nx, ny)
                prevX = x2
                prevY = y2
                x = nx
                y = ny
            }
            'Z', 'z' -> path.close()
        }
    }
    drawPath(path, color)
}
