package com.clipsync;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.Map;

public class ClipsyncSocketPayloadsTest {
    @Test
    public void configIsReadyOnlyWhenAllValuesArePresent() {
        assertTrue(ClipsyncSocketPayloads.isConfigReady(
                "https://api.clipsync.test",
                "android-device-1",
                "sync-token-1"));

        assertFalse(ClipsyncSocketPayloads.isConfigReady("", "android-device-1", "sync-token-1"));
        assertFalse(ClipsyncSocketPayloads.isConfigReady("https://api.clipsync.test", " ", "sync-token-1"));
        assertFalse(ClipsyncSocketPayloads.isConfigReady("https://api.clipsync.test", "android-device-1", null));
    }

    @Test
    public void deviceMetadataIncludesAndroidIdentityAndSyncState() {
        Map<String, Object> metadata =
                ClipsyncSocketPayloads.buildDeviceMetadataValues("android-device-1");

        assertEquals("android-device-1", metadata.get("deviceId"));
        assertEquals("android-device-1", metadata.get("device_id"));
        assertEquals(true, metadata.get("isMobile"));
        assertEquals("android", metadata.get("deviceType"));
        assertEquals("android", metadata.get("platform"));
        assertEquals("Android Device", metadata.get("deviceName"));
        assertEquals(true, metadata.get("syncEnabled"));
    }

    @Test
    public void clipboardPayloadUsesMessageFieldOnly() {
        Map<String, Object> payload =
                ClipsyncSocketPayloads.buildClipboardPayloadValues("copied text");

        assertEquals("copied text", payload.get("message"));
        assertFalse(payload.containsKey("clipboardContent"));
    }
}
