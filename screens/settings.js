import { Animated, Image, Pressable, StyleSheet, BackHandler, AppState, Platform, ScrollView } from 'react-native';
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef, useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';


//local assets
import { SERVER_URL } from '../config/runtimeConfig';
import Navbar from './components/navbar';
import { SafeAreaView } from 'react-native-safe-area-context';
import Clipsync from '../clipboardModule';
import { ScreenShell, colors } from './components/designSystem';
import { setAndroidStatusBarColor } from '../utils/statusBar';

const appIcon = require('../assets/icon@2.6.png');
const keyboardIcon = require('../assets/images/smartphone.png');
const syncIcon = require('../assets/images/send.png');
const settingsIcon = require('../assets/images/setting.png');
const backIcon = require('../assets/images/back.png');

const SETTINGS_LOGOUT_FAILURE_MESSAGE = 'Logout failed. Please try again.';

export const callNativeClipsyncAction = ({
    label,
    action,
    log = console.log,
} = {}) => {
    if (typeof action !== 'function') {
        return false;
    }

    try {
        action();
        return true;
    } catch (error) {
        log(`${label} failed:`, error);
        return false;
    }
};

export const loadSettingsUserInfo = async ({
    userUrl,
    storage = AsyncStorage,
    fetchImpl = fetch,
    setUsername,
    setEmail,
    log = console.log,
} = {}) => {
    try {
        const name = await storage.getItem('name');

        if (name === null) {
            const response = await fetchImpl(userUrl, {
                method: 'GET',
                credentials: 'include' //imp
            });

            if (!response.ok) {
                return {
                    loaded: false,
                    reason: 'settings_user_request_failed',
                    status: response.status,
                };
            }

            let data;
            try {
                data = await response.json();
            } catch (error) {
                log('Settings user response parse failed:', error);
                return {
                    loaded: false,
                    reason: 'invalid_json',
                    error,
                };
            }

            // stores the user data in local AsyncStorage
            await storage.setItem("name", data.name);
            await storage.setItem('email', data.email);
            await storage.setItem("id", data._id);

            // set name and email in react hooks
            setUsername(data.name);
            setEmail(data.email);

            return {
                loaded: true,
                source: 'network',
                data,
            };
        }

        //set name using local Storage
        setUsername(name);

        //set email using local Storage
        const storedEmail = await storage.getItem('email');
        setEmail(storedEmail ?? '');

        return {
            loaded: true,
            source: 'storage',
            data: {
                name,
                email: storedEmail ?? '',
            },
        };
    } catch (error) {
        log('Settings user load failed:', error);
        return {
            loaded: false,
            reason: 'settings_user_load_failed',
            error,
        };
    }
};

const removeLogoutStorageItem = async ({ storage, key, log }) => {
    try {
        await storage.removeItem(key);
        console.log(`${key} removed successfully!`);
        return true;
    } catch (error) {
        log('Logout local storage cleanup failed:', error);
        return false;
    }
};

export const logoutFromSettings = async ({
    logoutUrl,
    storage = AsyncStorage,
    fetchImpl = fetch,
    setAuth,
    log = console.log,
} = {}) => {
    await removeLogoutStorageItem({ storage, key: 'name', log });
    await removeLogoutStorageItem({ storage, key: 'email', log });

    try {
        await storage.clear();
    } catch (error) {
        log('Logout local storage cleanup failed:', error);
    }

    try {
        // fetches and get the response from logout
        const response = await fetchImpl(logoutUrl, {
            method: "DELETE",
            credentials: "include",
            headers: {
                'Content-Type': 'application/json'
            }
        });

        let data = {};
        try {
            data = await response.json();
        } catch (error) {
            log('Logout response parse failed:', error);
        }

        const statusCode = String(response.status);
        setAuth({
            statusCode,
            message: data?.message ?? (statusCode === '200' ? 'Logged out' : SETTINGS_LOGOUT_FAILURE_MESSAGE),
        });
        return {
            loggedOut: statusCode === '200',
            status: response.status,
            data,
        };
    } catch (error) {
        log('Settings logout failed:', error);
        setAuth({ statusCode: '0', message: SETTINGS_LOGOUT_FAILURE_MESSAGE });
        return {
            loggedOut: false,
            reason: 'logout_failed',
            error,
        };
    }
};

const SettingsSection = ({ title, children }) => (
    <YStack style={styles.section}>
        <Text style={styles.sectionLabel}>{title}</Text>
        <YStack style={styles.sectionGroup}>{children}</YStack>
    </YStack>
);

const SettingsRow = ({
    iconSource,
    iconTint = colors.cyan,
    title,
    subtitle,
    value,
    onPress,
    danger = false,
    isLast = false,
}) => {
    const scale = useRef(new Animated.Value(1)).current;

    const animateTo = (toValue) => {
        if (!onPress) {
            return;
        }

        Animated.spring(scale, {
            toValue,
            useNativeDriver: true,
            friction: 7,
            tension: 160,
        }).start();
    };

    return (
        <Pressable
            disabled={!onPress}
            onPress={onPress}
            onPressIn={() => animateTo(0.985)}
            onPressOut={() => animateTo(1)}
            android_ripple={onPress ? { color: 'rgba(55, 242, 210, 0.13)' } : undefined}
            accessibilityRole={onPress ? 'button' : 'text'}
            accessibilityLabel={`${title}. ${subtitle}`}
        >
            {({ pressed }) => (
                <Animated.View style={[
                    styles.row,
                    !isLast ? styles.rowDivider : null,
                    pressed && onPress ? styles.rowPressed : null,
                    { transform: [{ scale }] },
                ]}>
                    <XStack style={[
                        styles.iconBubble,
                        danger ? styles.iconBubbleDanger : null,
                    ]}>
                        <Image
                            source={iconSource}
                            resizeMode="contain"
                            style={[
                                styles.rowIcon,
                                iconTint ? { tintColor: danger ? colors.coral : iconTint } : null,
                            ]}
                        />
                    </XStack>
                    <YStack style={styles.rowCopy}>
                        <Text style={[
                            styles.rowTitle,
                            danger ? styles.rowTitleDanger : null,
                        ]}>
                            {title}
                        </Text>
                        <Text style={styles.rowSubtitle}>{subtitle}</Text>
                    </YStack>
                    <XStack style={styles.rowTrailing}>
                        {value ? (
                            <Text style={[
                                styles.rowValue,
                                danger ? styles.rowValueDanger : null,
                            ]}>
                                {value}
                            </Text>
                        ) : null}
                        {onPress ? (
                            <Text style={styles.rowChevron}>{'>'}</Text>
                        ) : null}
                    </XStack>
                </Animated.View>
            )}
        </Pressable>
    );
};


const Settings = ({ navigation, route }) => {
    //change status bar color
    useEffect(() => {
        setAndroidStatusBarColor(colors.bg);
    }, []);

    //server url to get User details and logout
    const userURL = SERVER_URL + '/api/user';
    const logoutURL = SERVER_URL + '/api/logout';


    //react hooks
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [keyboardStatus, setKeyboardStatus] = useState({
        enabled: false,
        selected: false,
        syncEnabled: false,
        configured: false,
        backgroundCapable: false,
        nativeMode: '',
        message: '',
    });
    const isIos = Platform.OS === 'ios';

    //logout response
    const [auth, setAuth] = useState({
        statusCode: '',
        message: ''
    });

    const refreshKeyboardStatus = () => {
        callNativeClipsyncAction({
            label: 'Keyboard status',
            action: Clipsync?.getKeyboardStatus
                ? () => Clipsync.getKeyboardStatus(
                    (status) => setKeyboardStatus(status),
                    (error) => console.log("Keyboard status error:", error)
                )
                : null,
        });
    };


    useEffect(() => {
        const setUserInfo = async () => {
            console.log("setUserInfo callled");
            const result = await loadSettingsUserInfo({
                userUrl: userURL,
                setUsername,
                setEmail,
            });

            if (result.loaded && result.source === 'network') {
                console.log(result.data);
                console.log("data added"); //dev test
            } else if (result.loaded && result.source === 'storage') {
                console.log("else", result.data.name, result.data.email);
            }
        };

        setUserInfo();

    }, [])

    useEffect(() => {
        refreshKeyboardStatus();
        const unsubscribe = navigation.addListener('focus', refreshKeyboardStatus);
        const appStateSubscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') {
                refreshKeyboardStatus();
            }
        });

        return () => {
            unsubscribe();
            appStateSubscription.remove();
        };
    }, [navigation])

    //handle Logout
    const handleLogout = async () => {
        console.log("logout clicked");
        await logoutFromSettings({
            logoutUrl: logoutURL,
            setAuth,
        });
    };

    //handles logout based on response from server
    useEffect(() => {
        if (auth.statusCode == '200') {
            console.log(auth);
            navigation.navigate('login');
        }
    }, [auth])

    //handle exist
    const handleExit = () => {
        //closes the app
        console.log("exit clicked");
        BackHandler.exitApp();
    }

    const handleOpenKeyboardSettings = () => {
        callNativeClipsyncAction({
            label: 'open keyboard settings',
            action: Clipsync?.openKeyboardSettings
                ? () => Clipsync.openKeyboardSettings()
                : null,
        });
    }

    const handleShowKeyboardPicker = () => {
        callNativeClipsyncAction({
            label: 'show keyboard picker',
            action: Clipsync?.showKeyboardPicker
                ? () => Clipsync.showKeyboardPicker()
                : null,
        });
    }

    const profileSubtitle = [username, email].filter(Boolean).join(' - ') || 'Not loaded';
    const enabledSubtitle = isIos
        ? 'iOS active sync is configured inside the app'
        : keyboardStatus.enabled
            ? 'Enabled in Android input methods'
            : 'Open Android keyboard settings to enable it';
    const selectedSubtitle = isIos
        ? keyboardStatus.backgroundCapable
            ? 'Background clipboard sync is available'
            : 'Foreground and user-initiated sync only'
        : keyboardStatus.selected
            ? 'ClipSync is the active keyboard'
            : 'Choose ClipSync from the input method picker';
    const serviceSubtitle = keyboardStatus.syncEnabled
        ? 'Foreground service is keeping sync alive'
        : isIos
            ? 'Start active sync from the sync console'
            : 'Start service from the sync console';

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScreenShell>
                <Navbar navigator={navigation} route={route} />
                <ScrollView
                    contentContainerStyle={styles.content}
                    showsVerticalScrollIndicator={false}
                >
                    <YStack style={styles.header}>
                        <Text style={styles.screenTitle}>Settings</Text>
                        <Text style={styles.screenSubtitle}>Manage account, keyboard, and sync behavior.</Text>
                    </YStack>

                    <SettingsSection title="Account">
                        <SettingsRow
                            iconSource={appIcon}
                            iconTint={null}
                            title="Profile"
                            subtitle={profileSubtitle}
                            value={username ? 'Active' : 'Pending'}
                            isLast
                        />
                    </SettingsSection>

                    <SettingsSection title="Keyboard">
                        <SettingsRow
                            iconSource={keyboardIcon}
                            title={isIos ? 'iOS active sync' : 'ClipSync keyboard'}
                            subtitle={enabledSubtitle}
                            value={isIos ? (keyboardStatus.configured ? 'Ready' : 'Setup') : (keyboardStatus.enabled ? 'On' : 'Off')}
                            onPress={handleOpenKeyboardSettings}
                        />
                        <SettingsRow
                            iconSource={settingsIcon}
                            title={isIos ? 'Sync capability' : 'Active input method'}
                            subtitle={selectedSubtitle}
                            value={isIos ? (keyboardStatus.nativeMode || 'ios-active') : (keyboardStatus.selected ? 'Selected' : 'Choose')}
                            onPress={isIos ? undefined : handleShowKeyboardPicker}
                        />
                        <SettingsRow
                            iconSource={syncIcon}
                            title="Background sync"
                            subtitle={serviceSubtitle}
                            value={keyboardStatus.syncEnabled ? 'Running' : 'Stopped'}
                            isLast
                        />
                        {keyboardStatus.message ? (
                            <Text style={styles.settingsNote}>{keyboardStatus.message}</Text>
                        ) : null}
                    </SettingsSection>

                    <SettingsSection title="App">
                        <SettingsRow
                            iconSource={backIcon}
                            title="Logout"
                            subtitle={`Sign out from this ${isIos ? 'iOS' : 'Android'} device`}
                            onPress={handleLogout}
                        />
                        <SettingsRow
                            iconSource={settingsIcon}
                            title="Exit app"
                            subtitle="Close ClipSync on this device"
                            onPress={handleExit}
                            danger
                            isLast
                        />
                    </SettingsSection>

                    {auth.statusCode == '200' || auth.message === '' ? null : (
                        <Text style={styles.errorText}>{auth.message}</Text>
                    )}
                </ScrollView>
            </ScreenShell>
        </ SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: colors.bg,
    },
    content: {
        flexGrow: 1,
        paddingHorizontal: 18,
        paddingTop: 104,
        paddingBottom: 30,
    },
    header: {
        paddingBottom: 22,
        gap: 7,
    },
    screenTitle: {
        color: colors.ink,
        fontSize: 34,
        lineHeight: 40,
        fontWeight: '900',
        letterSpacing: 0,
    },
    screenSubtitle: {
        color: colors.muted,
        fontSize: 15,
        lineHeight: 21,
        letterSpacing: 0,
    },
    settingsNote: {
        color: colors.muted,
        fontSize: 13,
        lineHeight: 18,
        paddingHorizontal: 16,
        paddingBottom: 16,
    },
    section: {
        marginBottom: 22,
        gap: 6,
    },
    sectionLabel: {
        color: colors.cyan,
        fontSize: 12,
        lineHeight: 18,
        fontWeight: '900',
        letterSpacing: 0,
        textTransform: 'uppercase',
        marginLeft: 16,
        marginBottom: 4,
    },
    sectionGroup: {
        overflow: 'hidden',
        borderRadius: 24,
        borderWidth: 1,
        borderColor: colors.stroke,
        backgroundColor: '#0b1a24',
    },
    row: {
        minHeight: 76,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 13,
        backgroundColor: '#0b1a24',
    },
    rowPressed: {
        backgroundColor: '#102635',
    },
    rowDivider: {
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(143, 168, 178, 0.16)',
    },
    iconBubble: {
        width: 42,
        height: 42,
        borderRadius: 21,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(55, 242, 210, 0.1)',
        borderWidth: 1,
        borderColor: 'rgba(55, 242, 210, 0.22)',
        marginRight: 14,
    },
    iconBubbleDanger: {
        backgroundColor: 'rgba(255, 108, 95, 0.1)',
        borderColor: 'rgba(255, 108, 95, 0.22)',
    },
    rowIcon: {
        width: 21,
        height: 21,
    },
    rowCopy: {
        flex: 1,
        minWidth: 0,
        gap: 4,
    },
    rowTitle: {
        color: colors.ink,
        fontSize: 16,
        lineHeight: 21,
        fontWeight: '800',
        letterSpacing: 0,
    },
    rowTitleDanger: {
        color: '#ffd6d2',
    },
    rowSubtitle: {
        color: colors.muted,
        fontSize: 13,
        lineHeight: 18,
        letterSpacing: 0,
    },
    rowTrailing: {
        alignItems: 'center',
        gap: 7,
        marginLeft: 10,
    },
    rowValue: {
        color: colors.faint,
        fontSize: 13,
        lineHeight: 18,
        fontWeight: '800',
        letterSpacing: 0,
    },
    rowValueDanger: {
        color: colors.coral,
    },
    rowChevron: {
        color: colors.faint,
        fontSize: 20,
        lineHeight: 22,
        fontWeight: '900',
    },
    errorText: {
        color: colors.coral,
        fontSize: 13,
        lineHeight: 18,
        paddingHorizontal: 16,
    }
});

export default Settings;
