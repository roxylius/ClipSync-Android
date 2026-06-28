package com.clipsync;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import org.json.JSONObject;

import java.net.URI;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

import io.socket.client.IO;
import io.socket.client.Socket;
import io.socket.emitter.Emitter;
import io.socket.engineio.client.transports.WebSocket;

final class ClipsyncNativeSocketManager {
    static final String EVENT_DEVICE_JOIN = "device:join";
    static final String EVENT_DEVICE_HEARTBEAT = "device:heartbeat";
    static final String EVENT_DEVICE_DISCONNECT = "device:disconnect";
    static final String EVENT_CLIPBOARD_SEND = "clipboard:send";
    static final String EVENT_CLIPBOARD_RECEIVE = "clipboard:receive";

    private static final String TAG = "ClipsyncNativeSocket";
    private static final long HEARTBEAT_INTERVAL_MS = 10_000L;

    private final Context appContext;
    private final Handler mainHandler;
    private final Object stateLock = new Object();

    private Socket socket;
    private String serverUrl;
    private String deviceId;
    private String syncToken;
    private String pendingClipboardContent;
    private boolean serviceEnabled;
    private boolean heartbeatRunning;

    private final Runnable heartbeatRunnable = new Runnable() {
        @Override
        public void run() {
            synchronized (stateLock) {
                if (!serviceEnabled || socket == null || !socket.connected()) {
                    heartbeatRunning = false;
                    return;
                }

                emitDeviceHeartbeatLocked();
                mainHandler.postDelayed(this, HEARTBEAT_INTERVAL_MS);
            }
        }
    };

    ClipsyncNativeSocketManager(Context context) {
        this.appContext = context.getApplicationContext();
        this.mainHandler = new Handler(Looper.getMainLooper());
    }

    boolean start() {
        synchronized (stateLock) {
            serviceEnabled = true;

            String nextServerUrl = ClipsyncSyncState.getServerUrl(appContext);
            String nextDeviceId = ClipsyncSyncState.getDeviceId(appContext);
            String nextSyncToken = ClipsyncSyncState.getSyncToken(appContext);

            if (!ClipsyncSocketPayloads.isConfigReady(nextServerUrl, nextDeviceId, nextSyncToken)) {
                Log.i(TAG, "Socket config is incomplete; native socket not started");
                disconnectSocketLocked(false);
                serverUrl = null;
                deviceId = null;
                syncToken = null;
                return false;
            }

            if (socket != null && sameConfig(nextServerUrl, nextDeviceId, nextSyncToken)) {
                if (!socket.connected()) {
                    socket.connect();
                }
                return true;
            }

            disconnectSocketLocked(false);
            serverUrl = nextServerUrl;
            deviceId = nextDeviceId;
            syncToken = nextSyncToken;

            try {
                socket = createSocket(serverUrl, syncToken);
                registerSocketListeners(socket);
                socket.connect();
                return true;
            } catch (RuntimeException error) {
                Log.w(TAG, "Unable to start native socket", error);
                disconnectSocketLocked(false);
                return false;
            }
        }
    }

    boolean isConfigured() {
        return ClipsyncSocketPayloads.isConfigReady(
                ClipsyncSyncState.getServerUrl(appContext),
                ClipsyncSyncState.getDeviceId(appContext),
                ClipsyncSyncState.getSyncToken(appContext));
    }

    boolean sendClipboard(String content) {
        if (content == null || content.isEmpty()) {
            return true;
        }

        boolean shouldStart;
        synchronized (stateLock) {
            if (socket != null && socket.connected()) {
                emitClipboardLocked(content);
                return true;
            }

            // Latest-only queue: IME clipboard changes can arrive before Socket.IO reconnects.
            // Keeping only the newest value avoids replaying stale clipboard contents.
            pendingClipboardContent = content;
            shouldStart = serviceEnabled;
        }

        if (shouldStart) {
            start();
        }
        return false;
    }

    void stop(boolean emitDisconnect) {
        synchronized (stateLock) {
            serviceEnabled = false;
            pendingClipboardContent = null;
            disconnectSocketLocked(emitDisconnect);
        }
    }

    private Socket createSocket(String url, String token) {
        Map<String, String> auth = new HashMap<>();
        auth.put("syncToken", token);

        IO.Options options = IO.Options.builder()
                .setTransports(new String[]{WebSocket.NAME})
                .setReconnection(true)
                .setReconnectionAttempts(Integer.MAX_VALUE)
                .setReconnectionDelay(1_000)
                .setAuth(Collections.unmodifiableMap(auth))
                .build();

        return IO.socket(URI.create(url), options);
    }

    private void registerSocketListeners(Socket nextSocket) {
        nextSocket.on(Socket.EVENT_CONNECT, new Emitter.Listener() {
            @Override
            public void call(Object... args) {
                handleSocketConnected(nextSocket);
            }
        });

        nextSocket.on(Socket.EVENT_DISCONNECT, new Emitter.Listener() {
            @Override
            public void call(Object... args) {
                handleSocketDisconnected(nextSocket);
            }
        });

        nextSocket.on(Socket.EVENT_CONNECT_ERROR, new Emitter.Listener() {
            @Override
            public void call(Object... args) {
                handleSocketWarning(nextSocket, "Native socket connect error");
            }
        });

        nextSocket.on("error", new Emitter.Listener() {
            @Override
            public void call(Object... args) {
                handleSocketWarning(nextSocket, "Native socket error");
            }
        });

        nextSocket.on(EVENT_CLIPBOARD_RECEIVE, new Emitter.Listener() {
            @Override
            public void call(Object... args) {
                handleClipboardReceive(nextSocket, args);
            }
        });
    }

    private void handleSocketConnected(Socket callbackSocket) {
        synchronized (stateLock) {
            if (!isCurrentSocketLocked(callbackSocket) || !serviceEnabled) {
                return;
            }

            Log.i(TAG, "Native socket connected");
            emitDeviceJoinLocked();
            startHeartbeatLocked();
            flushPendingClipboardLocked();
        }
    }

    private void handleSocketDisconnected(Socket callbackSocket) {
        synchronized (stateLock) {
            if (!isCurrentSocketLocked(callbackSocket)) {
                return;
            }

            Log.i(TAG, "Native socket disconnected");
            stopHeartbeatLocked();
        }
    }

    private void handleSocketWarning(Socket callbackSocket, String message) {
        synchronized (stateLock) {
            if (!isCurrentSocketLocked(callbackSocket)) {
                return;
            }

            Log.w(TAG, message);
        }
    }

    private boolean isCurrentSocketLocked(Socket callbackSocket) {
        return socket == callbackSocket;
    }

    private boolean sameConfig(String nextServerUrl, String nextDeviceId, String nextSyncToken) {
        return nextServerUrl.equals(serverUrl)
                && nextDeviceId.equals(deviceId)
                && nextSyncToken.equals(syncToken);
    }

    private void emitDeviceJoinLocked() {
        if (socket == null || deviceId == null) {
            return;
        }

        socket.emit(EVENT_DEVICE_JOIN, ClipsyncSocketPayloads.buildDeviceMetadata(deviceId));
    }

    private void emitDeviceHeartbeatLocked() {
        if (socket == null || deviceId == null) {
            return;
        }

        socket.emit(EVENT_DEVICE_HEARTBEAT, ClipsyncSocketPayloads.buildDeviceMetadata(deviceId));
    }

    private void emitClipboardLocked(String content) {
        if (socket == null || !socket.connected()) {
            pendingClipboardContent = content;
            return;
        }

        socket.emit(EVENT_CLIPBOARD_SEND, ClipsyncSocketPayloads.buildClipboardPayload(content));
    }

    private void flushPendingClipboardLocked() {
        String content = pendingClipboardContent;
        pendingClipboardContent = null;
        if (content != null && !content.isEmpty()) {
            emitClipboardLocked(content);
        }
    }

    private void handleClipboardReceive(Socket callbackSocket, Object... args) {
        String content = readClipboardMessage(args);
        if (content == null || content.isEmpty()) {
            Log.w(TAG, "Native clipboard receive skipped: empty payload");
            return;
        }

        synchronized (stateLock) {
            if (!isCurrentSocketLocked(callbackSocket) || !serviceEnabled) {
                Log.w(TAG, "Native clipboard receive skipped: inactive socket");
                return;
            }
        }

        Log.i(TAG, "Native clipboard receive requested length=" + content.length());
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                synchronized (stateLock) {
                    if (!isCurrentSocketLocked(callbackSocket) || !serviceEnabled) {
                        Log.w(TAG, "Native clipboard apply skipped: inactive socket");
                        return;
                    }
                }
                applyRemoteClipboard(content);
            }
        });
    }

    private String readClipboardMessage(Object... args) {
        if (args == null || args.length == 0 || args[0] == null) {
            return null;
        }

        Object payload = args[0];
        if (payload instanceof JSONObject) {
            return ((JSONObject) payload).optString("message", null);
        }
        if (payload instanceof String) {
            return (String) payload;
        }
        return null;
    }

    private void applyRemoteClipboard(String content) {
        ClipboardManager clipboardManager =
                (ClipboardManager) appContext.getSystemService(Context.CLIPBOARD_SERVICE);
        if (clipboardManager == null) {
            Log.w(TAG, "Clipboard service unavailable for remote clipboard apply");
            return;
        }

        ClipsyncSyncState.setLastClipboardFingerprint(appContext, content);
        try {
            clipboardManager.setPrimaryClip(ClipData.newPlainText("ClipSync", content));
            Log.i(TAG, "Native clipboard applied length=" + content.length());
        } catch (RuntimeException error) {
            Log.w(TAG, "Native clipboard apply failed", error);
        }
    }

    private void startHeartbeatLocked() {
        if (heartbeatRunning) {
            return;
        }

        heartbeatRunning = true;
        mainHandler.removeCallbacks(heartbeatRunnable);
        mainHandler.postDelayed(heartbeatRunnable, HEARTBEAT_INTERVAL_MS);
    }

    private void stopHeartbeatLocked() {
        heartbeatRunning = false;
        mainHandler.removeCallbacks(heartbeatRunnable);
    }

    private void disconnectSocketLocked(boolean emitDisconnect) {
        if (socket == null) {
            return;
        }

        Socket currentSocket = socket;
        stopHeartbeatLocked();
        try {
            if (emitDisconnect && currentSocket.connected()) {
                currentSocket.emit(EVENT_DEVICE_DISCONNECT);
            }
            currentSocket.off();
            currentSocket.disconnect();
            currentSocket.close();
        } catch (RuntimeException error) {
            Log.w(TAG, "Error while stopping native socket", error);
        } finally {
            if (socket == currentSocket) {
                socket = null;
            }
        }
    }
}
