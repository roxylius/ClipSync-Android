module.exports = {
  preset: 'react-native',
  setupFiles: ['<rootDir>/jest.setup.js'],
  moduleNameMapper: {
    '\\.(bmp|gif|jpg|jpeg|png|svg|webp)$': '<rootDir>/__mocks__/fileMock.js',
  },
};
