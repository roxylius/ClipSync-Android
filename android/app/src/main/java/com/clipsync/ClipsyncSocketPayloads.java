package com.clipsync;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.HashMap;
import java.util.Map;

final class ClipsyncSocketPayloads {
    private ClipsyncSocketPayloads() {
    }

    static boolean isConfigReady(String serverUrl, String deviceId, String syncToken) {
        return hasText(serverUrl) && hasText(deviceId) && hasText(syncToken);
    }

    private static boolean hasText(String value) {
        return value != null && !value.trim().isEmpty();
    }

    static Map<String, Object> buildDeviceMetadataValues(String deviceId) {
        Map<String, Object> metadata = new HashMap<>();
        metadata.put("deviceId", deviceId);
        metadata.put("device_id", deviceId);
        metadata.put("isMobile", true);
        metadata.put("deviceType", "android");
        metadata.put("platform", "android");
        metadata.put("deviceName", "Android Device");
        metadata.put("syncEnabled", true);
        return metadata;
    }

    static Map<String, Object> buildClipboardPayloadValues(String content) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("message", content);
        return payload;
    }

    static JSONObject buildDeviceMetadata(String deviceId) {
        return toJsonObject(buildDeviceMetadataValues(deviceId), "device metadata");
    }

    static JSONObject buildClipboardPayload(String content) {
        return toJsonObject(buildClipboardPayloadValues(content), "clipboard payload");
    }

    private static JSONObject toJsonObject(Map<String, Object> values, String label) {
        JSONObject metadata = new JSONObject();
        try {
            for (Map.Entry<String, Object> entry : values.entrySet()) {
                metadata.put(entry.getKey(), entry.getValue());
            }
            return metadata;
        } catch (JSONException error) {
            throw new IllegalStateException("Unable to build " + label, error);
        }
    }
}
