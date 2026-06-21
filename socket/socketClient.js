import io from 'socket.io-client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { SERVER_URL } from '../config/runtimeConfig';

const ANDROID_DEVICE_ID_STORAGE_KEY = 'clipsync.android.deviceId';
const IOS_DEVICE_ID_STORAGE_KEY = 'clipsync.ios.deviceId';

const DEVICE_PLATFORMS = {
    ANDROID: 'android',
    IOS: 'ios',
};

const DEFAULT_DEVICE_PLATFORM = DEVICE_PLATFORMS.ANDROID;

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

const IOS_DEVICE_INFO = {
    isMobile: true,
    deviceType: 'ios',
    platform: 'ios',
    deviceName: 'iPhone / iPad',
    syncEnabled: true,
    syncMode: 'ios-active',
};

const DEVICE_INFO_BY_PLATFORM = {
    [DEVICE_PLATFORMS.ANDROID]: ANDROID_DEVICE_INFO,
    [DEVICE_PLATFORMS.IOS]: IOS_DEVICE_INFO,
};

const DEVICE_ID_STORAGE_KEYS = {
    [DEVICE_PLATFORMS.ANDROID]: ANDROID_DEVICE_ID_STORAGE_KEY,
    [DEVICE_PLATFORMS.IOS]: IOS_DEVICE_ID_STORAGE_KEY,
};

const fallbackDeviceIds = {};
const cachedDeviceIds = {};
const pendingDeviceIds = {};

const normalizeDevicePlatform = (platformOS = DEFAULT_DEVICE_PLATFORM) =>
    platformOS === DEVICE_PLATFORMS.IOS ? DEVICE_PLATFORMS.IOS : DEVICE_PLATFORMS.ANDROID;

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

const createDeviceId = (platformOS = DEFAULT_DEVICE_PLATFORM) =>
    `${normalizeDevicePlatform(platformOS)}-${createRandomIdPart()}`;

const resolveStableDeviceId = async (platformOS, storage) => {
    const normalizedPlatform = normalizeDevicePlatform(platformOS);
    const storageKey = DEVICE_ID_STORAGE_KEYS[normalizedPlatform];
    let generatedDeviceId;

    try {
        const storedDeviceId = await storage?.getItem?.(storageKey);
        if (storedDeviceId) {
            cachedDeviceIds[normalizedPlatform] = storedDeviceId;
            return storedDeviceId;
        }

        generatedDeviceId = createDeviceId(normalizedPlatform);
        await storage?.setItem?.(storageKey, generatedDeviceId);
        cachedDeviceIds[normalizedPlatform] = generatedDeviceId;
        return generatedDeviceId;
    } catch (error) {
        if (!fallbackDeviceIds[normalizedPlatform]) {
            fallbackDeviceIds[normalizedPlatform] = generatedDeviceId ?? createDeviceId(normalizedPlatform);
        }
        return fallbackDeviceIds[normalizedPlatform];
    }
};

const getStableDeviceId = async (platformOS = DEFAULT_DEVICE_PLATFORM, storage = AsyncStorage) => {
    const normalizedPlatform = normalizeDevicePlatform(platformOS);

    if (cachedDeviceIds[normalizedPlatform]) {
        return cachedDeviceIds[normalizedPlatform];
    }

    if (!pendingDeviceIds[normalizedPlatform]) {
        pendingDeviceIds[normalizedPlatform] = resolveStableDeviceId(normalizedPlatform, storage).finally(() => {
            pendingDeviceIds[normalizedPlatform] = null;
        });
    }

    return pendingDeviceIds[normalizedPlatform];
};

const getStableCurrentDeviceId = async (storage = AsyncStorage) => {
    return getStableDeviceId(Platform.OS, storage);
};

const getStableAndroidDeviceId = async (storage = AsyncStorage) => {
    return getStableDeviceId(DEVICE_PLATFORMS.ANDROID, storage);
};

const getStableIosDeviceId = async (storage = AsyncStorage) => {
    return getStableDeviceId(DEVICE_PLATFORMS.IOS, storage);
};

const resetStableDeviceIdCache = (platformOS) => {
    const platforms = platformOS
        ? [normalizeDevicePlatform(platformOS)]
        : Object.values(DEVICE_PLATFORMS);

    platforms.forEach((platform) => {
        cachedDeviceIds[platform] = null;
        pendingDeviceIds[platform] = null;
        fallbackDeviceIds[platform] = null;
    });
};

const resetStableAndroidDeviceIdCache = () => {
    resetStableDeviceIdCache(DEVICE_PLATFORMS.ANDROID);
};

const getDeviceMetadata = async (platformOS = DEFAULT_DEVICE_PLATFORM) => {
    const normalizedPlatform = normalizeDevicePlatform(platformOS);
    const deviceId = await getStableDeviceId(normalizedPlatform);

    return {
        ...DEVICE_INFO_BY_PLATFORM[normalizedPlatform],
        deviceId,
        device_id: deviceId,
    };
};

const getAndroidDeviceMetadata = async () => {
    return getDeviceMetadata(DEVICE_PLATFORMS.ANDROID);
};

const getIosDeviceMetadata = async () => {
    return getDeviceMetadata(DEVICE_PLATFORMS.IOS);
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

const emitDeviceJoin = async (socket, platformOS = DEFAULT_DEVICE_PLATFORM) => {
    const deviceMetadata = await getDeviceMetadata(platformOS);
    socket.emit(SOCKET_EVENTS.DEVICE_JOIN, deviceMetadata);
};

const emitDeviceInfo = async (socket, platformOS = DEFAULT_DEVICE_PLATFORM) => {
    const deviceMetadata = await getDeviceMetadata(platformOS);
    socket.emit(SOCKET_EVENTS.DEVICE_INFO_RESPONSE, deviceMetadata);
};

const emitAndroidDeviceJoin = async (socket) => {
    return emitDeviceJoin(socket, DEVICE_PLATFORMS.ANDROID);
};

const emitAndroidDeviceInfo = async (socket) => {
    return emitDeviceInfo(socket, DEVICE_PLATFORMS.ANDROID);
};

const emitClipboardMessage = (socket, message) => {
    if (!message) {
        return false;
    }

    socket.emit(SOCKET_EVENTS.CLIPBOARD_SEND, { message });
    return true;
};

const connectAndJoinSocket = (socket, {
    platformOS = DEFAULT_DEVICE_PLATFORM,
    joinDevice = emitDeviceJoin,
} = {}) =>
    new Promise((resolve, reject) => {
        const joinAndResolve = () => {
            joinDevice(socket, platformOS)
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
    DEFAULT_DEVICE_PLATFORM,
    DEVICE_ID_STORAGE_KEYS,
    DEVICE_INFO_BY_PLATFORM,
    DEVICE_PLATFORMS,
    IOS_DEVICE_ID_STORAGE_KEY,
    IOS_DEVICE_INFO,
    SOCKET_EVENTS,
    connectAndJoinSocket,
    createClipSyncSocket,
    emitDeviceInfo,
    emitDeviceJoin,
    emitAndroidDeviceInfo,
    emitAndroidDeviceJoin,
    emitClipboardMessage,
    getAndroidDeviceMetadata,
    getDeviceMetadata,
    getIosDeviceMetadata,
    getStableAndroidDeviceId,
    getStableCurrentDeviceId,
    getStableDeviceId,
    getStableIosDeviceId,
    normalizeDevicePlatform,
    resetStableDeviceIdCache,
    resetStableAndroidDeviceIdCache,
};
