const fs = require('fs');
const path = require('path');

const readNativeSource = (relativePath) =>
  fs.readFileSync(path.join(__dirname, '..', relativePath), 'utf8');

describe('native clipboard privacy policy', () => {
  it('does not persist raw clipboard content for duplicate suppression', () => {
    const syncState = readNativeSource(
      'android/app/src/main/java/com/clipsync/ClipsyncSyncState.java'
    );
    const dispatcher = readNativeSource(
      'android/app/src/main/java/com/clipsync/ClipsyncClipboardDispatcher.java'
    );

    expect(syncState).toContain('MessageDigest.getInstance("SHA-256")');
    expect(syncState).toContain('setLastClipboardFingerprint');
    expect(syncState).not.toContain('putString(KEY_LAST_CLIPBOARD, content)');
    expect(dispatcher).toContain('setLastClipboardFingerprint');
    expect(dispatcher).not.toContain('setLastClipboard(appContext, content)');
  });

  it('pokes the native service after sync config changes while sync is enabled', () => {
    const moduleSource = readNativeSource(
      'android/app/src/main/java/com/clipsync/ClipsyncModule.java'
    );

    expect(moduleSource).toContain('private void startClipsyncService()');
    expect(moduleSource).toMatch(
      /public void configureSync[\s\S]*ClipsyncSyncState\.setSyncConfig[\s\S]*if \(ClipsyncSyncState\.isSyncEnabled\(reactContext\)\) \{[\s\S]*startClipsyncService\(\);[\s\S]*\}/
    );
  });

  it('keeps native socket state guarded and the foreground notification quiet', () => {
    const socketManager = readNativeSource(
      'android/app/src/main/java/com/clipsync/ClipsyncNativeSocketManager.java'
    );
    const serviceSource = readNativeSource(
      'android/app/src/main/java/com/clipsync/ClipsyncService.java'
    );

    expect(socketManager).toContain('private final Object stateLock');
    expect(socketManager).toContain('isCurrentSocketLocked');
    expect(socketManager).toContain('handleSocketConnected(nextSocket');
    expect(serviceSource).toContain('NotificationManager.IMPORTANCE_LOW');
    expect(serviceSource).toContain('NotificationCompat.PRIORITY_LOW');
  });

  it('does not keep a sticky foreground service when native sync fails to start', () => {
    const serviceSource = readNativeSource(
      'android/app/src/main/java/com/clipsync/ClipsyncService.java'
    );

    expect(serviceSource).toContain('boolean started = socketManager.start();');
    expect(serviceSource).toMatch(
      /boolean started = socketManager\.start\(\);[\s\S]*handleClipboardIntent\(intent\);[\s\S]*if \(!started\) \{[\s\S]*stopSyncAfterFailedStart\(startId\);[\s\S]*return START_NOT_STICKY;[\s\S]*\}/
    );
    expect(serviceSource).toMatch(
      /private void stopSyncAfterFailedStart\(int startId\) \{[\s\S]*ClipsyncSyncState\.setSyncEnabled\(this, false\);[\s\S]*ServiceCompat\.stopForeground\(this, ServiceCompat\.STOP_FOREGROUND_REMOVE\);[\s\S]*stopSelf\(startId\);[\s\S]*\}/
    );
  });
});
