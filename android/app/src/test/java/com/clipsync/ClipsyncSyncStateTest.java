package com.clipsync;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import android.content.SharedPreferences;

import org.junit.Test;

import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;

public class ClipsyncSyncStateTest {
    @Test
    public void fingerprintsClipboardContentWithSha256() {
        assertEquals(
                "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
                ClipsyncSyncState.fingerprintClipboardContent("hello"));
    }

    @Test
    public void duplicateClipboardMigratesLegacyRawValueWithoutResending() {
        FakeSharedPreferences prefs = new FakeSharedPreferences();
        prefs.edit().putString("last_clipboard", "same clipboard").apply();

        assertTrue(ClipsyncSyncState.isDuplicateClipboard(prefs, "same clipboard"));
        assertFalse(prefs.contains("last_clipboard"));
        assertEquals(
                ClipsyncSyncState.fingerprintClipboardContent("same clipboard"),
                prefs.getString("last_clipboard_fingerprint", ""));
    }

    @Test
    public void newClipboardContentIsNotDuplicate() {
        FakeSharedPreferences prefs = new FakeSharedPreferences();

        assertFalse(ClipsyncSyncState.isDuplicateClipboard(prefs, "new clipboard"));
    }

    @Test
    public void syncConfigStoresServerDeviceAndTokenWithoutClipboardContent() {
        FakeSharedPreferences prefs = new FakeSharedPreferences();

        ClipsyncSyncState.setSyncConfig(
                prefs,
                "https://api.clipsync.test",
                "android-device-1",
                "sync-token-1");

        assertEquals("https://api.clipsync.test", ClipsyncSyncState.getServerUrl(prefs));
        assertEquals("android-device-1", ClipsyncSyncState.getDeviceId(prefs));
        assertEquals("sync-token-1", ClipsyncSyncState.getSyncToken(prefs));
        assertFalse(prefs.contains("last_clipboard"));
    }

    @Test
    public void syncConfigRejectsBlankInputsWithoutPartialWrites() {
        assertRejectedSyncConfig("", "android-device-1", "sync-token-1", "serverUrl is required");
        assertRejectedSyncConfig(null, "android-device-1", "sync-token-1", "serverUrl is required");
        assertRejectedSyncConfig("https://api.clipsync.test", " ", "sync-token-1", "deviceId is required");
        assertRejectedSyncConfig("https://api.clipsync.test", null, "sync-token-1", "deviceId is required");
        assertRejectedSyncConfig("https://api.clipsync.test", "android-device-1", "", "syncToken is required");
        assertRejectedSyncConfig("https://api.clipsync.test", "android-device-1", null, "syncToken is required");
    }

    private static void assertRejectedSyncConfig(
            String serverUrl,
            String deviceId,
            String syncToken,
            String expectedMessage) {
        FakeSharedPreferences prefs = new FakeSharedPreferences();
        ClipsyncSyncState.setSyncConfig(
                prefs,
                "https://previous.clipsync.test",
                "previous-device",
                "previous-token");

        try {
            ClipsyncSyncState.setSyncConfig(prefs, serverUrl, deviceId, syncToken);
            fail("Expected IllegalArgumentException");
        } catch (IllegalArgumentException error) {
            assertEquals(expectedMessage, error.getMessage());
        }

        assertEquals("https://previous.clipsync.test", ClipsyncSyncState.getServerUrl(prefs));
        assertEquals("previous-device", ClipsyncSyncState.getDeviceId(prefs));
        assertEquals("previous-token", ClipsyncSyncState.getSyncToken(prefs));
    }

    private static final class FakeSharedPreferences implements SharedPreferences {
        private final Map<String, Object> values = new HashMap<>();

        @Override
        public Map<String, ?> getAll() {
            return Collections.unmodifiableMap(values);
        }

        @Override
        public String getString(String key, String defValue) {
            Object value = values.get(key);
            return value instanceof String ? (String) value : defValue;
        }

        @Override
        @SuppressWarnings("unchecked")
        public Set<String> getStringSet(String key, Set<String> defValues) {
            Object value = values.get(key);
            return value instanceof Set ? (Set<String>) value : defValues;
        }

        @Override
        public int getInt(String key, int defValue) {
            Object value = values.get(key);
            return value instanceof Integer ? (Integer) value : defValue;
        }

        @Override
        public long getLong(String key, long defValue) {
            Object value = values.get(key);
            return value instanceof Long ? (Long) value : defValue;
        }

        @Override
        public float getFloat(String key, float defValue) {
            Object value = values.get(key);
            return value instanceof Float ? (Float) value : defValue;
        }

        @Override
        public boolean getBoolean(String key, boolean defValue) {
            Object value = values.get(key);
            return value instanceof Boolean ? (Boolean) value : defValue;
        }

        @Override
        public boolean contains(String key) {
            return values.containsKey(key);
        }

        @Override
        public Editor edit() {
            return new FakeEditor();
        }

        @Override
        public void registerOnSharedPreferenceChangeListener(OnSharedPreferenceChangeListener listener) {
        }

        @Override
        public void unregisterOnSharedPreferenceChangeListener(OnSharedPreferenceChangeListener listener) {
        }

        private final class FakeEditor implements Editor {
            private final Map<String, Object> pending = new HashMap<>();
            private boolean clear;

            @Override
            public Editor putString(String key, String value) {
                pending.put(key, value);
                return this;
            }

            @Override
            public Editor putStringSet(String key, Set<String> values) {
                pending.put(key, values);
                return this;
            }

            @Override
            public Editor putInt(String key, int value) {
                pending.put(key, value);
                return this;
            }

            @Override
            public Editor putLong(String key, long value) {
                pending.put(key, value);
                return this;
            }

            @Override
            public Editor putFloat(String key, float value) {
                pending.put(key, value);
                return this;
            }

            @Override
            public Editor putBoolean(String key, boolean value) {
                pending.put(key, value);
                return this;
            }

            @Override
            public Editor remove(String key) {
                pending.put(key, null);
                return this;
            }

            @Override
            public Editor clear() {
                clear = true;
                return this;
            }

            @Override
            public boolean commit() {
                apply();
                return true;
            }

            @Override
            public void apply() {
                if (clear) {
                    values.clear();
                }

                for (Map.Entry<String, Object> entry : pending.entrySet()) {
                    if (entry.getValue() == null) {
                        values.remove(entry.getKey());
                    } else {
                        values.put(entry.getKey(), entry.getValue());
                    }
                }
            }
        }
    }
}
