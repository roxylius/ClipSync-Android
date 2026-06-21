package com.clipsync;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

import androidx.core.content.ContextCompat;

import com.facebook.react.HeadlessJsTaskService;

public final class ClipsyncClipboardDispatcher {
    public static final String EXTRA_CLIPBOARD_CONTENT = "clipboardContent";
    public static final String EXTRA_SOURCE = "source";
    private static final String TAG = "ClipsyncClipboardDispatcher";

    private ClipsyncClipboardDispatcher() {
    }

    public static void dispatchClipboardIfNeeded(Context context) {
        try {
            dispatchClipboardIfNeededUnsafe(context);
        } catch (RuntimeException error) {
            Log.w(TAG, "Clipboard dispatch failed", error);
        }
    }

    private static void dispatchClipboardIfNeededUnsafe(Context context) {
        Context appContext = context.getApplicationContext();
        if (!ClipsyncSyncState.isSyncEnabled(appContext)) {
            return;
        }

        ClipboardManager clipboard =
                (ClipboardManager) appContext.getSystemService(Context.CLIPBOARD_SERVICE);
        if (clipboard == null || !clipboard.hasPrimaryClip()) {
            return;
        }

        ClipData clipData = clipboard.getPrimaryClip();
        if (clipData == null || clipData.getItemCount() == 0) {
            return;
        }

        CharSequence text = clipData.getItemAt(0).coerceToText(appContext);
        if (text == null) {
            return;
        }

        String content = text.toString();
        if (content.isEmpty() || ClipsyncSyncState.isDuplicateClipboard(appContext, content)) {
            return;
        }

        ClipsyncSyncState.setLastClipboardFingerprint(appContext, content);
        if (!ClipsyncSocketPayloads.isConfigReady(
                ClipsyncSyncState.getServerUrl(appContext),
                ClipsyncSyncState.getDeviceId(appContext),
                ClipsyncSyncState.getSyncToken(appContext))) {
            startHeadlessFallback(appContext, content);
            return;
        }

        Intent intent = new Intent(appContext, ClipsyncService.class);
        intent.setAction(ClipsyncService.ACTION_SEND_CLIPBOARD);
        intent.putExtra(EXTRA_CLIPBOARD_CONTENT, content);
        intent.putExtra(EXTRA_SOURCE, "ime");
        try {
            ContextCompat.startForegroundService(appContext, intent);
        } catch (RuntimeException error) {
            startHeadlessFallback(appContext, content);
        }
    }

    static void startHeadlessFallback(Context context, String content) {
        Context appContext = context.getApplicationContext();
        Intent intent = new Intent(appContext, ClipsyncEventService.class);
        intent.putExtra(EXTRA_CLIPBOARD_CONTENT, content);
        intent.putExtra(EXTRA_SOURCE, "ime");
        try {
            appContext.startService(intent);
            HeadlessJsTaskService.acquireWakeLockNow(appContext);
        } catch (RuntimeException error) {
            Log.w(TAG, "Unable to start clipboard fallback task", error);
        }
    }
}
