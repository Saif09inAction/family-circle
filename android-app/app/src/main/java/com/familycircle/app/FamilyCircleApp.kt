package com.familycircle.app

import android.app.Application
import com.familycircle.app.data.util.NotificationHelper

class FamilyCircleApp : Application() {
    override fun onCreate() {
        super.onCreate()
        NotificationHelper.createChannels(this)
    }
}
