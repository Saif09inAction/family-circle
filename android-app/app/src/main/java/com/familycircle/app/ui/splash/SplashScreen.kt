package com.familycircle.app.ui.splash

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun SplashScreen(onFinished: () -> Unit) {
    val logoScale = remember { Animatable(0.35f) }
    val logoAlpha = remember { Animatable(0f) }
    val ringScale = remember { Animatable(0.6f) }
    val ringAlpha = remember { Animatable(0.75f) }
    val titleScale = remember { Animatable(0.72f) }
    val titleAlpha = remember { Animatable(0f) }
    val titleOffsetY = remember { Animatable(18f) }
    val taglineAlpha = remember { Animatable(0f) }
    val exitAlpha = remember { Animatable(1f) }

    LaunchedEffect(Unit) {
        // 1. Pop the "S" emblem in with spring bounce
        launch {
            logoAlpha.animateTo(1f, tween(320))
        }
        launch {
            logoScale.animateTo(
                targetValue = 1f,
                animationSpec = spring(
                    dampingRatio = Spring.DampingRatioMediumBouncy,
                    stiffness = Spring.StiffnessLow
                )
            )
        }
        // Expanding halo pulse behind the emblem
        launch {
            delay(140)
            launch { ringScale.animateTo(1.75f, tween(900, easing = FastOutSlowInEasing)) }
            launch { ringAlpha.animateTo(0f, tween(900, easing = FastOutSlowInEasing)) }
        }

        // 2. Pop "SALMANI" wordmark
        delay(320)
        launch { titleAlpha.animateTo(1f, tween(380)) }
        launch {
            titleScale.animateTo(
                1f,
                spring(dampingRatio = 0.55f, stiffness = Spring.StiffnessMediumLow)
            )
        }
        launch { titleOffsetY.animateTo(0f, tween(420, easing = FastOutSlowInEasing)) }

        // 3. Fade in subtitle
        delay(300)
        taglineAlpha.animateTo(1f, tween(420))

        // Hold briefly so user sees the brand cleanly, then smooth fade out
        delay(750)
        exitAlpha.animateTo(0f, tween(280))
        onFinished()
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .alpha(exitAlpha.value)
            .background(
                Brush.verticalGradient(
                    listOf(Color(0xFF042F2E), Color(0xFF0F766E), Color(0xFF020617))
                )
            ),
        contentAlignment = Alignment.Center
    ) {
        // Subtle ambient glow
        Canvas(modifier = Modifier.fillMaxSize()) {
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(Color(0x385EEAD4), Color.Transparent),
                    center = Offset(size.width / 2f, size.height * 0.45f),
                    radius = size.minDimension * 0.65f
                ),
                center = Offset(size.width / 2f, size.height * 0.45f),
                radius = size.minDimension * 0.65f
            )
        }

        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Box(contentAlignment = Alignment.Center) {
                // Expanding ring wave
                Box(
                    modifier = Modifier
                        .size(112.dp)
                        .scale(ringScale.value)
                        .alpha(ringAlpha.value)
                        .border(2.5.dp, Color(0xFF5EEAD4), CircleShape)
                )

                // Stylized "S" Brand Monogram Badge
                Box(
                    modifier = Modifier
                        .size(104.dp)
                        .scale(logoScale.value)
                        .alpha(logoAlpha.value)
                        .clip(RoundedCornerShape(30.dp))
                        .background(
                            Brush.linearGradient(
                                listOf(Color(0xFF14B8A6), Color(0xFF0F766E), Color(0xFF115E59))
                            )
                        )
                        .border(1.5.dp, Color.White.copy(alpha = 0.35f), RoundedCornerShape(30.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    Canvas(modifier = Modifier.size(104.dp)) {
                        drawCircle(
                            color = Color.White.copy(alpha = 0.14f),
                            radius = size.minDimension * 0.38f,
                            style = Stroke(width = 2.dp.toPx())
                        )
                        drawCircle(
                            color = Color(0xFF5EEAD4),
                            radius = 5.dp.toPx(),
                            center = Offset(size.width * 0.72f, size.height * 0.25f)
                        )
                    }
                    Text(
                        text = "S",
                        fontSize = 54.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color.White
                    )
                }
            }

            Spacer(Modifier.height(26.dp))

            Text(
                text = "SALMANI",
                fontSize = 36.sp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = 6.sp,
                color = Color.White,
                modifier = Modifier
                    .offset(y = titleOffsetY.value.dp)
                    .scale(titleScale.value)
                    .alpha(titleAlpha.value)
            )

            Spacer(Modifier.height(8.dp))

            Text(
                text = "FAMILY SAFETY CIRCLE",
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                letterSpacing = 3.sp,
                color = Color(0xFF99F6E4),
                modifier = Modifier.alpha(taglineAlpha.value)
            )
        }
    }
}
