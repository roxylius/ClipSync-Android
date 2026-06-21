const fs = require('fs');
const path = require('path');

import {
  applyRemoteDevicesSnapshot,
  applyInitialServiceStatus,
  areRemoteDeviceListsEquivalent,
  clearRemoteDevicesOnLocalDisconnect,
  getInitialServiceStarted,
  handleDeviceSocketReconnect,
  handleAndroidSocketReconnect,
  reconcileRemoteDevicesSnapshot,
  removeRemoteDevice,
  shouldScheduleServerStatusReset,
  shouldStartClipboardService,
  shouldHandleRemoteClipboardReceive,
  handleRemoteClipboardReceive,
  handleClipboardChange,
  runSocketAsyncHandler,
  resetDeviceSnapshotLifecycle,
  setStorageItemGracefully,
  startConfiguredClipboardService,
  stopConfiguredClipboardService,
  upsertRemoteDevice,
  loadAuthenticatedUser,
  shouldUseExpoClipboardListener,
} from '../screens/clipboard';

describe('clipboard listener policy', () => {
  it('skips the Expo clipboard listener only when the native IME sync path is active', () => {
    const nativeClipsync = {
      startService: jest.fn(),
      stopService: jest.fn(),
    };

    expect(
      shouldUseExpoClipboardListener(nativeClipsync, 'android', {
        syncEnabled: true,
        configured: true,
        selected: true,
      })
    ).toBe(false);
  });

  it('keeps the Expo clipboard listener when native sync is not configured, started, or selected', () => {
    const nativeClipsync = {
      startService: jest.fn(),
      stopService: jest.fn(),
    };

    expect(shouldUseExpoClipboardListener(nativeClipsync, 'android')).toBe(true);
    expect(
      shouldUseExpoClipboardListener(nativeClipsync, 'android', {
        syncEnabled: false,
        configured: true,
        selected: true,
      })
    ).toBe(true);
    expect(
      shouldUseExpoClipboardListener(nativeClipsync, 'android', {
        syncEnabled: true,
        configured: false,
        selected: true,
      })
    ).toBe(true);
    expect(
      shouldUseExpoClipboardListener(nativeClipsync, 'android', {
        syncEnabled: true,
        configured: true,
        selected: false,
      })
    ).toBe(true);
  });

  it('uses the Expo clipboard listener as a fallback when native Clipsync is unavailable', () => {
    const activeNativeStatus = {
      syncEnabled: true,
      configured: true,
      selected: true,
    };

    expect(shouldUseExpoClipboardListener(null, 'android', activeNativeStatus)).toBe(true);
    expect(shouldUseExpoClipboardListener({}, 'android', activeNativeStatus)).toBe(true);
  });

  it('skips JS remote clipboard receive when native sync owns remote applies', () => {
    const nativeClipsync = {
      startService: jest.fn(),
      stopService: jest.fn(),
    };

    expect(
      shouldHandleRemoteClipboardReceive(nativeClipsync, 'android', {
        syncEnabled: true,
        configured: true,
        selected: true,
      })
    ).toBe(false);
    expect(
      shouldHandleRemoteClipboardReceive(nativeClipsync, 'android', {
        syncEnabled: true,
        configured: true,
        selected: false,
      })
    ).toBe(false);
  });

  it('keeps JS remote clipboard receive as a fallback when native sync is inactive', () => {
    const nativeClipsync = {
      startService: jest.fn(),
      stopService: jest.fn(),
    };

    expect(shouldHandleRemoteClipboardReceive(null, 'android')).toBe(true);
    expect(
      shouldHandleRemoteClipboardReceive(nativeClipsync, 'ios', {
        syncEnabled: true,
        configured: true,
        selected: true,
      })
    ).toBe(true);
    expect(
      shouldHandleRemoteClipboardReceive(nativeClipsync, 'android', {
        syncEnabled: false,
        configured: true,
        selected: true,
      })
    ).toBe(true);
    expect(
      shouldHandleRemoteClipboardReceive(nativeClipsync, 'android', {
        syncEnabled: true,
        configured: false,
        selected: false,
      })
    ).toBe(true);
  });

  it('does not log or apply JS remote clipboard payloads when native sync is active', async () => {
    const nativeClipsync = {
      startService: jest.fn(),
      stopService: jest.fn(),
    };
    const setStringAsync = jest.fn();
    const log = jest.fn();

    await expect(
      handleRemoteClipboardReceive({
        data: {message: 'private copied text'},
        clipsyncModule: nativeClipsync,
        platformOS: 'android',
        nativeClipboardStatus: {
          syncEnabled: true,
          configured: true,
          selected: false,
        },
        setStringAsync,
        log,
      })
    ).resolves.toBe(false);

    expect(setStringAsync).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith('remote clipboard received by native sync path');
    expect(log.mock.calls.flat()).not.toContain('private copied text');
  });

  it('suppresses the next Expo clipboard change after native receive when IME is not selected', async () => {
    const nativeClipsync = {
      startService: jest.fn(),
      stopService: jest.fn(),
    };
    const remoteClipboardSuppressionRef = {current: null};
    const setStringAsync = jest.fn();
    const getStringAsync = jest.fn(async () => 'native applied text');
    const storage = {setItem: jest.fn(async () => undefined)};
    const setCopiedMsg = jest.fn();

    await expect(
      handleRemoteClipboardReceive({
        data: {message: 'private copied text'},
        clipsyncModule: nativeClipsync,
        platformOS: 'android',
        nativeClipboardStatus: {
          syncEnabled: true,
          configured: true,
          selected: false,
        },
        setStringAsync,
        remoteClipboardSuppressionRef,
        now: () => 1000,
        log: jest.fn(),
      })
    ).resolves.toBe(false);

    await expect(
      handleClipboardChange({
        getStringAsync,
        storage,
        setCopiedMsg,
        remoteClipboardSuppressionRef,
        now: () => 1200,
      })
    ).resolves.toBe(false);

    expect(setStringAsync).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(setCopiedMsg).not.toHaveBeenCalled();
    expect(remoteClipboardSuppressionRef.current).toBeNull();
  });

  it('allows later local clipboard changes after native receive suppression is consumed', async () => {
    const nativeClipsync = {
      startService: jest.fn(),
      stopService: jest.fn(),
    };
    const remoteClipboardSuppressionRef = {current: null};
    const storage = {setItem: jest.fn(async () => undefined)};
    const setCopiedMsg = jest.fn();

    await handleRemoteClipboardReceive({
      data: {message: 'private copied text'},
      clipsyncModule: nativeClipsync,
      platformOS: 'android',
      nativeClipboardStatus: {
        syncEnabled: true,
        configured: true,
        selected: false,
      },
      remoteClipboardSuppressionRef,
      now: () => 1000,
      log: jest.fn(),
    });

    await expect(
      handleClipboardChange({
        getStringAsync: jest.fn(async () => 'native applied text'),
        storage,
        setCopiedMsg,
        remoteClipboardSuppressionRef,
        now: () => 1200,
      })
    ).resolves.toBe(false);

    await expect(
      handleClipboardChange({
        getStringAsync: jest.fn(async () => 'local copied text'),
        storage,
        setCopiedMsg,
        remoteClipboardSuppressionRef,
        now: () => 1300,
      })
    ).resolves.toBe(true);

    expect(storage.setItem).toHaveBeenCalledWith('clipboard', 'local copied text');
    expect(setCopiedMsg).toHaveBeenCalledWith('local copied text');
  });

  it('allows later local clipboard changes after native receive suppression expires', async () => {
    const nativeClipsync = {
      startService: jest.fn(),
      stopService: jest.fn(),
    };
    const remoteClipboardSuppressionRef = {current: null};
    const storage = {setItem: jest.fn(async () => undefined)};
    const setCopiedMsg = jest.fn();

    await handleRemoteClipboardReceive({
      data: {message: 'private copied text'},
      clipsyncModule: nativeClipsync,
      platformOS: 'android',
      nativeClipboardStatus: {
        syncEnabled: true,
        configured: true,
        selected: false,
      },
      remoteClipboardSuppressionRef,
      now: () => 1000,
      log: jest.fn(),
    });

    await expect(
      handleClipboardChange({
        getStringAsync: jest.fn(async () => 'local copied text'),
        storage,
        setCopiedMsg,
        remoteClipboardSuppressionRef,
        now: () => 4000,
      })
    ).resolves.toBe(true);

    expect(storage.setItem).toHaveBeenCalledWith('clipboard', 'local copied text');
    expect(setCopiedMsg).toHaveBeenCalledWith('local copied text');
    expect(remoteClipboardSuppressionRef.current).toBeNull();
  });

  it('applies JS remote clipboard receives when native sync is unavailable', async () => {
    const setStringAsync = jest.fn(async () => undefined);
    const log = jest.fn();

    await expect(
      handleRemoteClipboardReceive({
        data: {message: 'fallback copied text'},
        clipsyncModule: null,
        platformOS: 'android',
        nativeClipboardStatus: {
          syncEnabled: true,
          configured: true,
          selected: true,
        },
        setStringAsync,
        log,
      })
    ).resolves.toBe(true);

    expect(setStringAsync).toHaveBeenCalledWith('fallback copied text');
    expect(log).toHaveBeenCalledWith('remote clipboard received by JS fallback');
    expect(log.mock.calls.flat()).not.toContain('fallback copied text');
  });

  it('suppresses the next Expo clipboard change that matches a JS fallback remote receive', async () => {
    const remoteClipboardSuppressionRef = {current: null};
    const setStringAsync = jest.fn(async () => undefined);
    const getStringAsync = jest.fn(async () => 'fallback copied text');
    const storage = {setItem: jest.fn(async () => undefined)};
    const setCopiedMsg = jest.fn();
    const log = jest.fn();

    await expect(
      handleRemoteClipboardReceive({
        data: {message: 'fallback copied text'},
        clipsyncModule: null,
        platformOS: 'android',
        setStringAsync,
        remoteClipboardSuppressionRef,
        log,
      })
    ).resolves.toBe(true);

    await expect(
      handleClipboardChange({
        getStringAsync,
        storage,
        setCopiedMsg,
        remoteClipboardSuppressionRef,
      })
    ).resolves.toBe(false);

    expect(setStringAsync).toHaveBeenCalledWith('fallback copied text');
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(setCopiedMsg).not.toHaveBeenCalled();
    expect(remoteClipboardSuppressionRef.current).toBeNull();
    expect(log.mock.calls.flat()).not.toContain('fallback copied text');
  });

  it('logs JS fallback remote clipboard apply failures without rejecting', async () => {
    const error = new Error('clipboard write failed');
    const remoteClipboardSuppressionRef = {current: null};
    const setStringAsync = jest.fn(async () => {
      throw error;
    });
    const log = jest.fn();

    await expect(
      handleRemoteClipboardReceive({
        data: {message: 'fallback copied text'},
        clipsyncModule: null,
        platformOS: 'android',
        setStringAsync,
        remoteClipboardSuppressionRef,
        log,
      })
    ).resolves.toBe(false);

    expect(remoteClipboardSuppressionRef.current).toBeNull();
    expect(log).toHaveBeenCalledWith('Remote clipboard apply failed:', error);
    expect(log.mock.calls.flat()).not.toContain('fallback copied text');
  });

  it('logs foreground clipboard read failures without rejecting', async () => {
    const error = new Error('clipboard read failed');
    const storage = {setItem: jest.fn(async () => undefined)};
    const setCopiedMsg = jest.fn();
    const log = jest.fn();

    await expect(
      handleClipboardChange({
        getStringAsync: jest.fn(async () => {
          throw error;
        }),
        storage,
        setCopiedMsg,
        log,
      })
    ).resolves.toBe(false);

    expect(storage.setItem).not.toHaveBeenCalled();
    expect(setCopiedMsg).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith('Foreground clipboard listener failed:', error);
  });

  it('logs foreground clipboard storage failures without rejecting', async () => {
    const error = new Error('storage write failed');
    const storage = {
      setItem: jest.fn(async () => {
        throw error;
      }),
    };
    const setCopiedMsg = jest.fn();
    const log = jest.fn();

    await expect(
      handleClipboardChange({
        getStringAsync: jest.fn(async () => 'local copied text'),
        storage,
        setCopiedMsg,
        log,
      })
    ).resolves.toBe(false);

    expect(setCopiedMsg).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith('Foreground clipboard listener failed:', error);
  });

  it('still sends later local clipboard content that differs from the JS fallback remote receive', async () => {
    const remoteClipboardSuppressionRef = {current: null};
    const setStringAsync = jest.fn(async () => undefined);
    const getStringAsync = jest.fn(async () => 'local copied text');
    const storage = {setItem: jest.fn(async () => undefined)};
    const setCopiedMsg = jest.fn();

    await expect(
      handleRemoteClipboardReceive({
        data: {message: 'fallback copied text'},
        clipsyncModule: null,
        platformOS: 'android',
        setStringAsync,
        remoteClipboardSuppressionRef,
        log: jest.fn(),
      })
    ).resolves.toBe(true);

    await expect(
      handleClipboardChange({
        getStringAsync,
        storage,
        setCopiedMsg,
        remoteClipboardSuppressionRef,
      })
    ).resolves.toBe(true);

    expect(storage.setItem).toHaveBeenCalledWith('clipboard', 'local copied text');
    expect(setCopiedMsg).toHaveBeenCalledWith('local copied text');
    expect(remoteClipboardSuppressionRef.current).toBeNull();
  });

  it('hydrates the service button from native sync status after relaunch', () => {
    expect(getInitialServiceStarted({syncEnabled: true})).toBe(true);
    expect(getInitialServiceStarted({syncEnabled: false})).toBe(false);
    expect(getInitialServiceStarted(null)).toBe(false);
  });

  it('ignores late native service status after user interaction or unmount', () => {
    const setStart = jest.fn();

    expect(
      applyInitialServiceStatus({syncEnabled: true}, setStart, {
        hasUserTouched: () => true,
        isMounted: () => true,
      })
    ).toBe(false);

    expect(
      applyInitialServiceStatus({syncEnabled: true}, setStart, {
        hasUserTouched: () => false,
        isMounted: () => false,
      })
    ).toBe(false);

    expect(setStart).not.toHaveBeenCalled();
  });

  it('deduplicates connected devices and removes disconnected devices by id', () => {
    const devices = [
      {device_id: 'desktop-1', deviceType: 'desktop'},
      {device_id: 'android-1', deviceType: 'android'},
    ];

    expect(upsertRemoteDevice(devices, {device_id: 'desktop-1'})).toBe(devices);
    expect(upsertRemoteDevice(devices, {device_id: 'web-1'})).toEqual([
      ...devices,
      {device_id: 'web-1'},
    ]);

    expect(removeRemoteDevice(devices, {device_id: 'desktop-1'})).toEqual([
      {device_id: 'android-1', deviceType: 'android'},
    ]);
  });

  it('uses snapshot devices as authoritative, filters the local Android device, and deduplicates stable ids', () => {
    expect(
      applyRemoteDevicesSnapshot(
        {
          devices: [
            {
              deviceId: 'android-local',
              device_id: 'android-local',
              deviceType: 'android',
            },
            {deviceId: 'desktop-1', deviceType: 'desktop'},
            {device_id: 'desktop-1', deviceType: 'desktop-duplicate'},
            {id: 'legacy-web-1', isMobile: false},
          ],
        },
        'android-local'
      )
    ).toEqual([
      {
        deviceId: 'desktop-1',
        device_id: 'desktop-1',
        deviceType: 'desktop',
      },
      {
        id: 'legacy-web-1',
        device_id: 'legacy-web-1',
        isMobile: false,
      },
    ]);
  });

  it('treats heartbeat-only snapshot changes as equivalent to avoid duplicate UI churn', () => {
    const currentDevices = [
      {
        device_id: 'desktop-1',
        deviceId: 'desktop-1',
        deviceType: 'desktop',
        isMobile: false,
        lastSeenAt: 1000,
        connectionCount: 1,
        socketIds: ['socket-a'],
      },
    ];
    const nextSnapshot = {
      devices: [
        {
          device_id: 'android-local',
          deviceId: 'android-local',
          deviceType: 'android',
          isMobile: true,
          lastSeenAt: 3000,
          connectionCount: 2,
        },
        {
          device_id: 'desktop-1',
          deviceId: 'desktop-1',
          deviceType: 'desktop',
          isMobile: false,
          lastSeenAt: 4000,
          connectionCount: 2,
          socketIds: ['socket-b'],
        },
      ],
    };

    const reconciled = reconcileRemoteDevicesSnapshot(
      currentDevices,
      nextSnapshot,
      'android-local'
    );

    expect(areRemoteDeviceListsEquivalent(currentDevices, applyRemoteDevicesSnapshot(nextSnapshot, 'android-local'))).toBe(true);
    expect(reconciled).toBe(currentDevices);
  });

  it('updates the snapshot when stable device identity or display metadata changes', () => {
    const currentDevices = [
      {device_id: 'desktop-1', deviceType: 'desktop', isMobile: false},
    ];

    const reconciled = reconcileRemoteDevicesSnapshot(
      currentDevices,
      {
        devices: [
          {device_id: 'desktop-1', deviceType: 'desktop', isMobile: false},
          {device_id: 'desktop-2', deviceType: 'desktop', isMobile: false},
        ],
      },
      'android-local'
    );

    expect(reconciled).toEqual([
      {device_id: 'desktop-1', deviceType: 'desktop', isMobile: false},
      {device_id: 'desktop-2', deviceType: 'desktop', isMobile: false},
    ]);
    expect(reconciled).not.toBe(currentDevices);
  });

  it('uses legacy connected and disconnected events only before snapshot mode is active', () => {
    const devices = [{device_id: 'desktop-1', deviceType: 'desktop'}];

    expect(
      upsertRemoteDevice([], {device_id: 'desktop-1', deviceType: 'desktop'}, {
        localDeviceId: 'android-local',
        snapshotActive: false,
      })
    ).toEqual(devices);

    expect(
      removeRemoteDevice(devices, {device_id: 'desktop-1'}, {snapshotActive: false})
    ).toEqual([]);

    expect(
      upsertRemoteDevice(devices, {device_id: 'desktop-2'}, {
        localDeviceId: 'android-local',
        snapshotActive: true,
      })
    ).toBe(devices);

    expect(
      removeRemoteDevice(devices, {device_id: 'desktop-1'}, {snapshotActive: true})
    ).toBe(devices);
  });

  it('resets snapshot lifecycle state so legacy fallback works on a new start', () => {
    const lifecycle = {snapshotActive: true};

    expect(resetDeviceSnapshotLifecycle(lifecycle)).toBe(false);
    expect(lifecycle.snapshotActive).toBe(false);

    expect(
      upsertRemoteDevice([], {device_id: 'desktop-after-restart'}, {
        localDeviceId: 'android-local',
        snapshotActive: lifecycle.snapshotActive,
      })
    ).toEqual([{device_id: 'desktop-after-restart'}]);
  });

  it('resets snapshot lifecycle and rejoins with stable Android metadata on reconnect', async () => {
    const socket = {emit: jest.fn()};
    const lifecycle = {current: true};
    const joinAndroidDevice = jest.fn(async () => undefined);
    const log = jest.fn();

    await expect(
      handleAndroidSocketReconnect({
        socket,
        snapshotLifecycle: lifecycle,
        joinAndroidDevice,
        log,
      })
    ).resolves.toBe(true);

    expect(lifecycle.current).toBe(false);
    expect(joinAndroidDevice).toHaveBeenCalledWith(socket);
  });

  it('resets snapshot lifecycle and rejoins with iOS metadata on reconnect', async () => {
    const socket = {emit: jest.fn()};
    const lifecycle = {current: true};
    const joinDevice = jest.fn(async () => undefined);
    const log = jest.fn();

    await expect(
      handleDeviceSocketReconnect({
        socket,
        snapshotLifecycle: lifecycle,
        platformOS: 'ios',
        joinDevice,
        log,
      })
    ).resolves.toBe(true);

    expect(lifecycle.current).toBe(false);
    expect(joinDevice).toHaveBeenCalledWith(socket, 'ios');
  });


  it('logs reconnect join failures without throwing unhandled rejections', async () => {
    const socket = {emit: jest.fn()};
    const lifecycle = {current: true};
    const error = new Error('join failed');
    const joinAndroidDevice = jest.fn(async () => {
      throw error;
    });
    const log = jest.fn();

    await expect(
      handleAndroidSocketReconnect({
        socket,
        snapshotLifecycle: lifecycle,
        joinAndroidDevice,
        log,
      })
    ).resolves.toBe(false);

    expect(lifecycle.current).toBe(false);
    expect(log).toHaveBeenCalledWith("Error rejoining socket after reconnect: ", error);
  });

  it('clears device rows when this device leaves the room', () => {
    expect(
      clearRemoteDevicesOnLocalDisconnect([
        {device_id: 'desktop-1'},
        {device_id: 'android-1'},
      ])
    ).toEqual([]);
  });

  it('allows service start when the offline detector is stale', () => {
    expect(
      shouldStartClipboardService({
        start: false,
        isOnline: false,
        socketConnected: true,
      })
    ).toBe(true);
  });

  it('allows service start when online even before the socket is connected', () => {
    expect(
      shouldStartClipboardService({
        start: false,
        isOnline: true,
        socketConnected: false,
      })
    ).toBe(true);
  });

  it('blocks service start when offline and the socket is disconnected', () => {
    expect(
      shouldStartClipboardService({
        start: false,
        isOnline: false,
        socketConnected: false,
      })
    ).toBe(false);
  });

  it('blocks duplicate service starts while already started', () => {
    expect(
      shouldStartClipboardService({
        start: true,
        isOnline: true,
        socketConnected: true,
      })
    ).toBe(false);
  });

  it('only schedules server status reset for explicit status checks', () => {
    expect(shouldScheduleServerStatusReset('true')).toBe(true);
    expect(shouldScheduleServerStatusReset('false')).toBe(true);
    expect(shouldScheduleServerStatusReset('null')).toBe(false);
    expect(shouldScheduleServerStatusReset(undefined)).toBe(false);
  });

  it('starts native service only after authenticated user sync config succeeds', async () => {
    const loadUser = jest.fn(async () => ({
      authenticated: true,
      syncConfig: {configured: true, token: 'sync-token-1'},
    }));
    const setStart = jest.fn();
    const startService = jest.fn();
    const resetSnapshotLifecycle = jest.fn();
    const snapshotLifecycle = {current: true};
    const log = jest.fn();

    await expect(
      startConfiguredClipboardService({
        loadUser,
        setStart,
        startService,
        resetSnapshotLifecycle,
        snapshotLifecycle,
        log,
      })
    ).resolves.toEqual({
      started: true,
      userResult: {
        authenticated: true,
        syncConfig: {configured: true, token: 'sync-token-1'},
      },
    });

    expect(resetSnapshotLifecycle).toHaveBeenCalledWith(snapshotLifecycle);
    expect(loadUser).toHaveBeenCalledTimes(1);
    expect(setStart).toHaveBeenCalledWith(true);
    expect(startService).toHaveBeenCalledTimes(1);
    expect(loadUser.mock.invocationCallOrder[0]).toBeLessThan(
      startService.mock.invocationCallOrder[0]
    );
    expect(log).toHaveBeenCalledWith('service started');
  });

  it('does not start native service when authenticated sync config is unavailable', async () => {
    const loadUser = jest.fn(async () => ({
      authenticated: true,
      syncConfig: {configured: false, reason: 'missing_sync_token'},
    }));
    const setStart = jest.fn();
    const startService = jest.fn();
    const log = jest.fn();

    await expect(
      startConfiguredClipboardService({
        loadUser,
        setStart,
        startService,
        log,
      })
    ).resolves.toEqual({
      started: false,
      reason: 'sync_config_unavailable',
      userResult: {
        authenticated: true,
        syncConfig: {configured: false, reason: 'missing_sync_token'},
      },
    });

    expect(setStart).not.toHaveBeenCalled();
    expect(startService).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(
      'service start skipped: native sync config unavailable'
    );
  });

  it('keeps native service start failures graceful and leaves UI stopped', async () => {
    const error = new Error('foreground service rejected');
    const loadUser = jest.fn(async () => ({
      authenticated: true,
      syncConfig: {configured: true, token: 'sync-token-1'},
    }));
    const setStart = jest.fn();
    const startService = jest.fn(() => {
      throw error;
    });
    const log = jest.fn();

    await expect(
      startConfiguredClipboardService({
        loadUser,
        setStart,
        startService,
        log,
      })
    ).resolves.toEqual({
      started: false,
      reason: 'service_start_failed',
      error,
      userResult: {
        authenticated: true,
        syncConfig: {configured: true, token: 'sync-token-1'},
      },
    });

    expect(setStart).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith('service start failed:', error);
  });

  it('guards socket async handlers so callback failures do not reject', async () => {
    const error = new Error('socket handler failed');
    const log = jest.fn();

    await expect(
      runSocketAsyncHandler(
        'devices snapshot',
        async () => {
          throw error;
        },
        log
      )
    ).resolves.toBe(false);

    expect(log).toHaveBeenCalledWith('Socket handler failed: devices snapshot', error);
  });

  it('keeps stop-service cleanup local even when socket or native calls fail', () => {
    const emitError = new Error('emit failed');
    const closeError = new Error('close failed');
    const nativeError = new Error('native stop failed');
    const snapshotLifecycle = {current: true};
    const setRemoteDevices = jest.fn();
    const setStart = jest.fn();
    const setNativeClipboardStatus = jest.fn();
    const log = jest.fn();

    const result = stopConfiguredClipboardService({
      socket: {
        emit: jest.fn(() => {
          throw emitError;
        }),
        close: jest.fn(() => {
          throw closeError;
        }),
      },
      snapshotLifecycle,
      setRemoteDevices,
      setStart,
      setNativeClipboardStatus,
      stopService: jest.fn(() => {
        throw nativeError;
      }),
      log,
    });

    expect(result).toEqual({stopped: false});
    expect(snapshotLifecycle.current).toBe(false);
    expect(setRemoteDevices).toHaveBeenCalledWith(clearRemoteDevicesOnLocalDisconnect);
    expect(setStart).toHaveBeenCalledWith(false);
    expect(setNativeClipboardStatus.mock.calls[0][0]({configured: true})).toEqual({
      configured: true,
      syncEnabled: false,
    });
    expect(log).toHaveBeenCalledWith('socket disconnect emit failed:', emitError);
    expect(log).toHaveBeenCalledWith('socket close failed:', closeError);
    expect(log).toHaveBeenCalledWith('native service stop failed:', nativeError);
  });

  it('logs AsyncStorage setItem failures without rejecting status updates', async () => {
    const error = new Error('storage failed');
    const log = jest.fn();

    await expect(
      setStorageItemGracefully({
        storage: {
          setItem: jest.fn(async () => {
            throw error;
          }),
        },
        key: 'serverStatus',
        value: 'false',
        log,
      })
    ).resolves.toBe(false);

    expect(log).toHaveBeenCalledWith('AsyncStorage setItem failed:', error);
  });

  it('does not hydrate user or configure native sync when /api/user is not authenticated', async () => {
    const response = {
      ok: false,
      status: 401,
      json: jest.fn(async () => ({message: 'unauthenticated'})),
    };
    const fetchImpl = jest.fn(async () => response);
    const setUser = jest.fn();
    const storage = {setItem: jest.fn()};
    const getDeviceId = jest.fn(async () => 'android-stable-id');
    const configureSync = jest.fn();
    const localDeviceIdRef = {current: null};

    await expect(
      loadAuthenticatedUser({
        userUrl: 'https://api.clipsync.test/api/user',
        fetchImpl,
        setUser,
        storage,
        getDeviceId,
        configureSync,
        localDeviceIdRef,
        clipsync: {},
        serverUrl: 'https://api.clipsync.test',
      })
    ).resolves.toEqual({
      authenticated: false,
      reason: 'user_request_failed',
      status: 401,
    });

    expect(fetchImpl).toHaveBeenCalledWith('https://api.clipsync.test/api/user', {
      method: 'GET',
      credentials: 'include',
    });
    expect(response.json).not.toHaveBeenCalled();
    expect(setUser).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(getDeviceId).not.toHaveBeenCalled();
    expect(configureSync).not.toHaveBeenCalled();
    expect(localDeviceIdRef.current).toBeNull();
  });

  it('returns unauthenticated when /api/user JSON parsing fails', async () => {
    const error = new Error('invalid user json');
    const log = jest.fn();

    await expect(
      loadAuthenticatedUser({
        userUrl: 'https://api.clipsync.test/api/user',
        fetchImpl: jest.fn(async () => ({
          ok: true,
          status: 200,
          json: jest.fn(async () => {
            throw error;
          }),
        })),
        setUser: jest.fn(),
        storage: {setItem: jest.fn()},
        getDeviceId: jest.fn(),
        configureSync: jest.fn(),
        localDeviceIdRef: {current: null},
        log,
      })
    ).resolves.toEqual({
      authenticated: false,
      reason: 'user_load_failed',
      error,
    });

    expect(log).toHaveBeenCalledWith('Authenticated user load failed:', error);
  });

  it('hydrates authenticated user data and configures native sync after /api/user succeeds', async () => {
    const userPayload = {
      _id: 'user-1',
      name: 'Clip User',
      email: 'clip@example.com',
    };
    const response = {
      ok: true,
      status: 200,
      json: jest.fn(async () => userPayload),
    };
    const fetchImpl = jest.fn(async () => response);
    const setUser = jest.fn();
    const storage = {setItem: jest.fn(async () => undefined)};
    const getDeviceId = jest.fn(async () => 'android-stable-id');
    const configureSync = jest.fn(async () => ({configured: true, token: 'sync-token'}));
    const localDeviceIdRef = {current: null};
    const log = jest.fn();

    await expect(
      loadAuthenticatedUser({
        userUrl: 'https://api.clipsync.test/api/user',
        fetchImpl,
        setUser,
        storage,
        getDeviceId,
        configureSync,
        localDeviceIdRef,
        clipsync: {configureSync: jest.fn()},
        serverUrl: 'https://api.clipsync.test',
        log,
      })
    ).resolves.toEqual({
      authenticated: true,
      data: userPayload,
      syncConfig: {configured: true, token: 'sync-token'},
    });

    expect(response.json).toHaveBeenCalledTimes(1);
    expect(setUser).toHaveBeenCalledTimes(1);
    expect(setUser.mock.calls[0][0]({theme: 'dark'})).toEqual({
      theme: 'dark',
      id: 'user-1',
      name: 'Clip User',
      email: 'clip@example.com',
      hasInfo: true,
    });
    expect(storage.setItem).toHaveBeenNthCalledWith(1, 'id', 'user-1');
    expect(storage.setItem).toHaveBeenNthCalledWith(2, 'name', 'Clip User');
    expect(storage.setItem).toHaveBeenNthCalledWith(3, 'email', 'clip@example.com');
    expect(getDeviceId).toHaveBeenCalledTimes(1);
    expect(localDeviceIdRef.current).toBe('android-stable-id');
    expect(configureSync).toHaveBeenCalledWith({
      clipsync: expect.objectContaining({configureSync: expect.any(Function)}),
      serverUrl: 'https://api.clipsync.test',
      deviceId: 'android-stable-id',
    });
    expect(log).toHaveBeenCalledWith('clipboard.js user data added!');
  });

  it('runs the server status reset effect only when serverStatus changes', () => {
    const source = fs.readFileSync(
      path.join(__dirname, '../screens/clipboard.js'),
      'utf8'
    );

    expect(source).toContain('}, [serverStatus]);');
  });
});
