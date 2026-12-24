package com.familycircle.app.data.util

import android.content.Context
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import java.io.File

class AudioRecorderHelper(private val context: Context) {
    private var recorder: MediaRecorder? = null
    private var outputFile: File? = null
    private var startTimeMs: Long = 0L

    fun startRecording(): File {
        val dir = File(context.cacheDir, "audio").apply { mkdirs() }
        val file = File(dir, "voice_${System.currentTimeMillis()}.m4a")
        outputFile = file

        recorder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            MediaRecorder(context)
        } else {
            @Suppress("DEPRECATION")
            MediaRecorder()
        }.apply {
            setAudioSource(MediaRecorder.AudioSource.MIC)
            setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            setAudioEncodingBitRate(64000)
            setAudioSamplingRate(44100)
            setOutputFile(file.absolutePath)
            prepare()
            start()
        }
        startTimeMs = System.currentTimeMillis()
        return file
    }

    fun stopRecording(): Pair<File, Long>? {
        val file = outputFile ?: return null
        val duration = (System.currentTimeMillis() - startTimeMs).coerceAtLeast(0L)
        return try {
            recorder?.stop()
            recorder?.release()
            recorder = null
            outputFile = null
            file to duration
        } catch (_: Exception) {
            recorder?.release()
            recorder = null
            outputFile = null
            null
        }
    }

    fun cancel() {
        try {
            recorder?.stop()
        } catch (_: Exception) {}
        recorder?.release()
        recorder = null
        outputFile?.delete()
        outputFile = null
    }
}

class AudioPlayerHelper {
    private var player: MediaPlayer? = null
    var currentlyPlayingUrl: String? = null
        private set

    fun toggle(url: String, onFinished: () -> Unit) {
        if (currentlyPlayingUrl == url && player?.isPlaying == true) {
            stop()
            onFinished()
            return
        }
        stop()
        currentlyPlayingUrl = url
        player = MediaPlayer().apply {
            setDataSource(url)
            setOnPreparedListener { it.start() }
            setOnCompletionListener {
                stop()
                onFinished()
            }
            prepareAsync()
        }
    }

    fun stop() {
        player?.release()
        player = null
        currentlyPlayingUrl = null
    }
}
