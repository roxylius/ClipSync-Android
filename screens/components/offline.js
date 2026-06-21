import { StyleSheet } from 'react-native';
import { Text, XStack } from 'tamagui';
import { colors } from './designSystem';


//recieves navigator from clipboard.js
const Offline = () => {

    return (
        <XStack style={styles.topNav}>
            <Text style={styles.text}>Offline mode</Text>
        </XStack >);
};

const styles = new StyleSheet.create({
    topNav: {
        left: 0,
        right: 0,
        bottom: 14,
        minHeight: 48,
        marginHorizontal: 18,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#7d3339',
        backgroundColor: '#2b1216',
        position: 'absolute',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 30,
    },
    text: {
        fontWeight: '900',
        color: colors.coral,
        fontSize: 15,
    }
});

export default Offline;
