package cl.latgps.kmp

import androidx.compose.ui.graphics.ImageBitmap

expect fun decodeTile(bytes: ByteArray): ImageBitmap
