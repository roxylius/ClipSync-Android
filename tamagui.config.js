const {configWithoutAnimations} = require('@tamagui/config');
const {createTamagui} = require('tamagui');

const appConfig = createTamagui({
  ...configWithoutAnimations,
  themes: {
    ...configWithoutAnimations.themes,
    dark: {
      ...configWithoutAnimations.themes.dark,
      background: '#071017',
      backgroundStrong: '#0b1720',
      backgroundHover: '#112332',
      backgroundPress: '#162c3c',
      color: '#effbf7',
      colorMuted: '#99b8bd',
      borderColor: '#244253',
      borderColorFocus: '#37f2d2',
      placeholderColor: '#6f8b96',
      accentColor: '#37f2d2',
      accentBackground: '#37f2d2',
    },
  },
});

module.exports = appConfig;
