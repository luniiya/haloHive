import * as React from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';
import type { PkceCodes } from '@/utils/auth/oauthCore';
import { t } from '@/text';
import { Text } from '@/components/ui/text/Text';

const TERMINAL_PROMPT = '$ ';

const styles = StyleSheet.create((theme) => ({
    unsupportedContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
        backgroundColor: theme.colors.surface.base,
    },
    unsupportedTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: theme.colors.text.primary,
        marginBottom: 20,
    },
    unsupportedText: {
        fontSize: 14,
        color: theme.colors.text.secondary,
        textAlign: 'center',
        marginBottom: 24,
    },
    terminalContainer: {
        backgroundColor: theme.colors.surface.inset,
        borderRadius: 8,
        padding: 16,
        minWidth: 280,
        borderWidth: 1,
        borderColor: theme.colors.border.modal,
    },
    terminalPrompt: {
        fontFamily: 'monospace',
        fontSize: 14,
        color: theme.colors.state.success.foreground,
    },
    terminalCommand: {
        fontFamily: 'monospace',
        fontSize: 14,
        color: theme.colors.text.primary,
    },
}));

export type OAuthViewConfig = {
    authUrl: (pkce: PkceCodes, state: string, redirectUri: string) => string;
    tokenExchange: (code: string, verifier: string, state: string) => Promise<unknown>;
    onSuccess?: (tokens: unknown) => void;
    onError?: (error: string) => void;
    redirectUri?: string;
    backgroundColor?: string;
};

export const OAuthViewUnsupported = React.memo((props: {
    name: string;
    command?: string;
}) => {
    const command = props.command || t('connect.unsupported.command', { name: props.name.toLowerCase() });

    return (
        <View style={styles.unsupportedContainer}>
            <Text style={styles.unsupportedTitle}>{t('connect.unsupported.connectTitle', { name: props.name })}</Text>
            <Text style={styles.unsupportedText}>
                {t('connect.unsupported.runCommandInTerminal')}
            </Text>
            <View style={styles.terminalContainer}>
                <Text style={styles.terminalCommand}>
                    <Text style={styles.terminalPrompt}>{TERMINAL_PROMPT}</Text>
                    {command}
                </Text>
            </View>
        </View>
    );
});

/**
 * Embedded OAuth needs a native WebView, which the web app does not have; the browser/paste flows
 * cover web. This keeps the embedded entry point rendering the CLI fallback.
 */
export const OAuthView = React.memo((props: {
    name: string;
    command?: string;
    backgroundColor?: string;
    foregroundColor?: string;
    config: OAuthViewConfig;
}) => <OAuthViewUnsupported name={props.name} command={props.command} />);
