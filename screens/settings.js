import { StyleSheet, Text, View, Dimensions, Pressable, BackHandler, AppState, Platform } from 'react-native';
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from 'react';


//local assets
import { SERVER_URL } from '../config/runtimeConfig';
import Navbar from './components/navbar';
import { SafeAreaView } from 'react-native-safe-area-context';
import Clipsync from '../clipboardModule';
import { setAndroidStatusBarColor } from '../utils/statusBar';


const Settings = ({ navigation, route }) => {
    //change status bar color
    setAndroidStatusBarColor("#181818");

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
        nativeMode: ''
    });
    const isIos = Platform.OS === 'ios';

    //logout response
    const [auth, setAuth] = useState({
        statusCode: '',
        message: ''
    });

    const refreshKeyboardStatus = () => {
        if (!Clipsync?.getKeyboardStatus) {
            return;
        }

        Clipsync.getKeyboardStatus(
            (status) => setKeyboardStatus(status),
            (error) => console.log("Keyboard status error:", error)
        );
    };


    useEffect(() => {
        const setUserInfo = async () => {
            console.log("setUserInfo callled");
            const name = await AsyncStorage.getItem('name');

            if (name === null) {
                console.log('name null');
                try {
                    const response = await fetch(userURL, {
                        method: 'GET',
                        credentials: 'include' //imp
                    })
                    const data = await response.json();

                    console.log(data);

                    // stores the user data in local AsyncStorage
                    await AsyncStorage.setItem("name", data.name);
                    await AsyncStorage.setItem('email', data.email);
                    await AsyncStorage.setItem("id", data._id);

                    // set name and email in react hooks
                    setUsername(data.name);
                    setEmail(data.email);

                    console.log("data added"); //dev test
                }
                catch (error) {
                    console.log("AsyncStorage data storage Error!", error);
                }
            }
            else {
                //set name using local Storage
                setUsername(name);

                //set email using local Storage
                const email = await AsyncStorage.getItem('email');
                setEmail(email);

                console.log("else", name, email);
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
        await AsyncStorage.removeItem('name', (err) => {
            if (!err)
                console.log("name removed successfully!"); //dev test 
        });
        await AsyncStorage.removeItem('email', (err) => {
            if (!err)
                console.log("email removed successfully!"); //dev test
        });

        await AsyncStorage.clear();

        // fetches and get the response from logout 
        const response = await fetch(logoutURL, {
            method: "DELETE",
            credentials: "include",
            headers: {
                'Content-Type': 'application/json'
            }
        });
        //set the response code in Auth
        setAuth(prevVal => ({ ...prevVal, statusCode: response.status }));

        //parses the json request from the response
        const data = await response.json();

        //sets the message from the reponse in Auth
        setAuth(prevVal => ({ ...prevVal, message: data.message }));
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
        if (Clipsync?.openKeyboardSettings) {
            Clipsync.openKeyboardSettings();
        }
    }

    const handleShowKeyboardPicker = () => {
        if (Clipsync?.showKeyboardPicker) {
            Clipsync.showKeyboardPicker();
        }
    }


    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.settings_container}>
                <Navbar navigator={navigation} route={route} />
                <View style={styles.item}>
                    <Text style={styles.settings_heading}>Profile</Text>
                    <Text style={styles.settings_text}>Name: {username}</Text>
                    <Text style={styles.settings_text}>Email: {email}</Text>
                </View>
                <View style={styles.item}>
                    <Text style={styles.settings_heading}>{isIos ? 'iOS Active Sync' : 'Keyboard Sync'}</Text>
                    {isIos ? (
                        <>
                            <Text style={styles.settings_text}>Configured: {keyboardStatus.configured ? 'Yes' : 'No'}</Text>
                            <Text style={styles.settings_text}>Background sync: {keyboardStatus.backgroundCapable ? 'Available' : 'Foreground only'}</Text>
                        </>
                    ) : (
                        <>
                            <Text style={styles.settings_text}>Keyboard enabled: {keyboardStatus.enabled ? 'Yes' : 'No'}</Text>
                            <Text style={styles.settings_text}>Keyboard selected: {keyboardStatus.selected ? 'Yes' : 'No'}</Text>
                        </>
                    )}
                    <Text style={styles.settings_text}>Sync service: {keyboardStatus.syncEnabled ? 'On' : 'Off'}</Text>
                    {keyboardStatus.message ? <Text style={styles.settings_note}>{keyboardStatus.message}</Text> : null}
                    <View style={styles.button_row}>
                        {isIos ? (
                            <Pressable style={styles.settings_button} onPress={handleOpenKeyboardSettings}>
                                <Text style={styles.button_text}>Open App Settings</Text>
                            </Pressable>
                        ) : (
                            <>
                                <Pressable style={styles.settings_button} onPress={handleOpenKeyboardSettings}>
                                    <Text style={styles.button_text}>Enable Keyboard</Text>
                                </Pressable>
                                <Pressable style={styles.settings_button} onPress={handleShowKeyboardPicker}>
                                    <Text style={styles.button_text}>Choose Keyboard</Text>
                                </Pressable>
                            </>
                        )}
                    </View>
                </View>
                <View style={styles.item}>
                    <Pressable onPress={handleLogout}>
                        <Text style={styles.settings_heading}>Logout</Text>
                    </Pressable>
                </View>
                <View style={styles.item}>
                    <Pressable onPress={handleExit}>
                        <Text style={styles.settings_heading}>Exit</Text>
                    </Pressable>
                </View>
                {/* {auth.statusCode == '200' ? null : <Text style={styles.smallTextAlert}>{auth.message}</Text>} */}
                {/* <Text style={styles.settings_text}>hello</Text> */}
                {/* <Image source={app_logo} alt="app logo" style={styles.app_logo} />
             <Pressable onPress={handleSettings}>
                 <Image source={settings_logo} alt="app logo" style={styles.settings_logo} />
             </Pressable> */}
            </View >
        </ SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1
    },
    settings_container: {
        backgroundColor: "#282828",
        flex: 1,
        alignItems: 'center',
        justifyContent: 'flex-start',
        color: "white",
        paddingTop: 80,
    },
    item: {
        paddingTop: 10,
        paddingLeft: 10,
        paddingBottom: 15,
        width: Dimensions.get('window').width,
        borderBottomWidth: 1,
        borderBottomColor: "white",
    },
    settings_heading: {
        color: 'whitesmoke',
        fontSize: 35
    },
    settings_text: {
        color: 'white',
        fontSize: 20,
        paddingTop: 4
    },
    settings_note: {
        color: '#c9fff2',
        fontSize: 15,
        lineHeight: 20,
        paddingTop: 8,
        paddingRight: 18
    },
    button_row: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        paddingTop: 14
    },
    settings_button: {
        borderWidth: 1,
        borderColor: 'white',
        borderRadius: 8,
        paddingVertical: 10,
        paddingHorizontal: 12,
        marginRight: 10,
        marginBottom: 8
    },
    button_text: {
        color: 'white',
        fontSize: 16,
        fontWeight: 'bold'
    },
    smallTextAlert: {
        color: 'red',
        alignSelf: 'center',
        fontSize: 15,
        paddingTop: '5%',
    }
});

export default Settings;
