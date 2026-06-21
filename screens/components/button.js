import { StyleSheet } from "react-native";
import { ThemedButton } from "react-native-really-awesome-button";
import { FontAwesome } from '@expo/vector-icons';
import { ActionButton, colors } from './designSystem';

function ButtonThemed({ text, onPress, type, fontFamily }) {
    const handlePress = () => {
        if (typeof onPress === 'function') {
            onPress(() => undefined);
        }
    };

    if (type == 'serverStatus') {
        return (
            <ThemedButton
                name="bruce"
                type="secondary"
                width={132}
                height={38}
                textSize={14}
                paddingHorizontal={0}
                backgroundColor={colors.cyan}
                backgroundDarker={colors.cyanDeep}
                backgroundShadow="#0a4f45"
                textColor="#031714"
                progress
                onPress={onPress}
            >
                {text}
            </ThemedButton>
        )
    }
    else if (type == 'localAuth') {
        return <ActionButton onPress={handlePress}>{text}</ActionButton>
    }
    else if (type == 'google' || type == 'github') {
        // console.log(true);
        return <ActionButton variant="secondary" onPress={handlePress}><FontAwesome name={type} size={18} style={styles.icon} /> {text}</ActionButton>
    }
    else {
        // console.log(false)
        return <ActionButton variant={text === 'Stop Service' ? 'danger' : 'primary'} onPress={handlePress}>{text}</ActionButton>
    }

};

const styles = StyleSheet.create({
    button: {
        marginTop: '8%',
        alignSelf: "center",
    },
    icon: {
        color: colors.ink,
        paddingRight: 8
    }
});

export default ButtonThemed;
