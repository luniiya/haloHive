import * as React from 'react';
import { View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { Text } from '@/components/ui/text/Text';
import { Typography } from '@/constants/Typography';
import { Icon } from '@/components/ui/icons/Icon';

export type WelcomeFooterLinksProps = Readonly<{
    variant: 'desktop' | 'mobile';
    retentionSummary?: string | null;
    onOpenRelayCustomFlow?: () => void;
}>;

/**
 * Welcome-step-only footer rendered at the bottom of the workflow pane.
 * Shows the optional server retention disclosure. There are no outbound docs or community links:
 * the only server is the one the owner runs.
 */
export const WelcomeFooterLinks = React.memo(function WelcomeFooterLinks(props: WelcomeFooterLinksProps) {
    const { theme } = useUnistyles();
    const styles = stylesheet;

    const labelColor = { color: theme.colors.text.secondary };
    const isMobile = props.variant === 'mobile';

    if (!props.retentionSummary) return null;

    return (
        <View
            style={isMobile ? styles.containerMobile : styles.containerDesktop}
            testID="welcome-footer-links"
        >
            <View
                testID="welcome-footer-retention"
                accessibilityRole="text"
                style={styles.retentionRow}
            >
                <Icon
                    testID="welcome-footer-retention-icon"
                    name="clock-counter-clockwise"
                    size={14}
                    color={labelColor.color}
                    style={styles.retentionIcon}
                />
                <Text style={[styles.label, labelColor, styles.retentionText]}>
                    {props.retentionSummary}
                </Text>
            </View>
        </View>
    );
});

const stylesheet = StyleSheet.create(() => ({
    containerDesktop: {
        width: '100%',
        flexDirection: 'column',
        alignItems: 'stretch',
        paddingTop: 20,
        paddingBottom: 28,
        gap: 14,
    },
    containerMobile: {
        width: '100%',
        flexDirection: 'column',
        alignItems: 'stretch',
        gap: 14,
        paddingTop: 18,
    },
    retentionRow: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 7,
    },
    retentionText: {
        flex: 1,
        minWidth: 0,
    },
    retentionIcon: {
        marginTop: 2,
    },
    label: {
        ...Typography.default(),
        fontSize: 13,
        lineHeight: 18,
    },
}));
