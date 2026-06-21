package com.clipsync;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.Log;
import android.view.inputmethod.InputMethodManager;

import com.clipsync.ime.ClipsyncKeyboardService;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Callback;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;

import java.util.Objects;

import javax.annotation.Nonnull;

public class ClipsyncModule extends ReactContextBaseJavaModule {

    public static final String REACT_CLASS = "Clipsync";
    private static final String TAG = "ClipsyncModule";
    private static ReactApplicationContext reactContext;

    public ClipsyncModule(@Nonnull ReactApplicationContext reactContext) {
        super(reactContext);
        ClipsyncModule.reactContext = reactContext;
    }

    @Nonnull
    @Override
    public String getName() {
        return REACT_CLASS;
    }

    @ReactMethod
    public void startService() {
        ClipsyncSyncState.setSyncEnabled(reactContext, true);
        if (!startClipsyncService()) {
            ClipsyncSyncState.setSyncEnabled(reactContext, false);
        }
    }

    private boolean startClipsyncService() {
        Intent intent = new Intent(reactContext, ClipsyncService.class);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                reactContext.startForegroundService(intent);
            } else {
                reactContext.startService(intent);
            }
            return true;
        } catch (RuntimeException error) {
            Log.w(TAG, "Unable to start ClipSync service", error);
            return false;
        }
    }

    @ReactMethod
    public void stopService() {
        Intent intent = new Intent(reactContext, ClipsyncService.class);
        intent.setAction(ClipsyncService.ACTION_STOP);
        try {
            reactContext.startService(intent);
        } catch (RuntimeException error) {
            Log.w(TAG, "Unable to stop ClipSync service", error);
            ClipsyncSyncState.setSyncEnabled(reactContext, false);
        }
    }

    @ReactMethod
    public void configureSync(String serverUrl, String deviceId, String syncToken) {
        ClipsyncSyncState.setSyncConfig(reactContext, serverUrl, deviceId, syncToken);
        if (ClipsyncSyncState.isSyncEnabled(reactContext)) {
            boolean started = startClipsyncService();
            if (!started) {
                ClipsyncSyncState.setSyncEnabled(reactContext, false);
            }
        }
    }

    @ReactMethod
    public void openKeyboardSettings() {
        Intent intent = new Intent(Settings.ACTION_INPUT_METHOD_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            reactContext.startActivity(intent);
        } catch (RuntimeException error) {
            Log.w(TAG, "Unable to open keyboard settings", error);
        }
    }

    @ReactMethod
    public void showKeyboardPicker() {
        try {
            InputMethodManager inputMethodManager =
                    (InputMethodManager) reactContext.getSystemService(Context.INPUT_METHOD_SERVICE);
            if (inputMethodManager != null) {
                inputMethodManager.showInputMethodPicker();
            }
        } catch (RuntimeException error) {
            Log.w(TAG, "Unable to show keyboard picker", error);
        }
    }

    @ReactMethod
    public void getKeyboardStatus(Callback successCallback, Callback errorCallback) {
        try {
            String imeId = new ComponentName(reactContext, ClipsyncKeyboardService.class)
                    .flattenToString();
            String enabledInputMethods = Settings.Secure.getString(
                    reactContext.getContentResolver(),
                    Settings.Secure.ENABLED_INPUT_METHODS);
            String selectedInputMethod = Settings.Secure.getString(
                    reactContext.getContentResolver(),
                    Settings.Secure.DEFAULT_INPUT_METHOD);

            boolean enabled = false;
            if (enabledInputMethods != null) {
                for (String inputMethod : TextUtils.split(enabledInputMethods, ":")) {
                    String inputMethodId = inputMethod.split(";")[0];
                    if (imeId.equals(inputMethodId)) {
                        enabled = true;
                        break;
                    }
                }
            }

            WritableMap status = Arguments.createMap();
            status.putBoolean("enabled", enabled);
            status.putBoolean("selected", imeId.equals(selectedInputMethod));
            status.putBoolean("syncEnabled", ClipsyncSyncState.isSyncEnabled(reactContext));
            status.putBoolean("configured", ClipsyncSocketPayloads.isConfigReady(
                    ClipsyncSyncState.getServerUrl(reactContext),
                    ClipsyncSyncState.getDeviceId(reactContext),
                    ClipsyncSyncState.getSyncToken(reactContext)));
            status.putString("imeId", imeId);
            successCallback.invoke(status);
        } catch (Exception e) {
            errorCallback.invoke("GET_KEYBOARD_STATUS_ERROR", e.getMessage());
        }
    }

    @ReactMethod
    public void getClipboardContent(Callback successCallback, Callback errorCallback) {
        try {
            ClipboardManager clipboard = null;
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {
                clipboard = (ClipboardManager) reactContext.getSystemService(Context.CLIPBOARD_SERVICE);
            }

            if (clipboard != null && clipboard.hasPrimaryClip()) {
                ClipData.Item item = Objects.requireNonNull(clipboard.getPrimaryClip()).getItemAt(0);
                String content = item.getText().toString();
                successCallback.invoke(content);
            } else {
                successCallback.invoke(""); // Clipboard is empty
            }
        } catch (Exception e) {
            errorCallback.invoke("GET_CLIPBOARD_ERROR", e.getMessage());
        }
    }
}
