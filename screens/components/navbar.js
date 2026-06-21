import { StyleSheet, Image, Pressable } from 'react-native';
import { XStack } from 'tamagui';
import { colors } from './designSystem';

//local assets
const app_logo = require('../../assets/icon@2.6.png');
const settings_logo = require('../../assets/images/setting.png');
const back_logo = require('../../assets/images/back.png');


//recieves navigator from clipboard.js
const Navbar = ({ navigator, route }) => {
    const isHome = route?.name === 'home';

    //handle settings route
    const handleSettings = () => {
        console.log("settings image clicked");
        if (route.name === 'home')
            navigator.navigate("settings");
        else
            navigator.navigate('home');
    }

    //handle home route

    return (
        <XStack style={styles.topNav}>
            <XStack style={styles.brandGroup}>
                <Image source={app_logo} alt="app logo" style={styles.app_logo} resizeMode="contain" />
            </XStack>
            <Pressable
                onPress={handleSettings}
                accessibilityRole="button"
                accessibilityLabel={isHome ? 'Open settings' : 'Back to home'}
                hitSlop={12}
                style={styles.iconButton}
            >
                <Image source={isHome ? settings_logo : back_logo} alt="navigation icon" style={styles.settings_logo} />
            </Pressable>
        </XStack >);
};

const styles = new StyleSheet.create({
    topNav: {
        left: 0,
        right: 0,
        top: 0,
        height: 78,
        backgroundColor: "rgba(7, 16, 23, 0.96)",
        position: 'absolute',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: "space-between",
        borderBottomWidth: 1,
        borderBottomColor: colors.stroke,
        paddingHorizontal: 16,
        zIndex: 20,
    },
    brandGroup: {
        alignItems: 'center',
    },
    app_logo: {
        width: 48,
        height: 48,
        borderRadius: 14,
    },
    iconButton: {
        minWidth: 48,
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 24,
    },
    settings_logo: {
        width: 32,
        height: 32,
        opacity: 0.9,
    }
});

export default Navbar;
