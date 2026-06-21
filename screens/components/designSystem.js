import React from 'react';
import { StyleSheet } from 'react-native';
import { Button, Input, Stack, Text, XStack, YStack } from 'tamagui';

export const colors = {
    ink: '#effbf7',
    muted: '#8fa8b2',
    faint: '#58707b',
    bg: '#071017',
    bg2: '#0b1720',
    bg3: '#101f2b',
    stroke: '#244253',
    strokeStrong: '#3b6272',
    cyan: '#37f2d2',
    cyanDeep: '#07856f',
    coral: '#ff6c5f',
    amber: '#ffbf47',
    lime: '#8be870',
    violet: '#a78bfa',
    blue: '#5ec7ff',
};

export const ScreenShell = ({ children, style }) => (
    <YStack style={[styles.screen, style]}>
        <Stack style={[styles.orb, styles.orbOne]} />
        <Stack style={[styles.orb, styles.orbTwo]} />
        {children}
    </YStack>
);

export const Surface = ({ children, style }) => (
    <YStack style={[styles.surface, style]}>
        {children}
    </YStack>
);

export const FieldLabel = ({ children }) => (
    <Text style={styles.fieldLabel}>{children}</Text>
);

export const TextField = ({ text, handleText, ifpass, placeholder }) => (
    <Input
        value={text}
        onChangeText={handleText}
        secureTextEntry={ifpass === true}
        autoCorrect={false}
        autoCapitalize="none"
        placeholder={placeholder}
        placeholderTextColor={colors.faint}
        style={styles.input}
    />
);

export const ActionButton = ({ children, onPress, variant = 'primary', compact = false }) => (
    <Button
        onPress={onPress}
        pressStyle={{ opacity: 0.86, scale: 0.99 }}
        style={[
            styles.button,
            compact ? styles.compactButton : null,
            variant === 'secondary' ? styles.secondaryButton : null,
            variant === 'danger' ? styles.dangerButton : null,
            variant === 'ghost' ? styles.ghostButton : null,
        ]}
    >
        <Text style={[
            styles.buttonText,
            variant === 'secondary' || variant === 'ghost' ? styles.secondaryButtonText : null,
            variant === 'danger' ? styles.dangerButtonText : null,
            compact ? styles.compactButtonText : null,
        ]}>
            {children}
        </Text>
    </Button>
);

export const StatusPill = ({ children, tone = 'neutral', style }) => (
    <XStack
        style={[
            styles.pill,
            tone === 'success' ? styles.successPill : null,
            tone === 'danger' ? styles.dangerPill : null,
            tone === 'warning' ? styles.warningPill : null,
            style,
        ]}
    >
        <Text style={[
            styles.pillText,
            tone === 'success' ? styles.successText : null,
            tone === 'danger' ? styles.dangerText : null,
            tone === 'warning' ? styles.warningText : null,
        ]}>
            {children}
        </Text>
    </XStack>
);

export const SectionHeader = ({ eyebrow, title, children }) => (
    <YStack style={styles.sectionHeader}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.sectionTitle}>{title}</Text>
        {children ? <Text style={styles.sectionCopy}>{children}</Text> : null}
    </YStack>
);

export const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: colors.bg,
        overflow: 'hidden',
    },
    orb: {
        position: 'absolute',
        width: 220,
        height: 220,
        borderRadius: 110,
        opacity: 0.26,
    },
    orbOne: {
        top: -80,
        right: -70,
        backgroundColor: colors.cyan,
    },
    orbTwo: {
        bottom: -90,
        left: -80,
        backgroundColor: colors.violet,
    },
    surface: {
        backgroundColor: 'rgba(12, 27, 38, 0.88)',
        borderColor: colors.stroke,
        borderWidth: 1,
        borderRadius: 28,
        padding: 18,
        shadowColor: '#000000',
        shadowOpacity: 0.38,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 14 },
        elevation: 7,
    },
    fieldLabel: {
        color: colors.muted,
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 0,
        marginBottom: 8,
        marginTop: 14,
        textTransform: 'uppercase',
    },
    input: {
        minHeight: 52,
        width: '100%',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: colors.stroke,
        backgroundColor: '#0a1822',
        color: colors.ink,
        fontSize: 16,
        paddingHorizontal: 16,
    },
    button: {
        minHeight: 54,
        borderRadius: 18,
        backgroundColor: colors.cyan,
        borderColor: '#8dfff0',
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: colors.cyan,
        shadowOpacity: 0.28,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 10 },
        elevation: 4,
    },
    compactButton: {
        minHeight: 40,
        borderRadius: 14,
        paddingHorizontal: 12,
    },
    secondaryButton: {
        backgroundColor: '#102635',
        borderColor: colors.strokeStrong,
        shadowOpacity: 0,
    },
    dangerButton: {
        backgroundColor: '#2b1216',
        borderColor: '#9c3a43',
        shadowColor: colors.coral,
        shadowOpacity: 0.18,
    },
    ghostButton: {
        backgroundColor: 'rgba(255,255,255,0.04)',
        borderColor: 'rgba(255,255,255,0.12)',
        shadowOpacity: 0,
    },
    buttonText: {
        color: '#031714',
        fontSize: 17,
        fontWeight: '900',
        letterSpacing: 0,
    },
    compactButtonText: {
        fontSize: 13,
    },
    secondaryButtonText: {
        color: colors.ink,
    },
    dangerButtonText: {
        color: '#ffd6d2',
    },
    pill: {
        alignSelf: 'flex-start',
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.stroke,
        backgroundColor: '#0b1a25',
        paddingVertical: 7,
        paddingHorizontal: 11,
    },
    successPill: {
        borderColor: '#376f58',
        backgroundColor: '#0b281f',
    },
    dangerPill: {
        borderColor: '#7d3339',
        backgroundColor: '#2b1216',
    },
    warningPill: {
        borderColor: '#80612d',
        backgroundColor: '#2a2112',
    },
    pillText: {
        color: colors.muted,
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 0,
    },
    successText: {
        color: colors.lime,
    },
    dangerText: {
        color: '#ffaaa2',
    },
    warningText: {
        color: colors.amber,
    },
    sectionHeader: {
        gap: 8,
    },
    eyebrow: {
        color: colors.cyan,
        fontSize: 12,
        fontWeight: '900',
        letterSpacing: 0,
        textTransform: 'uppercase',
    },
    sectionTitle: {
        color: colors.ink,
        fontSize: 28,
        lineHeight: 34,
        fontWeight: '900',
        letterSpacing: 0,
    },
    sectionCopy: {
        color: colors.muted,
        fontSize: 15,
        lineHeight: 21,
        letterSpacing: 0,
    },
});
