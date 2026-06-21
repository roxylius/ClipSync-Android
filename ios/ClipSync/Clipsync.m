#import "Clipsync.h"

#import <UIKit/UIKit.h>

static NSString *const ClipsyncServerURLKey = @"clipsync.ios.serverUrl";
static NSString *const ClipsyncDeviceIDKey = @"clipsync.ios.deviceId";
static NSString *const ClipsyncTokenKey = @"clipsync.ios.syncToken";
static NSString *const ClipsyncEnabledKey = @"clipsync.ios.syncEnabled";

@implementation Clipsync

RCT_EXPORT_MODULE(Clipsync)

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (NSUserDefaults *)defaults
{
  return [NSUserDefaults standardUserDefaults];
}

- (BOOL)isConfigured
{
  NSUserDefaults *defaults = [self defaults];
  return [defaults stringForKey:ClipsyncServerURLKey].length > 0 &&
         [defaults stringForKey:ClipsyncDeviceIDKey].length > 0 &&
         [defaults stringForKey:ClipsyncTokenKey].length > 0;
}

- (NSDictionary *)currentStatus
{
  BOOL configured = [self isConfigured];
  BOOL syncEnabled = configured && [[self defaults] boolForKey:ClipsyncEnabledKey];

  return @{
    @"platform": @"ios",
    @"enabled": @NO,
    @"selected": @NO,
    @"configured": @(configured),
    @"syncEnabled": @(syncEnabled),
    @"backgroundCapable": @NO,
    @"nativeMode": @"ios-active",
    @"message": @"iOS supports foreground and user-initiated clipboard sync. Android IME background sync is not available on iOS."
  };
}

RCT_EXPORT_METHOD(configureSync:(NSString *)serverUrl deviceId:(NSString *)deviceId token:(NSString *)token)
{
  if (serverUrl.length == 0 || deviceId.length == 0 || token.length == 0) {
    return;
  }

  NSUserDefaults *defaults = [self defaults];
  [defaults setObject:serverUrl forKey:ClipsyncServerURLKey];
  [defaults setObject:deviceId forKey:ClipsyncDeviceIDKey];
  [defaults setObject:token forKey:ClipsyncTokenKey];
  [defaults synchronize];
}

RCT_EXPORT_METHOD(startService)
{
  if (![self isConfigured]) {
    return;
  }

  [[self defaults] setBool:YES forKey:ClipsyncEnabledKey];
  [[self defaults] synchronize];
}

RCT_EXPORT_METHOD(stopService)
{
  [[self defaults] setBool:NO forKey:ClipsyncEnabledKey];
  [[self defaults] synchronize];
}

RCT_EXPORT_METHOD(getKeyboardStatus:(RCTResponseSenderBlock)successCallback
                  errorCallback:(RCTResponseSenderBlock)errorCallback)
{
  if (successCallback) {
    successCallback(@[[self currentStatus]]);
  }
}

RCT_EXPORT_METHOD(openKeyboardSettings)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    NSURL *settingsURL = [NSURL URLWithString:UIApplicationOpenSettingsURLString];
    if (settingsURL && [[UIApplication sharedApplication] canOpenURL:settingsURL]) {
      [[UIApplication sharedApplication] openURL:settingsURL options:@{} completionHandler:nil];
    }
  });
}

RCT_EXPORT_METHOD(showKeyboardPicker)
{
  [self openKeyboardSettings];
}

@end
