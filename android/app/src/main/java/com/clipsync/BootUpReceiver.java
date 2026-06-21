package com.clipsync;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

import java.util.Objects;

public class BootUpReceiver extends BroadcastReceiver {
    private static final String TAG = "BootUpReceiver";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (Objects.equals(intent.getAction(), Intent.ACTION_BOOT_COMPLETED)) {
            if (!ClipsyncSyncState.isSyncEnabled(context)) {
                return;
            }
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    // log("Starting the service in >=26 Mode from a BroadcastReceiver")
                    context.startForegroundService(new Intent(context, ClipsyncService.class));
                    return;
                }
                // log("Starting the service in < 26 Mode from a BroadcastReceiver")
                context.startService(new Intent(context, ClipsyncService.class));
            } catch (RuntimeException error) {
                Log.w(TAG, "Unable to restart ClipSync service after boot", error);
                ClipsyncSyncState.setSyncEnabled(context, false);
            }
        }

    }
}
