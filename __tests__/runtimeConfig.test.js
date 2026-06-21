describe('runtimeConfig', () => {
  const originalDev = global.__DEV__;
  const originalRuntimeTarget = global.__CLIPSYNC_RUNTIME_TARGET__;
  const originalServerUrl = global.__CLIPSYNC_SERVER_URL__;
  const originalDeviceServerUrl = global.__CLIPSYNC_DEVICE_SERVER_URL__;
  const originalStagingServerUrl = global.__CLIPSYNC_STAGING_SERVER_URL__;
  const originalProductionServerUrl = global.__CLIPSYNC_PRODUCTION_SERVER_URL__;

  const loadConfig = () => {
    jest.resetModules();
    return require('../config/runtimeConfig');
  };

  const loadConfigForPlatform = (platformOS) => {
    jest.resetModules();
    jest.doMock('react-native', () => ({
      Platform: { OS: platformOS },
    }));

    return require('../config/runtimeConfig');
  };

  afterEach(() => {
    jest.dontMock('react-native');
    global.__DEV__ = originalDev;

    if (originalRuntimeTarget === undefined) {
      delete global.__CLIPSYNC_RUNTIME_TARGET__;
    } else {
      global.__CLIPSYNC_RUNTIME_TARGET__ = originalRuntimeTarget;
    }

    if (originalServerUrl === undefined) {
      delete global.__CLIPSYNC_SERVER_URL__;
    } else {
      global.__CLIPSYNC_SERVER_URL__ = originalServerUrl;
    }

    if (originalDeviceServerUrl === undefined) {
      delete global.__CLIPSYNC_DEVICE_SERVER_URL__;
    } else {
      global.__CLIPSYNC_DEVICE_SERVER_URL__ = originalDeviceServerUrl;
    }

    if (originalStagingServerUrl === undefined) {
      delete global.__CLIPSYNC_STAGING_SERVER_URL__;
    } else {
      global.__CLIPSYNC_STAGING_SERVER_URL__ = originalStagingServerUrl;
    }

    if (originalProductionServerUrl === undefined) {
      delete global.__CLIPSYNC_PRODUCTION_SERVER_URL__;
    } else {
      global.__CLIPSYNC_PRODUCTION_SERVER_URL__ = originalProductionServerUrl;
    }

    jest.resetModules();
  });

  it('uses the emulator backend URL by default in dev builds', () => {
    global.__DEV__ = true;

    const { RUNTIME_TARGET, RUNTIME_TARGETS, SERVER_URL } = loadConfigForPlatform('android');

    expect(RUNTIME_TARGET).toBe(RUNTIME_TARGETS.EMULATOR);
    expect(SERVER_URL).toBe('http://10.0.2.2:3010');
  });

  it('uses localhost for iOS simulator dev builds', () => {
    global.__DEV__ = true;

    const { RUNTIME_TARGET, RUNTIME_TARGETS, SERVER_URL } = loadConfigForPlatform('ios');

    expect(RUNTIME_TARGET).toBe(RUNTIME_TARGETS.EMULATOR);
    expect(SERVER_URL).toBe('http://localhost:3010');
  });

  it('keeps the physical device runtime target configurable without a stale LAN IP', () => {
    global.__DEV__ = true;
    global.__CLIPSYNC_RUNTIME_TARGET__ = 'device';
    global.__CLIPSYNC_DEVICE_SERVER_URL__ = 'https://device-tunnel.trycloudflare.com';

    const { RUNTIME_TARGET, RUNTIME_TARGETS, SERVER_URL, SERVER_URLS } = loadConfig();

    expect(RUNTIME_TARGET).toBe(RUNTIME_TARGETS.DEVICE);
    expect(SERVER_URL).toBe(SERVER_URLS.device);
    expect(SERVER_URL).toBe('https://device-tunnel.trycloudflare.com');
    expect(Object.values(SERVER_URLS)).not.toContain('http://192.168.29.50:3010');
  });

  it('supports an explicit backend URL override', () => {
    global.__DEV__ = true;
    global.__CLIPSYNC_SERVER_URL__ = 'https://runtime-override.trycloudflare.com';

    const { SERVER_URL } = loadConfig();

    expect(SERVER_URL).toBe('https://runtime-override.trycloudflare.com');
  });

  it('supports a staging backend URL target for deployed test backends', () => {
    global.__DEV__ = true;
    global.__CLIPSYNC_RUNTIME_TARGET__ = 'staging';
    global.__CLIPSYNC_STAGING_SERVER_URL__ = 'https://staging-api.clipsync.example.com';

    const { RUNTIME_TARGET, RUNTIME_TARGETS, SERVER_URL, SERVER_URLS } = loadConfig();

    expect(RUNTIME_TARGET).toBe(RUNTIME_TARGETS.STAGING);
    expect(SERVER_URL).toBe(SERVER_URLS.staging);
    expect(SERVER_URL).toBe('https://staging-api.clipsync.example.com');
  });

  it('uses the production backend URL by default outside dev builds', () => {
    global.__DEV__ = false;

    const { RUNTIME_TARGET, RUNTIME_TARGETS, SERVER_URL, SERVER_URLS } = loadConfig();

    expect(RUNTIME_TARGET).toBe(RUNTIME_TARGETS.PRODUCTION);
    expect(SERVER_URL).toBe(SERVER_URLS.production);
  });
});
