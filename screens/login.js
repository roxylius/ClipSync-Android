import { useState, useEffect } from 'react';
import { StyleSheet, Linking, StatusBar, ScrollView, Platform } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { SERVER_URL } from '../config/runtimeConfig';
import { useIsConnected } from 'react-native-offline';



//components
import ButtonThemed from './components/button.js';
import Input from './components/input.js';
import Offline from './components/offline.js';
import { FieldLabel, ScreenShell, StatusPill, Surface, colors } from './components/designSystem.js';

const LOGIN_FAILURE_MESSAGE = 'Login failed. Please try again.';

const scheduleRelease = (release, delayMs) => {
    if (typeof release === 'function') {
        setTimeout(release, delayMs);
    }
};

export const submitLoginRequest = async ({
    email,
    password,
    fetchImpl = fetch,
    serverUrl = SERVER_URL,
    setAuth,
    log = console.log,
} = {}) => {
    try {
        const response = await fetchImpl(serverUrl + '/api/login', {
            method: 'POST',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ email, password })
        });

        let data;
        try {
            data = await response.json();
        } catch (error) {
            log('Login response parse failed:', error);
            setAuth({ statusCode: '0', message: LOGIN_FAILURE_MESSAGE });
            return {
                ok: false,
                reason: 'invalid_json',
                error,
            };
        }

        const statusCode = String(response.status);
        setAuth({
            statusCode,
            message: data?.message ?? LOGIN_FAILURE_MESSAGE,
        });
        return {
            ok: statusCode === '200',
            status: response.status,
            data,
        };
    } catch (error) {
        log('Login request failed:', error);
        setAuth({ statusCode: '0', message: LOGIN_FAILURE_MESSAGE });
        return {
            ok: false,
            reason: 'request_failed',
            error,
        };
    }
};


const Login = ({ navigation }) => {

    //set statusbar color to color of container default color
    useEffect(() => {
        if (Platform.OS === 'android') {
            StatusBar.setBackgroundColor(colors.bg);
        }
    }, [])

    //const internet status function
    const isOnline = useIsConnected();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [auth, setAuth] = useState({
        statusCode: '',
        message: ''
    });


    const handleLogin = async (release) => {

        if (email == '' && password == '') {
            setAuth({ statusCode: '401', message: 'Enter Login details!' });

            //timeout on button progress
            scheduleRelease(release, 30);
        }
        else if (email == '') {
            setAuth({ statusCode: '401', message: 'Enter Email Address!' });

            //timeout on button progress
            scheduleRelease(release, 30);
        }
        else if (password == '') {
            setAuth({ statusCode: '401', message: 'Enter Password!' });

            //timeout on button progress
            scheduleRelease(release, 30);
        }
        else {
            console.log(SERVER_URL);

            //timeout on button progress
            scheduleRelease(release, 10 * 1000); //10 seconds

            try {
                const url = await Linking.getInitialURL();
                console.log('Current URL:', url);
            } catch (error) {
                console.log('Unable to read initial URL:', error);
            }
            console.log(JSON.stringify({ email, password }));

            await submitLoginRequest({
                email,
                password,
                setAuth,
            });
        }
    };

    useEffect(() => {
        if (auth.statusCode == '200') {
            console.log(auth);
            navigation.navigate('home');
        }
    }, [auth])

    // const [loaded] = useFonts({
    // 'JetBrainsMonoLight': require('../assets/fonts/Helvetica Neue Medium.ttf'),
    // 'Roboto': require("../assets/fonts/RobotoMono-Light.ttf"),
    // });

    // if (!loaded) {
    //     return null;
    // }



    return (
        <ScreenShell>
            <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <YStack style={styles.hero}>
                    <StatusPill tone="success">Secure clipboard relay</StatusPill>
                    <Text style={styles.brand}>ClipSync Orbit</Text>
                    <Text style={styles.heading}>Welcome back</Text>
                    <Text style={styles.subheading}>Resume your private sync lane across Android, desktop, and the keyboard service.</Text>
                </YStack>

                <Surface style={styles.loginform}>
                    <FieldLabel>Email</FieldLabel>
                    <Input text={email} handleText={text => setEmail(text)} placeholder="you@example.com" />

                    <FieldLabel>Password</FieldLabel>
                    <Input text={password} ifpass={true} handleText={text => setPassword(text)} placeholder="Private password" />

                    {auth.statusCode == '200' || auth.message === '' ? null : (
                        <StatusPill tone="danger" style={styles.alertPill}>{auth.message}</StatusPill>
                    )}

                    <YStack style={styles.actionBlock}>
                        <ButtonThemed text='Login' onPress={handleLogin} type='localAuth' />
                        <XStack style={styles.switchRow}>
                            <Text style={styles.smallText}>Need a room?</Text>
                            <Text style={styles.smallTextlink} onPress={() => { navigation.navigate("signup") }}>Create account</Text>
                        </XStack>
                    </YStack>
                </Surface>
            </ScrollView>
            {isOnline ? null : <Offline />}
        </ScreenShell>
    );
}

const styles = StyleSheet.create({
    scrollContent: {
        flexGrow: 1,
        justifyContent: 'center',
        padding: 20,
        paddingTop: 42,
        paddingBottom: 34,
    },
    hero: {
        gap: 10,
        marginBottom: 20,
    },
    brand: {
        color: colors.cyan,
        fontSize: 14,
        fontWeight: '900',
        letterSpacing: 0,
        textTransform: 'uppercase',
    },
    heading: {
        color: colors.ink,
        fontSize: 38,
        lineHeight: 43,
        fontWeight: '900',
        letterSpacing: 0,
    },
    subheading: {
        color: colors.muted,
        fontSize: 16,
        lineHeight: 22,
        maxWidth: 340,
    },
    loginform: {
        gap: 2,
    },
    smallText: {
        color: colors.muted,
        fontSize: 15,
    },
    smallTextlink: {
        color: colors.cyan,
        fontSize: 15,
        fontWeight: '900',
    },
    actionBlock: {
        gap: 15,
        marginTop: 20,
    },
    switchRow: {
        alignSelf: 'center',
        alignItems: 'center',
        gap: 8,
    },
    alertPill: {
        marginTop: 14,
    }
});



export default Login;
