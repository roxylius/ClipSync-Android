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
});
