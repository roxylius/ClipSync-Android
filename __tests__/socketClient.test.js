import {
  ANDROID_DEVICE_INFO,
  IOS_DEVICE_INFO,
  SOCKET_EVENTS,
  connectAndJoinSocket,
  createClipSyncSocket,
  emitDeviceInfo,
  emitDeviceJoin,
  getAndroidDeviceMetadata,
  getDeviceMetadata,
  getStableDeviceId,
  getStableAndroidDeviceId,
  getStableIosDeviceId,
  emitAndroidDeviceInfo,
  emitAndroidDeviceJoin,
  emitClipboardMessage,
  resetStableDeviceIdCache,
} from '../socket/socketClient';
import io from 'socket.io-client';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('socket.io-client', () => ({
  connect: jest.fn(() => ({ connected: false })),
}));

describe('socketClient', () => {
  beforeEach(() => {
    io.connect.mockClear();
    AsyncStorage.clear();
    resetStableDeviceIdCache();
  });

  it('creates a credentialed socket using the backend contract defaults', () => {
    createClipSyncSocket('http://localhost:3010');

    expect(io.connect).toHaveBeenCalledWith(
      'http://localhost:3010',
      expect.objectContaining({
        autoConnect: false,
        withCredentials: true,
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
      })
    );
  });

  it('returns stable Android metadata backed by AsyncStorage', async () => {
    await AsyncStorage.setItem('clipsync.android.deviceId', 'android-stable-1');

    await expect(getStableAndroidDeviceId()).resolves.toBe('android-stable-1');
    await expect(getAndroidDeviceMetadata()).resolves.toEqual({
      ...ANDROID_DEVICE_INFO,
      deviceId: 'android-stable-1',
      device_id: 'android-stable-1',
    });
  });

  it('returns stable iOS metadata backed by a separate AsyncStorage key', async () => {
    await AsyncStorage.setItem('clipsync.ios.deviceId', 'ios-stable-1');

    await expect(getStableIosDeviceId()).resolves.toBe('ios-stable-1');
    await expect(getDeviceMetadata('ios')).resolves.toEqual({
      ...IOS_DEVICE_INFO,
      deviceId: 'ios-stable-1',
      device_id: 'ios-stable-1',
    });
  });

  it('generates and stores a stable Android device id once when absent', async () => {
    const firstId = await getStableAndroidDeviceId();
    const secondId = await getStableAndroidDeviceId();

    expect(firstId).toMatch(/^android-/);
    expect(secondId).toBe(firstId);
    await expect(AsyncStorage.getItem('clipsync.android.deviceId')).resolves.toBe(firstId);
  });

  it('generates and stores a stable iOS device id without reusing Android identity', async () => {
    const iosId = await getStableDeviceId('ios');
    const androidId = await getStableDeviceId('android');

    expect(iosId).toMatch(/^ios-/);
    expect(androidId).toMatch(/^android-/);
    expect(iosId).not.toBe(androidId);
    await expect(AsyncStorage.getItem('clipsync.ios.deviceId')).resolves.toBe(iosId);
    await expect(AsyncStorage.getItem('clipsync.android.deviceId')).resolves.toBe(androidId);
  });

  it('returns one stable id for concurrent first-run calls while storage is empty', async () => {
    const persistedValues = [];
    let storedValue = null;
    const storage = {
      getItem: jest.fn(async () => storedValue),
      setItem: jest.fn(async (key, value) => {
        storedValue = value;
        persistedValues.push(value);
      }),
    };

    const [firstId, secondId] = await Promise.all([
      getStableAndroidDeviceId(storage),
      getStableAndroidDeviceId(storage),
    ]);

    expect(firstId).toBe(secondId);
    expect(persistedValues).toEqual([firstId]);
  });

  it('emits Android device join with stable metadata without client-supplied user id', async () => {
    const socket = { emit: jest.fn() };

    await AsyncStorage.setItem('clipsync.android.deviceId', 'android-stable-join');
    await emitAndroidDeviceJoin(socket);

    expect(socket.emit).toHaveBeenCalledWith(
      SOCKET_EVENTS.DEVICE_JOIN,
      expect.objectContaining({
        ...ANDROID_DEVICE_INFO,
        deviceId: 'android-stable-join',
        device_id: 'android-stable-join',
      })
    );
    expect(socket.emit.mock.calls[0][1]).not.toHaveProperty('id');
  });

  it('emits Android info responses with the same stable metadata', async () => {
    const socket = { emit: jest.fn() };

    await AsyncStorage.setItem('clipsync.android.deviceId', 'android-stable-info');
    await emitAndroidDeviceInfo(socket);

    expect(socket.emit).toHaveBeenCalledWith(
      SOCKET_EVENTS.DEVICE_INFO_RESPONSE,
      expect.objectContaining({
        deviceId: 'android-stable-info',
        device_id: 'android-stable-info',
        isMobile: true,
        deviceType: 'android',
        platform: 'android',
        deviceName: 'Android Device',
        syncEnabled: true,
      })
    );
  });

  it('emits platform-neutral iOS joins and info responses with stable metadata', async () => {
    const socket = { emit: jest.fn() };

    await AsyncStorage.setItem('clipsync.ios.deviceId', 'ios-stable-join');
    await emitDeviceJoin(socket, 'ios');
    await emitDeviceInfo(socket, 'ios');

    expect(socket.emit).toHaveBeenNthCalledWith(
      1,
      SOCKET_EVENTS.DEVICE_JOIN,
      expect.objectContaining({
        ...IOS_DEVICE_INFO,
        deviceId: 'ios-stable-join',
        device_id: 'ios-stable-join',
      })
    );
    expect(socket.emit).toHaveBeenNthCalledWith(
      2,
      SOCKET_EVENTS.DEVICE_INFO_RESPONSE,
      expect.objectContaining({
        deviceId: 'ios-stable-join',
        device_id: 'ios-stable-join',
        deviceType: 'ios',
        platform: 'ios',
        syncMode: 'ios-active',
      })
    );
  });

  it('can join a connected socket as iOS when the caller supplies the platform', async () => {
    const socket = { connected: true, emit: jest.fn() };

    await AsyncStorage.setItem('clipsync.ios.deviceId', 'ios-connected');
    await expect(connectAndJoinSocket(socket, { platformOS: 'ios' })).resolves.toBe(socket);

    expect(socket.emit).toHaveBeenCalledWith(
      SOCKET_EVENTS.DEVICE_JOIN,
      expect.objectContaining({
        deviceId: 'ios-connected',
        device_id: 'ios-connected',
        deviceType: 'ios',
        platform: 'ios',
      })
    );
  });

  it('awaits stable metadata before resolving connected socket joins', async () => {
    const socket = { connected: true, emit: jest.fn() };

    await AsyncStorage.setItem('clipsync.android.deviceId', 'android-connected');
    await expect(connectAndJoinSocket(socket)).resolves.toBe(socket);

    expect(socket.emit).toHaveBeenCalledWith(
      SOCKET_EVENTS.DEVICE_JOIN,
      expect.objectContaining({
        deviceId: 'android-connected',
        device_id: 'android-connected',
      })
    );
  });

  it('emits clipboard text through clipboard:send only when content exists', () => {
    const socket = { emit: jest.fn() };

    expect(emitClipboardMessage(socket, '')).toBe(false);
    expect(emitClipboardMessage(socket, 'copied text')).toBe(true);

    expect(socket.emit).toHaveBeenCalledTimes(1);
    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.CLIPBOARD_SEND, {
      message: 'copied text',
    });
  });
});
