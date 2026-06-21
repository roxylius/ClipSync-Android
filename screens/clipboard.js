import { Alert, StyleSheet, View, Text, Image, Pressable, TextInput, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SERVER_URL } from "../config/runtimeConfig";
import { useEffect, useRef, useState } from "react";
import * as clipboard from 'expo-clipboard';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Notification from 'expo-notifications';
import { useIsConnected } from 'react-native-offline';
import {
    SOCKET_EVENTS,
    connectAndJoinSocket,
    createClipSyncSocket,
    emitDeviceInfo,
    emitDeviceJoin,
    emitClipboardMessage,
    getStableDeviceId,
} from "../socket/socketClient";
import { configureNativeSync } from "../socket/syncConfig";
import { setAndroidStatusBarColor } from "../utils/statusBar";


//importing local assets 
import Clipsync from "../clipboardModule";
import ButtonThemed from './components/button.js';
import MobileIcon from '../assets/images/smartphone.png';
import LaptopIcon from '../assets/images/laptop.png';
import SendIcon from "../assets/images/send.png";
import Navbar from "./components/navbar";
import Offline from "./components/offline";

//etablishes a socket connection to the server 
const socket = createClipSyncSocket();
const NATIVE_REMOTE_CLIPBOARD_SUPPRESSION_MS = 2000;
const VOLATILE_REMOTE_DEVICE_FIELDS = new Set([
    'connectedAt',
    'connectionCount',
    'lastSeenAt',
    'last_seen_at',
    'socketId',
    'socketIds',
]);

const logSocketDebug = (...args) => {
    if (globalThis?.__CLIPSYNC_SOCKET_DEBUG__ === true) {
        console.log(...args);
    }
};

const hasNativeClipboardModule = (clipsyncModule, platformOS) =>
    platformOS === 'android' &&
    typeof clipsyncModule?.startService === 'function' &&
    typeof clipsyncModule?.stopService === 'function';

export const shouldUseExpoClipboardListener = (
    clipsyncModule,
    platformOS = Platform.OS,
    nativeClipboardStatus = {}
) => {
    const nativeLocalSendPathActive =
        nativeClipboardStatus?.syncEnabled === true &&
        nativeClipboardStatus?.configured === true &&
        nativeClipboardStatus?.selected === true;

    return !(hasNativeClipboardModule(clipsyncModule, platformOS) && nativeLocalSendPathActive);
};

export const shouldHandleRemoteClipboardReceive = (
    clipsyncModule,
    platformOS = Platform.OS,
    nativeClipboardStatus = {}
) => {
    const nativeReceivePathActive =
        nativeClipboardStatus?.syncEnabled === true &&
        nativeClipboardStatus?.configured === true;

    return !(hasNativeClipboardModule(clipsyncModule, platformOS) && nativeReceivePathActive);
};

const getRemoteClipboardMessage = (data) => {
    if (typeof data === 'string') {
        return data;
    }

    return data?.message;
};

const getSuppressionNow = (now) => (typeof now === 'function' ? now() : Date.now());

const markRemoteClipboardForSuppression = (suppressionRef, message) => {
    if (suppressionRef) {
        suppressionRef.current = {
            type: 'exact',
            message,
        };
    }
};

const markNativeRemoteClipboardForSuppression = (
    suppressionRef,
    {
        now,
        suppressionMs = NATIVE_REMOTE_CLIPBOARD_SUPPRESSION_MS,
    } = {}
) => {
    if (suppressionRef) {
        suppressionRef.current = {
            type: 'broad',
            expiresAt: getSuppressionNow(now) + suppressionMs,
        };
    }
};

const clearRemoteClipboardSuppression = (suppressionRef, message) => {
    const currentSuppression = suppressionRef?.current;
    const exactMessage =
        typeof currentSuppression === 'string'
            ? currentSuppression
            : currentSuppression?.type === 'exact'
                ? currentSuppression.message
                : null;

    if (exactMessage === message) {
        suppressionRef.current = null;
    }
};

const shouldSuppressRemoteClipboardEcho = (
    suppressionRef,
    message,
    {
        now,
    } = {}
) => {
    if (!suppressionRef || suppressionRef.current === null) {
        return false;
    }

    const currentSuppression = suppressionRef.current;
    if (typeof currentSuppression === 'string') {
        const shouldSuppress = currentSuppression === message;
        suppressionRef.current = null;
        return shouldSuppress;
    }

    if (currentSuppression?.type === 'exact') {
        const shouldSuppress = currentSuppression.message === message;
        suppressionRef.current = null;
        return shouldSuppress;
    }

    if (currentSuppression?.type === 'broad') {
        const shouldSuppress = getSuppressionNow(now) <= currentSuppression.expiresAt;
        suppressionRef.current = null;
        return shouldSuppress;
    }

    suppressionRef.current = null;
    return false;
};

export const handleRemoteClipboardReceive = async ({
    data,
    clipsyncModule = Clipsync,
    platformOS = Platform.OS,
    nativeClipboardStatus = {},
    setStringAsync = clipboard.setStringAsync,
    remoteClipboardSuppressionRef,
    now,
    nativeRemoteSuppressionMs,
    log = console.log,
} = {}) => {
    if (!shouldHandleRemoteClipboardReceive(clipsyncModule, platformOS, nativeClipboardStatus)) {
        log('remote clipboard received by native sync path');
        if (shouldUseExpoClipboardListener(clipsyncModule, platformOS, nativeClipboardStatus)) {
            markNativeRemoteClipboardForSuppression(remoteClipboardSuppressionRef, {
                now,
                suppressionMs: nativeRemoteSuppressionMs,
            });
        }
        return false;
    }

    const message = getRemoteClipboardMessage(data);
    if (typeof message !== 'string' || message.length === 0) {
        log('remote clipboard receive skipped: empty payload');
        return false;
    }

    log('remote clipboard received by JS fallback');
    markRemoteClipboardForSuppression(remoteClipboardSuppressionRef, message);
    try {
        await setStringAsync(message);
    } catch (error) {
        clearRemoteClipboardSuppression(remoteClipboardSuppressionRef, message);
        throw error;
    }
    return true;
};

export const handleClipboardChange = async ({
    getStringAsync = clipboard.getStringAsync,
    storage = AsyncStorage,
    setCopiedMsg,
    remoteClipboardSuppressionRef,
    now,
} = {}) => {
    const text = await getStringAsync();
    if (shouldSuppressRemoteClipboardEcho(remoteClipboardSuppressionRef, text, { now })) {
        return false;
    }

    await storage.setItem('clipboard', text);
    setCopiedMsg(text);
    return true;
};

export const getInitialServiceStarted = (keyboardStatus) => Boolean(keyboardStatus?.syncEnabled);

export const applyInitialServiceStatus = (
    keyboardStatus,
    setServiceStarted,
    {
        hasUserTouched = () => false,
        isMounted = () => true,
    } = {}
) => {
    if (!isMounted() || hasUserTouched()) {
        return false;
    }

    setServiceStarted(getInitialServiceStarted(keyboardStatus));
    return true;
};

export const getRemoteDeviceId = (device) => device?.device_id ?? device?.deviceId ?? device?.id;

export const normalizeRemoteDevice = (device) => {
    const deviceId = getRemoteDeviceId(device);
    if (!deviceId) {
        return null;
    }

    return {
        ...device,
        device_id: device.device_id ?? deviceId,
    };
};

export const applyRemoteDevicesSnapshot = (snapshot, localDeviceId) => {
    const snapshotDevices = Array.isArray(snapshot?.devices) ? snapshot.devices : [];
    const seenDeviceIds = new Set();

    return snapshotDevices.reduce((devices, device) => {
        const normalizedDevice = normalizeRemoteDevice(device);
        const deviceId = normalizedDevice?.device_id;

        if (!deviceId || deviceId === localDeviceId || seenDeviceIds.has(deviceId)) {
            return devices;
        }

        seenDeviceIds.add(deviceId);
        return [...devices, normalizedDevice];
    }, []);
};

const comparableRemoteDeviceEntries = (device) => {
    const normalizedDevice = normalizeRemoteDevice(device);
    if (!normalizedDevice) {
        return null;
    }

    return Object.entries(normalizedDevice)
        .filter(([key]) => !VOLATILE_REMOTE_DEVICE_FIELDS.has(key))
        .sort(([leftKey], [rightKey]) => leftKey.localeCompare(rightKey));
};

const comparableRemoteDevice = (device) => {
    const entries = comparableRemoteDeviceEntries(device);
    if (!entries) {
        return null;
    }

    return entries.reduce((result, [key, value]) => ({
        ...result,
        [key]: value,
    }), {});
};

export const areRemoteDeviceListsEquivalent = (currentDevices = [], nextDevices = []) => {
    if (currentDevices.length !== nextDevices.length) {
        return false;
    }

    const currentById = new Map(currentDevices.map((device) => [
        getRemoteDeviceId(device),
        comparableRemoteDevice(device),
    ]));

    return nextDevices.every((device) => {
        const deviceId = getRemoteDeviceId(device);
        if (!deviceId || !currentById.has(deviceId)) {
            return false;
        }

        return JSON.stringify(currentById.get(deviceId)) === JSON.stringify(comparableRemoteDevice(device));
    });
};

export const reconcileRemoteDevicesSnapshot = (currentDevices, snapshot, localDeviceId) => {
    const nextDevices = applyRemoteDevicesSnapshot(snapshot, localDeviceId);

    if (areRemoteDeviceListsEquivalent(currentDevices, nextDevices)) {
        return currentDevices;
    }

    return nextDevices;
};

export const upsertRemoteDevice = (devices, device, {
    localDeviceId,
    snapshotActive = false,
} = {}) => {
    if (snapshotActive) {
        return devices;
    }

    const normalizedDevice = normalizeRemoteDevice(device);
    const deviceId = normalizedDevice?.device_id;
    if (!deviceId || deviceId === localDeviceId) {
        return devices;
    }

    if (devices.some((existingDevice) => getRemoteDeviceId(existingDevice) === deviceId)) {
        return devices;
    }

    return [...devices, normalizedDevice];
};

export const removeRemoteDevice = (devices, disconnectedDevice, {
    snapshotActive = false,
} = {}) => {
    if (snapshotActive) {
        return devices;
    }

    const disconnectedDeviceId = getRemoteDeviceId(disconnectedDevice);
    if (!disconnectedDeviceId) {
        return devices;
    }

    return devices.filter((device) => getRemoteDeviceId(device) !== disconnectedDeviceId);
};

export const clearRemoteDevicesOnLocalDisconnect = () => [];

export const resetDeviceSnapshotLifecycle = (snapshotLifecycle) => {
    if (!snapshotLifecycle) {
        return false;
    }

    if (Object.prototype.hasOwnProperty.call(snapshotLifecycle, 'current')) {
        snapshotLifecycle.current = false;
        return snapshotLifecycle.current;
    }

    snapshotLifecycle.snapshotActive = false;
    return snapshotLifecycle.snapshotActive;
};

export const handleDeviceSocketReconnect = async ({
    socket: reconnectSocket,
    snapshotLifecycle,
    platformOS = Platform.OS,
    joinDevice = emitDeviceJoin,
    log = console.log,
}) => {
    resetDeviceSnapshotLifecycle(snapshotLifecycle);

    try {
        await joinDevice(reconnectSocket, platformOS);
        log("successfully connected to socket!");
        return true;
    } catch (error) {
        log("Error rejoining socket after reconnect: ", error);
        return false;
    }
};

export const handleAndroidSocketReconnect = ({
    joinAndroidDevice,
    ...options
} = {}) => handleDeviceSocketReconnect({
    ...options,
    platformOS: 'android',
    joinDevice: joinAndroidDevice
        ? (reconnectSocket) => joinAndroidDevice(reconnectSocket)
        : emitDeviceJoin,
});

export const shouldStartClipboardService = ({
    start,
    isOnline,
    socketConnected,
}) => !start && (isOnline === true || socketConnected === true);

export const shouldScheduleServerStatusReset = (status) =>
    status === 'true' || status === 'false';

export const startConfiguredClipboardService = async ({
    loadUser,
    setStart,
    startService,
    resetSnapshotLifecycle = resetDeviceSnapshotLifecycle,
    snapshotLifecycle,
    log = console.log,
} = {}) => {
    if (typeof resetSnapshotLifecycle === 'function') {
        resetSnapshotLifecycle(snapshotLifecycle);
    }

    const userResult = await loadUser();
    if (!userResult?.authenticated) {
        log('service start skipped: authenticated user unavailable');
        return {
            started: false,
            reason: 'user_unavailable',
            userResult,
        };
    }

    if (userResult?.syncConfig?.configured !== true) {
        log('service start skipped: native sync config unavailable');
        return {
            started: false,
            reason: 'sync_config_unavailable',
            userResult,
        };
    }

    setStart(true);
    startService();
    log('service started');
    return {
        started: true,
        userResult,
    };
};

export const loadAuthenticatedUser = async ({
    userUrl,
    fetchImpl = fetch,
    setUser,
    storage = AsyncStorage,
    getDeviceId = () => getStableDeviceId(Platform.OS),
    configureSync = configureNativeSync,
    localDeviceIdRef,
    clipsync = Clipsync,
    serverUrl = SERVER_URL,
    log = console.log,
} = {}) => {
    const response = await fetchImpl(userUrl, {
        method: 'GET',
        credentials: 'include',
    });

    if (!response.ok) {
        return {
            authenticated: false,
            reason: 'user_request_failed',
            status: response.status,
        };
    }

    const data = await response.json();
    setUser(prevVal => ({ ...prevVal, name: data.name, email: data.email, id: data._id, hasInfo: true }));

    //stores the user data in local AsyncStorage
    await storage.setItem("id", data._id);
    await storage.setItem("name", data.name);
    await storage.setItem("email", data.email);

    const stableDeviceId = await getDeviceId();
    if (localDeviceIdRef) {
        localDeviceIdRef.current = stableDeviceId;
    }

    const syncConfig = await configureSync({
        clipsync,
        serverUrl,
        deviceId: stableDeviceId,
    });
    if (!syncConfig.configured) {
        log("Native sync config skipped:", syncConfig.reason);
    }

    log("clipboard.js user data added!");
    return {
        authenticated: true,
        data,
        syncConfig,
    };
};

const Clipboard = ({ navigation, route }) => {
    //sets status bar color same as the navbar 
    useEffect(() => {
        setAndroidStatusBarColor("#181818");
    })

    //const internet status function
    const isOnline = useIsConnected();

    //url to get user data 
    const userURL = SERVER_URL + '/api/user';

    //text for input
    const [text, setText] = useState('');

    //stores user data
    const [user, setUser] = useState({
        name: '',
        email: '',
        id: '',
        hasInfo: false
    });


    //stores all the copied message
    const [copiedMsg, setCopiedMsg] = useState('');

    //handle start and stop service
    const [start, setStart] = useState(false);
    const [countBtn, setCountBtn] = useState(0);
    const serviceTouchedRef = useRef(false);
    const [nativeClipboardStatus, setNativeClipboardStatus] = useState(null);


    //stores all the connected remote devices including itself in an array
    const [remoteDevices, setRemoteDevices] = useState([]);
    const localDeviceIdRef = useRef(null);
    const snapshotModeRef = useRef(false);
    const remoteClipboardSuppressionRef = useRef(null);

    //stores my server status 
    const [serverStatus, setServerStatus] = useState('null');

    //if the internet is offline then server is unreachable
    useEffect(() => {
        if (isOnline === false) {
            setServerStatus('false');
            AsyncStorage.setItem('serverStatus', 'false');
        }

    }, [isOnline])

    useEffect(() => {
        if (!Clipsync?.getKeyboardStatus) {
            return;
        }

        let mounted = true;
        Clipsync.getKeyboardStatus(
            (status) => {
                if (mounted) {
                    setNativeClipboardStatus(status);
                }
                return applyInitialServiceStatus(status, setStart, {
                    hasUserTouched: () => serviceTouchedRef.current,
                    isMounted: () => mounted,
                });
            },
            (error) => console.log("Keyboard status error:", error)
        );

        return () => {
            mounted = false;
        };
    }, []);

    //check my server status
    const checkServerStatus = async () => {
        try {
            //fetches the server 
            const reponse = await fetch(SERVER_URL);
            const statusCode = reponse.status;
            console.log("server status: ", statusCode);

            if (statusCode === 200) {
                AsyncStorage.setItem('serverStatus', 'true');
                setServerStatus('true');
            }
            else {
                AsyncStorage.setItem('serverStatus', 'false');
                setServerStatus('false');
            }

        }
        catch (error) {
            // Handle fetch error
            console.error('Error checking server status:', error.message);
            AsyncStorage.setItem('serverStatus', 'false');
            setServerStatus('false');
        }
    }

    //checks if the server status state and set to 'null' after 10min of check status action
    useEffect(() => {
        let timer;
        if (shouldScheduleServerStatusReset(serverStatus)) {
            timer = setTimeout(() => {
                AsyncStorage.setItem('serverStatus', 'null');
                setServerStatus('null');
                console.log("timeout successfully");
            }, 2 * 60 * 1000); //2 minutes
        };

        return () => clearTimeout(timer);
    }, [serverStatus]);


    //sets user data in local storage after redirecting to home
    useEffect(() => {
        if (user.name == '')
            handleUser();
        else
            console.log('Error: user still exist after logout')
    }, [])

    // ask for notification permission if no permission is given
    useEffect(() => {
        //function asking for notification permission
        const NotifPermission = async () => {
            const { status } = await Notification.requestPermissionsAsync();

            if (status !== 'granted')
                Alert.alert("failed to get permission");
        }
        NotifPermission();
    }, []);

    // //keep socket disconnected if the service hasn't started
    // useEffect(() => {
    //     if (start == false) {
    //         if(socket.connected)
    //             socket.close();
    //     }

    // }, [start])


    //function to get user data
    const handleUser = async () => {
        try {
            const result = await loadAuthenticatedUser({
                userUrl: userURL,
                setUser,
                localDeviceIdRef,
            });

            if (result?.authenticated) {
                setCountBtn(prevVal => prevVal + 1);
            }

            return result;
        } catch (err) {
            console.log(err);
            return {
                authenticated: false,
                reason: 'user_load_failed',
                error: err,
            };
        }
    };

    //event listener on userInfo
    useEffect(() => {
        if (user.hasInfo === true) {
            const joinSocket = async () => {
                console.log("userInfo:", user);
                localDeviceIdRef.current = await getStableDeviceId(Platform.OS);

                if (socket.connected) {
                    await emitDeviceJoin(socket, Platform.OS);
                    return;
                }

                await connectAndJoinSocket(socket, { platformOS: Platform.OS });
            };

            joinSocket().catch((error) => {
                console.log("Error in socket connection: ", error);
            });
        }
    }, [user.hasInfo, countBtn]);

    //react event listener listens for change in socket
    useEffect(() => {
        const onClipboardReceive = async (data) => {
            await handleRemoteClipboardReceive({
                data,
                clipsyncModule: Clipsync,
                platformOS: Platform.OS,
                nativeClipboardStatus,
                remoteClipboardSuppressionRef,
            });
        };

        const onDevicesSnapshot = async (data) => {
            logSocketDebug("devices snapshot:", data);
            if (!localDeviceIdRef.current) {
                localDeviceIdRef.current = await getStableDeviceId(Platform.OS);
            }
            snapshotModeRef.current = true;
            setRemoteDevices(prevVal => reconcileRemoteDevicesSnapshot(prevVal, data, localDeviceIdRef.current));
        };

        const onDeviceConnected = async (data) => {
            logSocketDebug("data of devices recieved", data);
            if (!localDeviceIdRef.current) {
                localDeviceIdRef.current = await getStableDeviceId(Platform.OS);
            }
            setRemoteDevices(prevVal => upsertRemoteDevice(prevVal, data, {
                localDeviceId: localDeviceIdRef.current,
                snapshotActive: snapshotModeRef.current,
            }));
            await emitDeviceInfo(socket, Platform.OS);
        };

        const onDeviceExisting = async (data) => {
            logSocketDebug("existing connection:", data);
            if (!localDeviceIdRef.current) {
                localDeviceIdRef.current = await getStableDeviceId(Platform.OS);
            }
            setRemoteDevices(prevVal => upsertRemoteDevice(prevVal, data, {
                localDeviceId: localDeviceIdRef.current,
                snapshotActive: snapshotModeRef.current,
            }));
        };

        const onDeviceSendInfo = async () => {
            await emitDeviceInfo(socket, Platform.OS);
        };

        const onDeviceDisconnected = (data) => {
            setRemoteDevices(prevVal => removeRemoteDevice(prevVal, data, {
                snapshotActive: snapshotModeRef.current,
            }));
            logSocketDebug("device disconnected: ", data.device_id ?? data.id);
        };

        const onSocketPing = () => {
            logSocketDebug("socket is working and recieving packets of data!");
        };

        const onSocketError = async (error) => {
            console.log("Error in socket connection: ", error);
            await socket.connect();
        };

        const onSocketReconnect = () => {
            handleDeviceSocketReconnect({
                socket,
                snapshotLifecycle: snapshotModeRef,
                platformOS: Platform.OS,
            });
        };

        socket.on(SOCKET_EVENTS.CLIPBOARD_RECEIVE, onClipboardReceive);
        socket.on(SOCKET_EVENTS.DEVICES_SNAPSHOT, onDevicesSnapshot);
        socket.on(SOCKET_EVENTS.DEVICE_CONNECTED, onDeviceConnected);
        socket.on(SOCKET_EVENTS.DEVICE_EXISTING, onDeviceExisting);
        socket.on(SOCKET_EVENTS.DEVICE_SEND_INFO, onDeviceSendInfo);
        socket.on(SOCKET_EVENTS.DEVICE_DISCONNECTED, onDeviceDisconnected);

        //Fired when a ping packet is received from the server.
        socket.io.on("ping", onSocketPing);

        //Fired upon a connection error.
        socket.io.on("error", onSocketError);

        //Fired upon a successful reconnection.
        socket.io.on("reconnect", onSocketReconnect);

        return () => {
            socket.off(SOCKET_EVENTS.CLIPBOARD_RECEIVE, onClipboardReceive);
            socket.off(SOCKET_EVENTS.DEVICES_SNAPSHOT, onDevicesSnapshot);
            socket.off(SOCKET_EVENTS.DEVICE_CONNECTED, onDeviceConnected);
            socket.off(SOCKET_EVENTS.DEVICE_EXISTING, onDeviceExisting);
            socket.off(SOCKET_EVENTS.DEVICE_SEND_INFO, onDeviceSendInfo);
            socket.off(SOCKET_EVENTS.DEVICE_DISCONNECTED, onDeviceDisconnected);
            socket.io.off?.("ping", onSocketPing);
            socket.io.off?.("error", onSocketError);
            socket.io.off?.("reconnect", onSocketReconnect);
        };

        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nativeClipboardStatus]);

    //handle clipboard change 
    const handleCliboardChange = async () => {
        await handleClipboardChange({
            remoteClipboardSuppressionRef,
            setCopiedMsg,
        });
    };

    //listen for clipboard changes
    useEffect(() => {
        if (!shouldUseExpoClipboardListener(Clipsync, Platform.OS, nativeClipboardStatus)) {
            return;
        }

        const listener = clipboard.addClipboardListener(handleCliboardChange);

        return () => {
            listener.remove();
        }

    }, [nativeClipboardStatus]);

    //emit the message via socket to all remote devices
    useEffect(() => {
        if (copiedMsg !== '') {

            //checks if user info is retrieved i.e. socket is connected 
            if (user.hasInfo === true) {
                emitClipboardMessage(socket, copiedMsg);
            }
        }

    }, [copiedMsg]);

    const stopService = () => {
        resetDeviceSnapshotLifecycle(snapshotModeRef);
        socket.emit(SOCKET_EVENTS.DEVICE_DISCONNECT);
        setRemoteDevices(clearRemoteDevicesOnLocalDisconnect);

        //closes socket connection
        socket.close();
    };

    //handles starting and stopping socket service
    const handleService = async () => {
        serviceTouchedRef.current = true;
        if (shouldStartClipboardService({ start, isOnline, socketConnected: socket.connected })) {
            const serviceResult = await startConfiguredClipboardService({
                loadUser: handleUser,
                setStart,
                startService: () => Clipsync?.startService?.(),
                snapshotLifecycle: snapshotModeRef,
            });

            if (serviceResult.started) {
                setNativeClipboardStatus(prevStatus => ({
                    ...prevStatus,
                    syncEnabled: true,
                    configured: true,
                }));
            }
            return;
        }

        if (start) {
            stopService();
            setStart(false);
            setNativeClipboardStatus(prevStatus => ({
                ...prevStatus,
                syncEnabled: false,
            }));
            Clipsync?.stopService?.()
            console.log('service stopped');
            return;
        }

        console.log('service start skipped: offline and socket disconnected');
    }

    const handleSend = () => {
        setText('');
        setCopiedMsg(text);
    }

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.clipboard}>
                <Navbar navigator={navigation} route={route} style={styles.navbar} />
                <View style={styles.server_status}>
                    <Text style={[styles.device_text, styles.status_text]}>Server Status: {serverStatus !== "null" ? ((serverStatus === 'true') ? 'Online🟢' : 'Offline🔴') : null}</Text>
                    {serverStatus === 'null' ? <ButtonThemed
                        text={'check Status'}
                        onPress={checkServerStatus}
                        type='serverStatus'
                    // fontFamily={"JetBrainsMonoLight"}
                    /> : null}
                </View>
                <ButtonThemed
                    text={start ? 'Stop Service' : 'Start Service'}
                    onPress={handleService}
                    type='normal'
                // fontFamily={"JetBrainsMonoLight"}
                />
                <View style={styles.sendInfo}>
                    <TextInput
                        style={styles.input_clip}
                        onChangeText={(e) => setText(e)}
                        value={text}
                        autoCorrect={false}
                    />
                    <Pressable onPress={handleSend}>
                        <Image source={SendIcon} alt="send logo" style={[styles.device_image, styles.input_send]} />
                    </Pressable>
                </View>
                <Text style={styles.heading}>Connected Devices</Text>

                <View className="connected-devices" style={styles.devicesContainer}>
                    {remoteDevices.length !== undefined ? remoteDevices.map((element, idx) => {

                        //connected device details
                        const id = element.device_id;
                        const isMobile = element.isMobile;
                        const device = isMobile ? "Mobile/Tablet" : "Laptop/Desktop";
                        const src = isMobile ? MobileIcon : LaptopIcon;

                        return (
                            <View className="device" key={idx} style={styles.device}>
                                <Image source={src} alt={device} style={styles.device_image} />
                                <Text style={styles.device_text}>{device}</Text>
                            </View >
                        );
                    }) : null
                    }
                </View>
                {isOnline === true ? null : <Offline />}
            </View >
        </SafeAreaView>
    )
};

const styles = StyleSheet.create({
    safeArea: {
        flex: 1
    },
    clipboard: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: '#282828',
    },
    server_status: {
        display: "flex",
        flexDirection: 'row',
        position: 'absolute',
        top: 86,
        right: 2
    },
    status_text: {
        paddingTop: 6
    },
    heading: {
        color: 'white',
        fontSize: 30,
        // fontFamily: "helvetica",
        paddingTop: 20
    },
    device: {
        display: "flex",
        flexDirection: "row",
        alignItems: "center",
        paddingTop: 20
    },
    device_image: {
        width: 50,
        height: 50,

    },
    device_text: {
        fontWeight: "bold",
        paddingLeft: 15,
        color: "white"
    },
    sendInfo: {
        display: 'flex',
        flexDirection: 'row',
        width: 250,
        alignItems: 'center',
        justifyContent: 'center',
        // paddingRight: 20,
        paddingTop: 20,
        width: '100%'
    },
    input_clip: {
        borderStyle: 'solid',
        borderWidth: 2,
        width: '70%',
        marginTop: '2.5%',
        padding: '4.5%',
        borderColor: "grey",
        color: 'white',
        borderRadius: 10,
        marginRight: 6,
        marginLeft: 20
    },
    input_send: {
        marginTop: 7,
    }
})

export default Clipboard;
