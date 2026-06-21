import { Platform } from 'react-native';

const getGlobalString = (name) => {
  if (typeof globalThis === 'undefined') {
    return undefined;
  }

  const value = globalThis[name];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
};

const RUNTIME_TARGETS = Object.freeze({
  EMULATOR: 'emulator',
  DEVICE: 'device',
  STAGING: 'staging',
  PRODUCTION: 'production',
});

const getDefaultEmulatorServerUrl = () =>
  Platform.OS === 'ios' ? 'http://localhost:3010' : 'http://10.0.2.2:3010';

const DEFAULT_SERVER_URLS = Object.freeze({
  [RUNTIME_TARGETS.EMULATOR]: getDefaultEmulatorServerUrl(),
  [RUNTIME_TARGETS.STAGING]: 'https://staging-api.clipsync.example.com',
  [RUNTIME_TARGETS.PRODUCTION]: 'https://api.clipsync.example.com',
});

const SERVER_URLS = Object.freeze({
  [RUNTIME_TARGETS.EMULATOR]: DEFAULT_SERVER_URLS[RUNTIME_TARGETS.EMULATOR],
  [RUNTIME_TARGETS.DEVICE]:
    getGlobalString('__CLIPSYNC_DEVICE_SERVER_URL__') ||
    DEFAULT_SERVER_URLS[RUNTIME_TARGETS.EMULATOR],
  [RUNTIME_TARGETS.STAGING]:
    getGlobalString('__CLIPSYNC_STAGING_SERVER_URL__') ||
    DEFAULT_SERVER_URLS[RUNTIME_TARGETS.STAGING],
  [RUNTIME_TARGETS.PRODUCTION]:
    getGlobalString('__CLIPSYNC_PRODUCTION_SERVER_URL__') ||
    DEFAULT_SERVER_URLS[RUNTIME_TARGETS.PRODUCTION],
});

const DEFAULT_RUNTIME_TARGET =
  typeof __DEV__ !== 'undefined' && __DEV__
    ? RUNTIME_TARGETS.EMULATOR
    : RUNTIME_TARGETS.PRODUCTION;

const getRuntimeTarget = () => {
  const target = getGlobalString('__CLIPSYNC_RUNTIME_TARGET__');

  if (Object.values(RUNTIME_TARGETS).includes(target)) {
    return target;
  }

  return DEFAULT_RUNTIME_TARGET;
};

const RUNTIME_TARGET = getRuntimeTarget();
const SERVER_URL = getGlobalString('__CLIPSYNC_SERVER_URL__') || SERVER_URLS[RUNTIME_TARGET];

export {
  DEFAULT_SERVER_URLS,
  RUNTIME_TARGET,
  RUNTIME_TARGETS,
  SERVER_URL,
  SERVER_URLS,
  getRuntimeTarget,
};
