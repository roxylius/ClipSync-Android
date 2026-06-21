const fs = require('fs');
const path = require('path');

describe('metro.config', () => {
  it('resolves dependencies through the real node_modules path for worktree QA', () => {
    const config = require('../metro.config');
    const realNodeModules = fs.realpathSync(path.join(__dirname, '..', 'node_modules'));

    expect(config.resolver.nodeModulesPaths).toContain(realNodeModules);
    expect(config.resolver.unstable_enableSymlinks).toBe(true);
    expect(config.watchFolders).toContain(realNodeModules);
  });
});
