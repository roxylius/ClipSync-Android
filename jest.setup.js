jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock')
);

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const {View} = require('react-native');

  return {
    SafeAreaProvider: ({children}) => React.createElement(React.Fragment, null, children),
    SafeAreaView: ({children, ...props}) => React.createElement(View, props, children),
    useSafeAreaInsets: () => ({top: 0, right: 0, bottom: 0, left: 0}),
  };
});

jest.mock(
  'react-native/Libraries/Utilities/BackHandler',
  () => require('react-native/Libraries/Utilities/__mocks__/BackHandler')
);

jest.mock(
  'react-native/Libraries/Utilities/BackHandler.android',
  () => require('react-native/Libraries/Utilities/__mocks__/BackHandler')
);

jest.mock('@react-navigation/native', () => {
  const React = require('react');

  return {
    NavigationContainer: ({children}) => React.createElement(React.Fragment, null, children),
  };
});

jest.mock('@react-navigation/native-stack', () => {
  const React = require('react');

  return {
    createNativeStackNavigator: () => ({
      Navigator: ({children}) => {
        const screens = React.Children.toArray(children).filter(Boolean);
        return screens[0] || null;
      },
      Screen: () => null,
    }),
  };
});

jest.mock('react-native-really-awesome-button', () => {
  const React = require('react');
  const {Text, TouchableOpacity} = require('react-native');

  return {
    ThemedButton: ({children, onPress}) =>
      React.createElement(
        TouchableOpacity,
        {onPress},
        React.createElement(Text, null, children)
    ),
  };
});

jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const {Text} = require('react-native');

  return {
    FontAwesome: ({name}) => React.createElement(Text, null, name),
  };
});

jest.mock('expo-clipboard', () => ({
  addClipboardListener: jest.fn(() => ({remove: jest.fn()})),
  getStringAsync: jest.fn(async () => ''),
  setStringAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-notifications', () => ({
  requestPermissionsAsync: jest.fn(async () => ({status: 'granted'})),
}));
