package com.clipsync;

import android.content.Context;
import android.content.SharedPreferences;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

public final class ClipsyncSyncState {
    private static final String PREFS_NAME = "clipsync_sync";
    private static final String KEY_SYNC_ENABLED = "sync_enabled";
    private static final String KEY_LEGACY_LAST_CLIPBOARD = "last_clipboard";
    private static final String KEY_LAST_CLIPBOARD_FINGERPRINT = "last_clipboard_fingerprint";
    private static final String KEY_SERVER_URL = "server_url";
    private static final String KEY_DEVICE_ID = "device_id";
    private static final String KEY_SYNC_TOKEN = "sync_token";

    private ClipsyncSyncState() {
    }

    private static SharedPreferences getPrefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static boolean isSyncEnabled(Context context) {
        return getPrefs(context).getBoolean(KEY_SYNC_ENABLED, false);
    }

    public static void setSyncEnabled(Context context, boolean enabled) {
        getPrefs(context).edit().putBoolean(KEY_SYNC_ENABLED, enabled).apply();
    }

    private static void requireNonEmpty(String name, String value) {
        if (value == null || value.trim().isEmpty()) {
            throw new IllegalArgumentException(name + " is required");
        }
    }

    public static void setSyncConfig(
            Context context,
            String serverUrl,
            String deviceId,
            String syncToken) {
        setSyncConfig(getPrefs(context), serverUrl, deviceId, syncToken);
    }

    static void setSyncConfig(
            SharedPreferences prefs,
            String serverUrl,
            String deviceId,
            String syncToken) {
        requireNonEmpty("serverUrl", serverUrl);
        requireNonEmpty("deviceId", deviceId);
        requireNonEmpty("syncToken", syncToken);

        prefs.edit()
                .putString(KEY_SERVER_URL, serverUrl)
                .putString(KEY_DEVICE_ID, deviceId)
                .putString(KEY_SYNC_TOKEN, syncToken)
                .apply();
    }

    public static String getServerUrl(Context context) {
        return getServerUrl(getPrefs(context));
    }

    static String getServerUrl(SharedPreferences prefs) {
        return prefs.getString(KEY_SERVER_URL, "");
    }

    public static String getDeviceId(Context context) {
        return getDeviceId(getPrefs(context));
    }

    static String getDeviceId(SharedPreferences prefs) {
        return prefs.getString(KEY_DEVICE_ID, "");
    }

    public static String getSyncToken(Context context) {
        return getSyncToken(getPrefs(context));
    }

    static String getSyncToken(SharedPreferences prefs) {
        return prefs.getString(KEY_SYNC_TOKEN, "");
    }

    static String fingerprintClipboardContent(String content) {
        if (content == null || content.isEmpty()) {
            return "";
        }

        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(content.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(hash.length * 2);
            for (byte value : hash) {
                hex.append(String.format("%02x", value & 0xff));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException("SHA-256 is unavailable", error);
        }
    }

    public static boolean isDuplicateClipboard(Context context, String content) {
        return isDuplicateClipboard(getPrefs(context), content);
    }

    static boolean isDuplicateClipboard(SharedPreferences prefs, String content) {
        String fingerprint = fingerprintClipboardContent(content);
        if (fingerprint.isEmpty()) {
            return false;
        }

        if (fingerprint.equals(prefs.getString(KEY_LAST_CLIPBOARD_FINGERPRINT, ""))) {
            return true;
        }

        String legacyLastClipboard = prefs.getString(KEY_LEGACY_LAST_CLIPBOARD, "");
        if (content.equals(legacyLastClipboard)) {
            setLastClipboardFingerprint(prefs, content);
            return true;
        }

        return false;
    }

    public static void setLastClipboardFingerprint(Context context, String content) {
        setLastClipboardFingerprint(getPrefs(context), content);
    }

    static void setLastClipboardFingerprint(SharedPreferences prefs, String content) {
        prefs
                .edit()
                .putString(KEY_LAST_CLIPBOARD_FINGERPRINT, fingerprintClipboardContent(content))
                .remove(KEY_LEGACY_LAST_CLIPBOARD)
                .apply();
    }
}
