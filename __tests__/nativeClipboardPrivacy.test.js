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

    expect(moduleSource).toContain('private boolean startClipsyncService()');
    expect(moduleSource).toMatch(
      /public void configureSync[\s\S]*ClipsyncSyncState\.setSyncConfig[\s\S]*if \(ClipsyncSyncState\.isSyncEnabled\(reactContext\)\) \{[\s\S]*boolean started = startClipsyncService\(\);[\s\S]*if \(!started\) \{[\s\S]*ClipsyncSyncState\.setSyncEnabled\(reactContext, false\);[\s\S]*\}/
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
      /private void stopSyncAfterFailedStart\(int startId\) \{[\s\S]*ClipsyncSyncState\.setSyncEnabled\(this, false\);[\s\S]*stopForegroundGracefully\(\);[\s\S]*stopSelf\(startId\);[\s\S]*\}/
    );
    expect(serviceSource).toMatch(
      /private void stopForegroundGracefully\(\) \{[\s\S]*try \{[\s\S]*ServiceCompat\.stopForeground\(this, ServiceCompat\.STOP_FOREGROUND_REMOVE\);[\s\S]*\} catch \(RuntimeException error\) \{[\s\S]*Log\.w/
    );
  });

  it('guards expected native service and settings bridge failures', () => {
    const moduleSource = readNativeSource(
      'android/app/src/main/java/com/clipsync/ClipsyncModule.java'
    );
    const serviceSource = readNativeSource(
      'android/app/src/main/java/com/clipsync/ClipsyncService.java'
    );
    const bootReceiverSource = readNativeSource(
      'android/app/src/main/java/com/clipsync/BootUpReceiver.java'
    );

    expect(moduleSource).toContain('private boolean startClipsyncService()');
    expect(moduleSource).toMatch(
      /private boolean startClipsyncService\(\) \{[\s\S]*try \{[\s\S]*(startForegroundService|startService)\(intent\);[\s\S]*return true;[\s\S]*\} catch \(RuntimeException error\) \{[\s\S]*return false;[\s\S]*\}/
    );
    expect(moduleSource).toMatch(
      /public void stopService\(\) \{[\s\S]*try \{[\s\S]*reactContext\.startService\(intent\);[\s\S]*\} catch \(RuntimeException error\) \{[\s\S]*Log\.w/
    );
    expect(moduleSource).toMatch(
      /public void openKeyboardSettings\(\) \{[\s\S]*try \{[\s\S]*reactContext\.startActivity\(intent\);[\s\S]*\} catch \(RuntimeException error\) \{[\s\S]*Log\.w/
    );
    expect(serviceSource).toMatch(
      /try \{[\s\S]*startForeground\(SERVICE_NOTIFICATION_ID, notification\);[\s\S]*\} catch \(RuntimeException error\) \{[\s\S]*stopSyncAfterFailedStart\(startId\);[\s\S]*return START_NOT_STICKY;[\s\S]*\}/
    );
    expect(bootReceiverSource).toMatch(
      /try \{[\s\S]*(startForegroundService|startService)\(new Intent\(context, ClipsyncService\.class\)\);[\s\S]*\} catch \(RuntimeException error\) \{[\s\S]*ClipsyncSyncState\.setSyncEnabled\(context, false\);[\s\S]*\}/
    );
  });

  it('guards native IME clipboard dispatch and fallback start failures', () => {
    const dispatcherSource = readNativeSource(
      'android/app/src/main/java/com/clipsync/ClipsyncClipboardDispatcher.java'
    );
    const keyboardSource = readNativeSource(
      'android/app/src/main/java/com/clipsync/ime/ClipsyncKeyboardService.java'
    );

    expect(dispatcherSource).toMatch(
      /public static void dispatchClipboardIfNeeded\(Context context\) \{[\s\S]*try \{[\s\S]*dispatchClipboardIfNeededUnsafe\(context\);[\s\S]*\} catch \(RuntimeException error\) \{[\s\S]*Log\.w/
    );
    expect(dispatcherSource).toMatch(
      /static void startHeadlessFallback\(Context context, String content\) \{[\s\S]*try \{[\s\S]*appContext\.startService\(intent\);[\s\S]*HeadlessJsTaskService\.acquireWakeLockNow\(appContext\);[\s\S]*\} catch \(RuntimeException error\) \{[\s\S]*Log\.w/
    );
    expect(keyboardSource).toMatch(
      /try \{[\s\S]*clipboardManager\.addPrimaryClipChangedListener\(clipboardListener\);[\s\S]*\} catch \(RuntimeException error\) \{[\s\S]*Log\.w/
    );
  });
});
