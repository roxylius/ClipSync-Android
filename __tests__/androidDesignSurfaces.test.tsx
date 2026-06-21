/**
 * @format
 */

import 'react-native';
import React from 'react';
import {Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import renderer, {act} from 'react-test-renderer';
import {TamaguiProvider, Theme} from 'tamagui';

import Login from '../screens/login';
import Signup from '../screens/signup';
import Settings from '../screens/settings';
import tamaguiConfig from '../tamagui.config';

jest.mock('../clipboardModule', () => {
  const mockClipboardModule = {
    getKeyboardStatus: jest.fn((success) =>
      success({enabled: true, selected: true, syncEnabled: true}),
    ),
    openKeyboardSettings: jest.fn(),
    showKeyboardPicker: jest.fn(),
  };

  return {
    __esModule: true,
    default: mockClipboardModule,
    ...mockClipboardModule,
  };
});

jest.mock('react-native-offline', () => ({
  useIsConnected: () => true,
}));

const navigation = {
  navigate: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
};

const withProviders = (children: React.ReactNode) => (
  <TamaguiProvider config={tamaguiConfig} defaultTheme="dark">
    <Theme name="dark">{children}</Theme>
  </TamaguiProvider>
);

const collectText = (node: any): string[] => {
  if (!node) {
    return [];
  }

  if (typeof node === 'string') {
    return [node];
  }

  if (Array.isArray(node)) {
    return node.flatMap(collectText);
  }

  return collectText(node.children);
};

describe('Android design surfaces', () => {
  const originalPlatformOS = Platform.OS;

  beforeEach(() => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'android',
    });
    jest.clearAllMocks();
    AsyncStorage.clear();
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: originalPlatformOS,
    });
  });

  it('renders the refined auth shell copy on signup and login', async () => {
    let signupTree: renderer.ReactTestRenderer | null = null;
    let loginTree: renderer.ReactTestRenderer | null = null;

    await act(async () => {
      signupTree = renderer.create(withProviders(<Signup navigation={navigation} />));
      loginTree = renderer.create(withProviders(<Login navigation={navigation} />));
    });

    const signupText = collectText(signupTree?.toJSON()).join(' ');
    const loginText = collectText(loginTree?.toJSON()).join(' ');

    await act(async () => {
      signupTree?.unmount();
      loginTree?.unmount();
    });

    expect(signupText).toContain('ClipSync Orbit');
    expect(signupText).toContain('Create secure account');
    expect(signupText).toContain('Secure clipboard relay');
    expect(loginText).toContain('Welcome back');
    expect(loginText).toContain('Resume your private sync lane');
  });

  it('renders settings as Android-style grouped rows', async () => {
    await AsyncStorage.setItem('name', 'RuntimeE2E');
    await AsyncStorage.setItem('email', 'runtime-e2e@example.com');

    let settingsTree: renderer.ReactTestRenderer | null = null;

    await act(async () => {
      settingsTree = renderer.create(
        withProviders(<Settings navigation={navigation} route={{name: 'settings'}} />),
      );
    });

    const settingsText = collectText(settingsTree?.toJSON()).join(' ');

    await act(async () => {
      settingsTree?.unmount();
    });

    expect(settingsText).toContain('Settings');
    expect(settingsText).toContain('Account');
    expect(settingsText).toContain('Keyboard');
    expect(settingsText).toContain('ClipSync keyboard');
    expect(settingsText).toContain('Active input method');
    expect(settingsText).toContain('Background sync');
    expect(settingsText).toContain('Running');
    expect(settingsText).toContain('Logout');
    expect(settingsText).toContain('Exit app');
  });
});
