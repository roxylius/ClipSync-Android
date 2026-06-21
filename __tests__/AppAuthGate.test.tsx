/**
 * @format
 */

import 'react-native';
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import renderer, {act} from 'react-test-renderer';

const mockRenderedScreens: string[] = [];

jest.mock('../screens/clipboard', () => {
  const React = require('react');

  return function MockClipboard() {
    mockRenderedScreens.push('home');
    return React.createElement('HomeScreen');
  };
});

jest.mock('../screens/signup', () => {
  const React = require('react');

  return function MockSignup() {
    mockRenderedScreens.push('signup');
    return React.createElement('SignupScreen');
  };
});

jest.mock('@react-navigation/native-stack', () => {
  const React = require('react');

  return {
    createNativeStackNavigator: () => ({
      Navigator: ({children}: {children: React.ReactNode}) => {
        const screens = React.Children.toArray(children).filter(Boolean);
        return screens[0] || null;
      },
      Screen: ({component: Component}: {component: React.ComponentType}) =>
        Component ? React.createElement(Component) : null,
    }),
  };
});

describe('App auth gate', () => {
  beforeEach(() => {
    mockRenderedScreens.length = 0;
    jest.clearAllMocks();
  });

  it('waits for AsyncStorage before rendering the authenticated home route', async () => {
    let resolveGetItem: (value: string | null) => void = () => {};
    (AsyncStorage.getItem as jest.Mock).mockImplementation(
      () =>
        new Promise<string | null>((resolve) => {
          resolveGetItem = resolve;
        })
    );

    const App = require('../App').default;

    await act(async () => {
      renderer.create(<App />);
    });

    expect(mockRenderedScreens).not.toContain('home');

    await act(async () => {
      resolveGetItem(null);
      await Promise.resolve();
    });

    expect(mockRenderedScreens).toContain('signup');
  });

  it('falls back to signup when the saved auth lookup fails', async () => {
    (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(
      new Error('storage unavailable')
    );
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});

    const App = require('../App').default;

    await act(async () => {
      renderer.create(<App />);
      await Promise.resolve();
    });

    expect(mockRenderedScreens).toContain('signup');
    expect(log).toHaveBeenCalledWith(
      'Unable to read saved login state:',
      expect.any(Error)
    );

    log.mockRestore();
  });
});
