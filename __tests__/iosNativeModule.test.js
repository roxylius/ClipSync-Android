const fs = require('fs');
const path = require('path');

const readSource = (relativePath) =>
  fs.readFileSync(path.join(__dirname, '..', relativePath), 'utf8');

describe('iOS native ClipSync bridge', () => {
  it('exports the Clipsync native module expected by clipboardModule.js', () => {
    const source = readSource('ios/ClipSync/Clipsync.m');

    expect(source).toContain('RCT_EXPORT_MODULE(Clipsync)');
    expect(source).toContain('RCT_EXPORT_METHOD(configureSync');
    expect(source).toContain('RCT_EXPORT_METHOD(startService)');
    expect(source).toContain('RCT_EXPORT_METHOD(stopService)');
    expect(source).toContain('RCT_EXPORT_METHOD(getKeyboardStatus');
  });

  it('reports honest iOS active-sync capability instead of Android background IME support', () => {
    const source = readSource('ios/ClipSync/Clipsync.m');

    expect(source).toContain('@"platform": @"ios"');
    expect(source).toContain('@"backgroundCapable": @NO');
    expect(source).toContain('@"nativeMode": @"ios-active"');
    expect(source).toContain('iOS supports foreground and user-initiated clipboard sync');
  });

  it('stores sync config separately in iOS defaults and gates service enabled state on config', () => {
    const source = readSource('ios/ClipSync/Clipsync.m');

    expect(source).toContain('clipsync.ios.serverUrl');
    expect(source).toContain('clipsync.ios.deviceId');
    expect(source).toContain('clipsync.ios.syncToken');
    expect(source).toContain('clipsync.ios.syncEnabled');
    expect(source).toMatch(/if \(!\[self isConfigured\]\) \{[\s\S]*return;[\s\S]*\}/);
  });

  it('is registered in the ClipSync app target sources', () => {
    const project = readSource('ios/ClipSync.xcodeproj/project.pbxproj');

    expect(project).toContain('Clipsync.h');
    expect(project).toContain('Clipsync.m');
    expect(project).toContain('Clipsync.m in Sources');
  });

  it('keeps the Xcode Yoga compatibility fix in the CocoaPods post-install step', () => {
    const podfile = readSource('ios/Podfile');

    expect(podfile).toContain("target.name == 'Yoga'");
    expect(podfile).toContain('-Wno-error=deprecated-literal-operator');
  });

  it('keeps iOS Flipper opt-in so simulator builds avoid incompatible debug pods by default', () => {
    const podfile = readSource('ios/Podfile');

    expect(podfile).toContain("ENV['ENABLE_FLIPPER'] == \"1\"");
    expect(podfile).toContain('FlipperConfiguration.enabled : FlipperConfiguration.disabled');
  });

  it('keeps generated iOS pod deployment targets aligned with the app minimum', () => {
    const podfile = readSource('ios/Podfile');

    expect(podfile).toContain("minimum_ios_deployment_target = Gem::Version.new('13.0')");
    expect(podfile).toContain("configuration.build_settings['IPHONEOS_DEPLOYMENT_TARGET']");
  });

  it('does not declare unused empty iOS location permission text', () => {
    const plist = readSource('ios/ClipSync/Info.plist');

    expect(plist).not.toContain('NSLocationWhenInUseUsageDescription');
  });
});
