import * as React from 'react';
import { View, Pressable, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';
import { t } from '@/text';
import { Text } from '@/components/ui/text/Text';
import { Icon } from '@/components/ui/icons/Icon';
import { resolveSidebarPrimaryColors } from '@/components/navigation/shell/sidebarSurface';

const stylesheet = StyleSheet.create(() => ({
    container: {
        position: 'absolute',
        left: 14,
        right: 14,
    },
    button: {
        borderRadius: 999,
        flexDirection: 'row',
        gap: 8,
        paddingVertical: 11,
        paddingHorizontal: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    text: {
        fontSize: 15,
        fontWeight: '600',
    },
}));

/** The sidebar's primary action: a full-width pill pinned to the bottom. */
export const FABWide = React.memo(({ onPress }: { onPress: () => void }) => {
    const styles = stylesheet;
    const { theme } = useUnistyles();
    const safeArea = useSafeAreaInsets();
    const colors = resolveSidebarPrimaryColors(theme.dark);
    const shadow = Platform.OS === 'web'
        ? ({ boxShadow: colors.shadow } as object)
        : { shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 4 };
    return (
        <View style={[styles.container, { bottom: safeArea.bottom + 14 }]}>
            <Pressable
                testID="sidebar-new-session-button"
                style={({ pressed }) => [styles.button, shadow, { backgroundColor: pressed ? colors.pressedFill : colors.fill }]}
                onPress={onPress}
            >
                <Icon name="plus" size={18} color={colors.ink} />
                <Text style={[styles.text, { color: colors.ink }]}>{t('newSession.title')}</Text>
            </Pressable>
        </View>
    );
});
