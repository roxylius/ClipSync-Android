package com.clipsync;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

public class ClipsyncService extends Service {

    public static final String ACTION_STOP = "com.clipsync.action.STOP";
    public static final String ACTION_SEND_CLIPBOARD = "com.clipsync.action.SEND_CLIPBOARD";

    private static final int SERVICE_NOTIFICATION_ID = 12345;
    private static final String CHANNEL_ID = "CLIP_SYNC";
    private static final String TAG = "ClipsyncService";
    private ClipsyncNativeSocketManager socketManager;
    private boolean stopRequested;

    private void createNotificationChannel() {
        // Create the NotificationChannel, but only on API 26+ because
        // the NotificationChannel class is new and not in the support library
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            int importance = NotificationManager.IMPORTANCE_LOW;
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "ClipSync sync", importance);
            channel.setDescription("Keeps clipboard sync running");
            NotificationManager notificationManager = getSystemService(NotificationManager.class);
            notificationManager.createNotificationChannel(channel);
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        socketManager = new ClipsyncNativeSocketManager(this);
    }

    @Override
    public void onDestroy() {
        if (socketManager != null) {
            socketManager.stop(true);
            socketManager = null;
        }
        if (stopRequested) {
            ClipsyncSyncState.setSyncEnabled(this, false);
        }
        super.onDestroy();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopRequested = true;
            ClipsyncSyncState.setSyncEnabled(this, false);
            if (socketManager != null) {
                socketManager.stop(true);
                socketManager = null;
            }
            stopForegroundGracefully();
            stopSelf(startId);
            return START_NOT_STICKY;
        }

        stopRequested = false;
        ClipsyncSyncState.setSyncEnabled(this, true);
        createNotificationChannel();
        Intent notificationIntent = new Intent(this, MainActivity.class);
        PendingIntent contentIntent = PendingIntent.getActivity(this, 0, notificationIntent,
                PendingIntent.FLAG_CANCEL_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("ClipSync is syncing clipboard")
                .setContentText("Continuous clipboard sync is running")
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentIntent(contentIntent)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build();
        try {
            startForeground(SERVICE_NOTIFICATION_ID, notification);
        } catch (RuntimeException error) {
            Log.w(TAG, "Unable to start foreground sync service", error);
            stopSyncAfterFailedStart(startId);
            return START_NOT_STICKY;
        }

        if (socketManager == null) {
            socketManager = new ClipsyncNativeSocketManager(this);
        }

        boolean started = socketManager.start();
        handleClipboardIntent(intent);
        if (!started) {
            stopSyncAfterFailedStart(startId);
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    private void stopSyncAfterFailedStart(int startId) {
        ClipsyncSyncState.setSyncEnabled(this, false);
        if (socketManager != null) {
            socketManager.stop(false);
            socketManager = null;
        }
        stopForegroundGracefully();
        stopSelf(startId);
    }

    private void stopForegroundGracefully() {
        try {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        } catch (RuntimeException error) {
            Log.w(TAG, "Unable to stop foreground sync service", error);
        }
    }

    private void handleClipboardIntent(Intent intent) {
        if (intent == null || !intent.hasExtra(ClipsyncClipboardDispatcher.EXTRA_CLIPBOARD_CONTENT)) {
            return;
        }

        String content = intent.getStringExtra(ClipsyncClipboardDispatcher.EXTRA_CLIPBOARD_CONTENT);
        if (content == null || content.isEmpty()) {
            return;
        }

        if (!socketManager.isConfigured()) {
            ClipsyncClipboardDispatcher.startHeadlessFallback(this, content);
            return;
        }

        socketManager.sendClipboard(content);
    }
}
