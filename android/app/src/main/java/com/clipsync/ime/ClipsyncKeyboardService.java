package com.clipsync.ime;

import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.view.inputmethod.EditorInfo;

import com.clipsync.ClipsyncClipboardDispatcher;
import com.clipsync.MainActivity;

import rkr.simplekeyboard.inputmethod.latin.LatinIME;

public class ClipsyncKeyboardService extends LatinIME {
    private ClipboardManager clipboardManager;
    private final ClipboardManager.OnPrimaryClipChangedListener clipboardListener =
            () -> ClipsyncClipboardDispatcher.dispatchClipboardIfNeeded(this);

    @Override
    public void onCreate() {
        super.onCreate();
        clipboardManager = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        if (clipboardManager != null) {
            clipboardManager.addPrimaryClipChangedListener(clipboardListener);
        }
    }

    @Override
    public void onDestroy() {
        if (clipboardManager != null) {
            clipboardManager.removePrimaryClipChangedListener(clipboardListener);
        }
        super.onDestroy();
    }

    @Override
    public void onStartInputView(EditorInfo editorInfo, boolean restarting) {
        super.onStartInputView(editorInfo, restarting);
        ClipsyncClipboardDispatcher.dispatchClipboardIfNeeded(this);
    }

    @Override
    public void onWindowShown() {
        super.onWindowShown();
        ClipsyncClipboardDispatcher.dispatchClipboardIfNeeded(this);
    }

    @Override
    public void launchSettings() {
        requestHideSelf(0);
        Intent intent = new Intent(this, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED
                | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        startActivity(intent);
    }
}
