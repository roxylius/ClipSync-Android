describe('status bar platform helpers', () => {
  const loadHelper = (platformOS, setBackgroundColor = jest.fn()) => {
    jest.resetModules();
    jest.doMock('react-native', () => ({
      Platform: { OS: platformOS },
      StatusBar: { setBackgroundColor },
    }));

    return {
      setBackgroundColor,
      ...require('../utils/statusBar'),
    };
  };

  afterEach(() => {
    jest.dontMock('react-native');
    jest.resetModules();
  });

  it('does not call the Android-only status bar background API on iOS', () => {
    const { setAndroidStatusBarColor, setBackgroundColor } = loadHelper('ios');

    expect(setAndroidStatusBarColor('black')).toBe(false);
    expect(setBackgroundColor).not.toHaveBeenCalled();
  });

  it('sets the status bar background on Android', () => {
    const { setAndroidStatusBarColor, setBackgroundColor } = loadHelper('android');

    expect(setAndroidStatusBarColor('black')).toBe(true);
    expect(setBackgroundColor).toHaveBeenCalledWith('black');
  });
});
