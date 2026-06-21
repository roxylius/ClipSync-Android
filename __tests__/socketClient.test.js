import {
  ANDROID_DEVICE_INFO,
  SOCKET_EVENTS,
  connectAndJoinSocket,
  createClipSyncSocket,
  getAndroidDeviceMetadata,
  getStableAndroidDeviceId,
  emitAndroidDeviceInfo,
  emitAndroidDeviceJoin,
  emitClipboardMessage,
  resetStableAndroidDeviceIdCache,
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
    resetStableAndroidDeviceIdCache();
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

  it('generates and stores a stable Android device id once when absent', async () => {
    const firstId = await getStableAndroidDeviceId();
    const secondId = await getStableAndroidDeviceId();

    expect(firstId).toMatch(/^android-/);
    expect(secondId).toBe(firstId);
    await expect(AsyncStorage.getItem('clipsync.android.deviceId')).resolves.toBe(firstId);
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
