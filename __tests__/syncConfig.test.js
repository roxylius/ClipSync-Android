import { configureNativeSync } from '../socket/syncConfig';

describe('syncConfig', () => {
  beforeEach(() => {
    global.fetch = jest.fn();
  });

  afterEach(() => {
    delete global.fetch;
  });

  it('fetches a sync token with the authenticated session and configures native sync', async () => {
    const clipsync = { configureSync: jest.fn() };
    global.fetch.mockResolvedValue({
      ok: true,
      json: jest.fn(async () => ({ token: 'sync-token-1' })),
    });

    await expect(
      configureNativeSync({
        clipsync,
        serverUrl: 'https://api.clipsync.test',
        deviceId: 'android-device-1',
      })
    ).resolves.toEqual({
      configured: true,
      token: 'sync-token-1',
    });

    expect(global.fetch).toHaveBeenCalledWith('https://api.clipsync.test/api/sync/token', {
      method: 'GET',
      credentials: 'include',
    });
    expect(clipsync.configureSync).toHaveBeenCalledWith(
      'https://api.clipsync.test',
      'android-device-1',
      'sync-token-1'
    );
  });

  it('does not configure native sync when required inputs or native method are missing', async () => {
    await expect(
      configureNativeSync({
        clipsync: {},
        serverUrl: 'https://api.clipsync.test',
        deviceId: 'android-device-1',
      })
    ).resolves.toEqual({
      configured: false,
      reason: 'native_config_unavailable',
    });

    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('returns an unavailable config when token JSON parsing fails', async () => {
    const error = new Error('invalid json');
    const log = jest.fn();
    global.fetch.mockResolvedValue({
      ok: true,
      json: jest.fn(async () => {
        throw error;
      }),
    });

    await expect(
      configureNativeSync({
        clipsync: { configureSync: jest.fn() },
        serverUrl: 'https://api.clipsync.test',
        deviceId: 'android-device-1',
        log,
      })
    ).resolves.toEqual({
      configured: false,
      reason: 'sync_config_failed',
      error,
    });

    expect(log).toHaveBeenCalledWith('Native sync configuration failed:', error);
  });

  it('does not throw when the native configureSync call fails', async () => {
    const error = new Error('native bridge failed');
    const log = jest.fn();
    const clipsync = {
      configureSync: jest.fn(() => {
        throw error;
      }),
    };
    global.fetch.mockResolvedValue({
      ok: true,
      json: jest.fn(async () => ({ token: 'sync-token-1' })),
    });

    await expect(
      configureNativeSync({
        clipsync,
        serverUrl: 'https://api.clipsync.test',
        deviceId: 'android-device-1',
        log,
      })
    ).resolves.toEqual({
      configured: false,
      reason: 'native_config_failed',
      error,
    });

    expect(clipsync.configureSync).toHaveBeenCalledWith(
      'https://api.clipsync.test',
      'android-device-1',
      'sync-token-1'
    );
    expect(log).toHaveBeenCalledWith('Native sync bridge call failed:', error);
  });
});
