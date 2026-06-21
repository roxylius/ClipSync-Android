import io from 'socket.io-client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SERVER_URL } from '../config/runtimeConfig';

const ANDROID_DEVICE_ID_STORAGE_KEY = 'clipsync.android.deviceId';

const SOCKET_EVENTS = {
    CONNECT: 'connect',
    CONNECT_ERROR: 'connect_error',
    DEVICE_JOIN: 'device:join',
    DEVICE_CONNECTED: 'device:connected',
    DEVICES_SNAPSHOT: 'devices:snapshot',
    DEVICE_REQUEST_EXISTING: 'device:request-existing',
    DEVICE_SEND_INFO: 'device:send-info',
    DEVICE_INFO_RESPONSE: 'device:info-response',
    DEVICE_EXISTING: 'device:existing',
    DEVICE_DISCONNECT: 'device:disconnect',
    DEVICE_DISCONNECTED: 'device:disconnected',
    CLIPBOARD_SEND: 'clipboard:send',
    CLIPBOARD_RECEIVE: 'clipboard:receive',
};

const ANDROID_DEVICE_INFO = {
    isMobile: true,
    deviceType: 'android',
    platform: 'android',
    deviceName: 'Android Device',
    syncEnabled: true,
};

let fallbackAndroidDeviceId;
let cachedAndroidDeviceId;
let pendingAndroidDeviceId;

const createRandomIdPart = () => {
    if (globalThis.crypto?.randomUUID) {
        return globalThis.crypto.randomUUID();
    }

    if (globalThis.crypto?.getRandomValues) {
        const bytes = new Uint8Array(16);
        globalThis.crypto.getRandomValues(bytes);
        return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    }

    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random()
        .toString(36)
        .slice(2)}`;
};

const createAndroidDeviceId = () => `android-${createRandomIdPart()}`;

const resolveStableAndroidDeviceId = async (storage) => {
    let generatedDeviceId;

    try {
        const storedDeviceId = await storage?.getItem?.(ANDROID_DEVICE_ID_STORAGE_KEY);
        if (storedDeviceId) {
            cachedAndroidDeviceId = storedDeviceId;
            return storedDeviceId;
        }

        generatedDeviceId = createAndroidDeviceId();
        await storage?.setItem?.(ANDROID_DEVICE_ID_STORAGE_KEY, generatedDeviceId);
        cachedAndroidDeviceId = generatedDeviceId;
        return generatedDeviceId;
    } catch (error) {
        if (!fallbackAndroidDeviceId) {
            fallbackAndroidDeviceId = generatedDeviceId ?? createAndroidDeviceId();
        }
        return fallbackAndroidDeviceId;
    }
};

const getStableAndroidDeviceId = async (storage = AsyncStorage) => {
    if (cachedAndroidDeviceId) {
        return cachedAndroidDeviceId;
    }

    if (!pendingAndroidDeviceId) {
        pendingAndroidDeviceId = resolveStableAndroidDeviceId(storage).finally(() => {
            pendingAndroidDeviceId = null;
        });
    }

    return pendingAndroidDeviceId;
};

const resetStableAndroidDeviceIdCache = () => {
    cachedAndroidDeviceId = null;
    pendingAndroidDeviceId = null;
    fallbackAndroidDeviceId = null;
};

const getAndroidDeviceMetadata = async () => {
    const deviceId = await getStableAndroidDeviceId();

    return {
        ...ANDROID_DEVICE_INFO,
        deviceId,
        device_id: deviceId,
    };
};

const createClipSyncSocket = (serverUrl = SERVER_URL, overrides = {}) =>
    io.connect(serverUrl, {
        autoConnect: false,
        withCredentials: true,
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
        ...overrides,
    });

const emitAndroidDeviceJoin = async (socket) => {
    const androidDeviceMetadata = await getAndroidDeviceMetadata();
    socket.emit(SOCKET_EVENTS.DEVICE_JOIN, androidDeviceMetadata);
};

const emitAndroidDeviceInfo = async (socket) => {
    const androidDeviceMetadata = await getAndroidDeviceMetadata();
    socket.emit(SOCKET_EVENTS.DEVICE_INFO_RESPONSE, androidDeviceMetadata);
};

const emitClipboardMessage = (socket, message) => {
    if (!message) {
        return false;
    }

    socket.emit(SOCKET_EVENTS.CLIPBOARD_SEND, { message });
    return true;
};

const connectAndJoinSocket = (socket) =>
    new Promise((resolve, reject) => {
        const joinAndResolve = () => {
            emitAndroidDeviceJoin(socket)
                .then(() => resolve(socket))
                .catch(reject);
        };

        if (socket.connected) {
            joinAndResolve();
            return;
        }

        const cleanup = () => {
            socket.off(SOCKET_EVENTS.CONNECT, onConnect);
            socket.off(SOCKET_EVENTS.CONNECT_ERROR, onError);
        };
        const onConnect = () => {
            cleanup();
            joinAndResolve();
        };
        const onError = (error) => {
            cleanup();
            reject(error);
        };

        socket.once(SOCKET_EVENTS.CONNECT, onConnect);
        socket.once(SOCKET_EVENTS.CONNECT_ERROR, onError);
        socket.connect();
    });

export {
    ANDROID_DEVICE_INFO,
    ANDROID_DEVICE_ID_STORAGE_KEY,
    SOCKET_EVENTS,
    connectAndJoinSocket,
    createClipSyncSocket,
    emitAndroidDeviceInfo,
    emitAndroidDeviceJoin,
    emitClipboardMessage,
    getAndroidDeviceMetadata,
    getStableAndroidDeviceId,
    resetStableAndroidDeviceIdCache,
};
