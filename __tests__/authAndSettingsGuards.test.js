import {
  submitLoginRequest,
} from '../screens/login';
import {
  submitSignupRequest,
} from '../screens/signup';
import {
  callNativeClipsyncAction,
  loadSettingsUserInfo,
  logoutFromSettings,
} from '../screens/settings';

describe('auth and settings runtime guards', () => {
  it('keeps login JSON parse failures graceful and non-authenticated', async () => {
    const error = new Error('invalid json');
    const setAuth = jest.fn();
    const log = jest.fn();

    await expect(
      submitLoginRequest({
        email: 'clip@example.com',
        password: 'secret',
        fetchImpl: jest.fn(async () => ({
          status: 200,
          json: jest.fn(async () => {
            throw error;
          }),
        })),
        setAuth,
        log,
      })
    ).resolves.toEqual({
      ok: false,
      reason: 'invalid_json',
      error,
    });

    expect(setAuth).toHaveBeenCalledWith({
      statusCode: '0',
      message: 'Login failed. Please try again.',
    });
    expect(log).toHaveBeenCalledWith('Login response parse failed:', error);
  });

  it('keeps signup fetch failures graceful and non-authenticated', async () => {
    const error = new Error('network failed');
    const setAuth = jest.fn();
    const log = jest.fn();

    await expect(
      submitSignupRequest({
        name: 'Clip User',
        email: 'clip@example.com',
        password: 'secret',
        fetchImpl: jest.fn(async () => {
          throw error;
        }),
        setAuth,
        log,
      })
    ).resolves.toEqual({
      ok: false,
      reason: 'request_failed',
      error,
    });

    expect(setAuth).toHaveBeenCalledWith({
      statusCode: '0',
      message: 'Signup failed. Please try again.',
    });
    expect(log).toHaveBeenCalledWith('Signup request failed:', error);
  });

  it('keeps settings profile storage failures graceful', async () => {
    const error = new Error('storage unavailable');
    const setUsername = jest.fn();
    const setEmail = jest.fn();
    const log = jest.fn();

    await expect(
      loadSettingsUserInfo({
        userUrl: 'https://api.clipsync.test/api/user',
        storage: {
          getItem: jest.fn(async () => {
            throw error;
          }),
        },
        fetchImpl: jest.fn(),
        setUsername,
        setEmail,
        log,
      })
    ).resolves.toEqual({
      loaded: false,
      reason: 'settings_user_load_failed',
      error,
    });

    expect(setUsername).not.toHaveBeenCalled();
    expect(setEmail).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith('Settings user load failed:', error);
  });

  it('keeps settings logout failures graceful after local cleanup errors', async () => {
    const removeError = new Error('remove failed');
    const clearError = new Error('clear failed');
    const fetchError = new Error('logout request failed');
    const setAuth = jest.fn();
    const log = jest.fn();

    await expect(
      logoutFromSettings({
        logoutUrl: 'https://api.clipsync.test/api/logout',
        storage: {
          removeItem: jest.fn(async () => {
            throw removeError;
          }),
          clear: jest.fn(async () => {
            throw clearError;
          }),
        },
        fetchImpl: jest.fn(async () => {
          throw fetchError;
        }),
        setAuth,
        log,
      })
    ).resolves.toEqual({
      loggedOut: false,
      reason: 'logout_failed',
      error: fetchError,
    });

    expect(setAuth).toHaveBeenCalledWith({
      statusCode: '0',
      message: 'Logout failed. Please try again.',
    });
    expect(log).toHaveBeenCalledWith('Logout local storage cleanup failed:', removeError);
    expect(log).toHaveBeenCalledWith('Logout local storage cleanup failed:', clearError);
    expect(log).toHaveBeenCalledWith('Settings logout failed:', fetchError);
  });

  it('guards native settings bridge calls', () => {
    const error = new Error('native bridge failed');
    const log = jest.fn();

    expect(
      callNativeClipsyncAction({
        label: 'open keyboard settings',
        action: () => {
          throw error;
        },
        log,
      })
    ).toBe(false);

    expect(log).toHaveBeenCalledWith('open keyboard settings failed:', error);
  });
});
