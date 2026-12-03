package com.autocut

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import androidx.media3.common.Effect
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.OverlayEffect
import com.google.common.collect.ImmutableList

/** Optional cinematic camera HUD overlay. Rendered only when enabled. */
@OptIn(UnstableApi::class)
object CamHudEffect {
    fun create(width: Int, height: Int): Effect {
        val bitmap = Bitmap.createBitmap(width.coerceAtLeast(2), height.coerceAtLeast(2), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val scale = width / 720f
        val cyan = Color.rgb(75, 225, 238)
        val white = Color.argb(220, 238, 248, 250)
        val muted = Color.argb(175, 130, 205, 215)
        val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = cyan; style = Paint.Style.STROKE; strokeWidth = 2.2f * scale }
        val soft = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = muted; style = Paint.Style.STROKE; strokeWidth = 1.1f * scale }
        val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = white; textSize = 17f * scale
            typeface = android.graphics.Typeface.create("sans-serif-medium", android.graphics.Typeface.NORMAL)
        }
        val small = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = muted; textSize = 11f * scale
            typeface = android.graphics.Typeface.create("sans-serif", android.graphics.Typeface.NORMAL)
        }
        val pad = 30f * scale
        val corner = 42f * scale
        val right = width - pad
        val bottom = height - pad
        canvas.drawLine(pad, pad + corner, pad, pad, line)
        canvas.drawLine(pad, pad, pad + corner, pad, line)
        canvas.drawLine(right - corner, pad, right, pad, line)
        canvas.drawLine(right, pad, right, pad + corner, line)
        canvas.drawLine(pad, bottom - corner, pad, bottom, line)
        canvas.drawLine(pad, bottom, pad + corner, bottom, line)
        canvas.drawLine(right - corner, bottom, right, bottom, line)
        canvas.drawLine(right, bottom - corner, right, bottom, line)
        val cx = width / 2f
        val cy = height / 2f
        val r = 18f * scale
        canvas.drawCircle(cx, cy, r, soft)
        canvas.drawLine(cx - 29f * scale, cy, cx - 9f * scale, cy, soft)
        canvas.drawLine(cx + 9f * scale, cy, cx + 29f * scale, cy, soft)
        canvas.drawLine(cx, cy - 29f * scale, cx, cy - 9f * scale, soft)
        canvas.drawLine(cx, cy + 9f * scale, cx, cy + 29f * scale, soft)
        canvas.drawRoundRect(RectF(pad, pad + 15f * scale, pad + 170f * scale, pad + 53f * scale), 7f * scale, 7f * scale, soft)
        canvas.drawCircle(pad + 15f * scale, pad + 34f * scale, 4.5f * scale, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(255, 70, 70) })
        canvas.drawText("REC", pad + 28f * scale, pad + 40f * scale, text)
        canvas.drawText("CAM HUD  /  01", pad + 185f * scale, pad + 40f * scale, small)
        canvas.drawText("4K  ·  30 FPS", right - 120f * scale, pad + 40f * scale, small)
        canvas.drawLine(pad, bottom - 25f * scale, right, bottom - 25f * scale, soft)
        canvas.drawText("AUTO FOCUS  •  STABILIZED", pad, bottom - 39f * scale, small)
        val tc = Paint(text).apply { textAlign = Paint.Align.RIGHT }
        canvas.drawText("00:00:00:00", right, bottom - 39f * scale, tc)
        return OverlayEffect(ImmutableList.of(BitmapOverlay.createStaticBitmapOverlay(bitmap)))
    }
}
