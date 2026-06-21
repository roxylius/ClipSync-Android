import { Platform, StatusBar } from 'react-native';

const setAndroidStatusBarColor = (color) => {
  if (Platform.OS !== 'android') {
    return false;
  }

  StatusBar.setBackgroundColor(color);
  return true;
};

export { setAndroidStatusBarColor };
