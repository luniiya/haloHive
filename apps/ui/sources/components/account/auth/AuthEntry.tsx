import * as React from 'react';
import { Pressable, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { SetupStatusResponse } from '@halohive/protocol';

import { useAuth } from '@/auth/context/AuthContext';
import { RoundButton } from '@/components/ui/buttons/RoundButton';
import { ActivitySpinner } from '@/components/ui/feedback/ActivitySpinner';
import { Icon } from '@/components/ui/icons/Icon';
import { Text, TextInput } from '@/components/ui/text/Text';
import { Typography } from '@/constants/Typography';
import {
    fetchSetupStatus,
    loginWithPassword,
    PasswordAuthApiError,
    registerPasswordAccount,
    setupAdminAccount,
} from '@/sync/api/auth/apiPasswordAuth';
import { getActiveServerSnapshot } from '@/sync/domains/server/serverRuntime';
import { t } from '@/text';
import { trackAccountCreated } from '@/track';

import {
    authEntryErrorInvalidatesStatus,
    authEntryNeedsConfirmPassword,
    resolveAuthEntryErrorMessage,
    resolveAuthEntryMode,
    validateAuthEntryForm,
    type AuthEntryMode,
} from './authEntryModel';

const SETUP_STATUS_TIMEOUT_MS = 8_000;

type StatusState =
    | Readonly<{ kind: 'loading' }>
    | Readonly<{ kind: 'unavailable' }>
    | Readonly<{ kind: 'ready'; status: SetupStatusResponse }>;

export type AuthEntryProps = Readonly<{
    /** Called after the token is stored and the app is signed in. */
    onAuthenticated?: () => void;
    /** Optional notice above the form, e.g. "Sign in to approve this device." */
    contextNotice?: string | null;
    testID?: string;
}>;

/**
 * Username/password entry for an unauthenticated visitor. Asks the server whether it still
 * needs its first (admin) account, then shows setup, sign in, or (when the admin opened it)
 * sign-up in the same panel.
 */
export function AuthEntry(props: AuthEntryProps): React.ReactElement {
    const styles = stylesheet;
    const { theme } = useUnistyles();
    const auth = useAuth();
    const { onAuthenticated } = props;

    const [statusState, setStatusState] = React.useState<StatusState>({ kind: 'loading' });
    const [statusNonce, setStatusNonce] = React.useState(0);
    const [requestedMode, setRequestedMode] = React.useState<AuthEntryMode | null>(null);
    const [username, setUsername] = React.useState('');
    const [password, setPassword] = React.useState('');
    const [confirmPassword, setConfirmPassword] = React.useState('');
    const [revealPassword, setRevealPassword] = React.useState(false);
    const [submitting, setSubmitting] = React.useState(false);
    const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
    const passwordRef = React.useRef<any>(null);
    const confirmRef = React.useRef<any>(null);

    React.useEffect(() => {
        let cancelled = false;
        setStatusState((prev) => (prev.kind === 'ready' ? prev : { kind: 'loading' }));
        fetchSetupStatus({ timeoutMs: SETUP_STATUS_TIMEOUT_MS })
            .then((status) => {
                if (!cancelled) setStatusState({ kind: 'ready', status });
            })
            .catch(() => {
                if (!cancelled) setStatusState({ kind: 'unavailable' });
            });
        return () => {
            cancelled = true;
        };
    }, [statusNonce]);

    const serverUrl = (() => {
        const raw = getActiveServerSnapshot()?.serverUrl;
        return raw ? String(raw).trim() : t('status.unknown');
    })();

    if (statusState.kind === 'loading') {
        return (
            <View testID={props.testID ?? 'auth-entry'} style={styles.panel}>
                <View style={styles.loadingBlock}>
                    <ActivitySpinner />
                    <Text testID="auth-entry-loading" style={styles.mutedText}>{t('common.loading')}</Text>
                </View>
            </View>
        );
    }

    if (statusState.kind === 'unavailable') {
        return (
            <View testID={props.testID ?? 'auth-entry'} style={styles.panel}>
                <View testID="auth-entry-server-unavailable" style={styles.noticeCard}>
                    <Text style={styles.noticeTitle}>{t('welcome.serverUnavailableTitle')}</Text>
                    <Text style={styles.mutedText}>{t('welcome.serverUnavailableBody', { serverUrl })}</Text>
                </View>
                <View style={styles.buttonStack}>
                    <RoundButton
                        testID="auth-entry-retry"
                        title={t('common.retry')}
                        onPress={() => setStatusNonce((v) => v + 1)}
                    />
                </View>
            </View>
        );
    }

    const status = statusState.status;
    const mode = resolveAuthEntryMode(status, requestedMode);
    const needsConfirm = authEntryNeedsConfirmPassword(mode);

    const title = mode === 'setup'
        ? t('authEntry.setupTitle')
        : mode === 'register'
            ? t('authEntry.registerTitle')
            : t('authEntry.loginTitle');
    const subtitle = mode === 'setup'
        ? t('authEntry.setupSubtitle')
        : mode === 'register'
            ? t('authEntry.registerSubtitle', { serverUrl })
            : t('authEntry.loginSubtitle', { serverUrl });
    const submitTitle = mode === 'setup'
        ? t('authEntry.setupButton')
        : mode === 'register'
            ? t('authEntry.registerButton')
            : t('authEntry.loginButton');

    const switchMode = (next: AuthEntryMode) => {
        setRequestedMode(next);
        setErrorMessage(null);
        setConfirmPassword('');
    };

    const submit = async () => {
        if (submitting) return;
        const values = { username, password, confirmPassword };
        const invalid = validateAuthEntryForm(mode, values);
        if (invalid) {
            setErrorMessage(invalid);
            return;
        }
        setErrorMessage(null);
        setSubmitting(true);
        try {
            const params = { username: username.trim(), password };
            const result = mode === 'setup'
                ? await setupAdminAccount(params)
                : mode === 'register'
                    ? await registerPasswordAccount(params)
                    : await loginWithPassword(params);
            await auth.login(result.token);
            if (mode !== 'login') trackAccountCreated();
            onAuthenticated?.();
        } catch (error) {
            if (error instanceof PasswordAuthApiError) {
                setErrorMessage(resolveAuthEntryErrorMessage(error.code, error.status));
                if (authEntryErrorInvalidatesStatus(error.code)) {
                    setRequestedMode(null);
                    setStatusNonce((v) => v + 1);
                }
            } else {
                setErrorMessage(t('authEntry.errorGeneric'));
            }
        } finally {
            setSubmitting(false);
        }
    };

    const inputStyle = [styles.input, { color: theme.colors.input.text }];

    return (
        <View testID={props.testID ?? 'auth-entry'} style={styles.panel}>
            <View style={styles.headingBlock}>
                <Text testID="auth-entry-title" accessibilityRole="header" style={styles.title}>{title}</Text>
                <Text testID="auth-entry-subtitle" style={styles.subtitle}>{subtitle}</Text>
            </View>

            {props.contextNotice ? (
                <View testID="auth-entry-context-notice" style={styles.noticeCard}>
                    <Text style={styles.mutedText}>{props.contextNotice}</Text>
                </View>
            ) : null}

            <View style={styles.form}>
                <View style={styles.field}>
                    <Text style={styles.label}>{t('authEntry.usernameLabel')}</Text>
                    <TextInput
                        testID="auth-entry-username"
                        style={inputStyle}
                        value={username}
                        onChangeText={setUsername}
                        placeholder={t('authEntry.usernamePlaceholder')}
                        placeholderTextColor={theme.colors.input.placeholder}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="username"
                        textContentType="username"
                        returnKeyType="next"
                        editable={!submitting}
                        onSubmitEditing={() => passwordRef.current?.focus?.()}
                    />
                </View>

                <View style={styles.field}>
                    <Text style={styles.label}>{t('authEntry.passwordLabel')}</Text>
                    <View style={styles.passwordWrapper}>
                        <TextInput
                            ref={passwordRef}
                            testID="auth-entry-password"
                            style={[...inputStyle, styles.passwordInput]}
                            value={password}
                            onChangeText={setPassword}
                            placeholder={t('authEntry.passwordPlaceholder')}
                            placeholderTextColor={theme.colors.input.placeholder}
                            secureTextEntry={!revealPassword}
                            autoCapitalize="none"
                            autoCorrect={false}
                            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                            textContentType={mode === 'login' ? 'password' : 'newPassword'}
                            returnKeyType={needsConfirm ? 'next' : 'go'}
                            editable={!submitting}
                            onSubmitEditing={() => {
                                if (needsConfirm) confirmRef.current?.focus?.();
                                else void submit();
                            }}
                        />
                        <Pressable
                            testID="auth-entry-reveal-password"
                            accessibilityRole="button"
                            accessibilityLabel={revealPassword ? t('authEntry.hidePassword') : t('authEntry.showPassword')}
                            onPress={() => setRevealPassword((v) => !v)}
                            style={styles.revealButton}
                            hitSlop={8}
                        >
                            <Icon name={revealPassword ? 'eye-slash' : 'eye'} size={20} color={theme.colors.text.secondary} />
                        </Pressable>
                    </View>
                </View>

                {needsConfirm ? (
                    <View style={styles.field}>
                        <Text style={styles.label}>{t('authEntry.confirmPasswordLabel')}</Text>
                        <TextInput
                            ref={confirmRef}
                            testID="auth-entry-confirm-password"
                            style={inputStyle}
                            value={confirmPassword}
                            onChangeText={setConfirmPassword}
                            placeholder={t('authEntry.confirmPasswordPlaceholder')}
                            placeholderTextColor={theme.colors.input.placeholder}
                            secureTextEntry={!revealPassword}
                            autoCapitalize="none"
                            autoCorrect={false}
                            autoComplete="new-password"
                            textContentType="newPassword"
                            returnKeyType="go"
                            editable={!submitting}
                            onSubmitEditing={() => void submit()}
                        />
                    </View>
                ) : null}

                {errorMessage ? (
                    <Text testID="auth-entry-error" accessibilityLiveRegion="polite" style={[styles.errorText, { color: theme.colors.status.error }]}>
                        {errorMessage}
                    </Text>
                ) : null}

                <RoundButton
                    testID="auth-entry-submit"
                    title={submitTitle}
                    loading={submitting}
                    disabled={submitting}
                    onPress={() => void submit()}
                />
            </View>

            {mode === 'login' && status.registration === 'open' ? (
                <Pressable testID="auth-entry-switch-register" accessibilityRole="button" onPress={() => switchMode('register')}>
                    <Text style={[styles.switchText, { color: theme.colors.text.link }]}>{t('authEntry.switchToRegister')}</Text>
                </Pressable>
            ) : null}
            {mode === 'register' ? (
                <Pressable testID="auth-entry-switch-login" accessibilityRole="button" onPress={() => switchMode('login')}>
                    <Text style={[styles.switchText, { color: theme.colors.text.link }]}>{t('authEntry.switchToLogin')}</Text>
                </Pressable>
            ) : null}
            {mode === 'login' && status.registration === 'closed' ? (
                <Text testID="auth-entry-registration-closed" style={styles.footnote}>{t('authEntry.registrationClosedHint')}</Text>
            ) : null}
        </View>
    );
}

const stylesheet = StyleSheet.create((theme) => ({
    panel: {
        width: '100%',
        maxWidth: 440,
        alignSelf: 'center',
        gap: 20,
    },
    loadingBlock: {
        alignItems: 'center',
        gap: 10,
        paddingVertical: 24,
    },
    headingBlock: {
        gap: 6,
    },
    title: {
        ...Typography.default('semiBold'),
        fontSize: 32,
        lineHeight: 38,
        color: theme.colors.text.primary,
    },
    subtitle: {
        ...Typography.default(),
        fontSize: 15,
        lineHeight: 22,
        color: theme.colors.text.secondary,
    },
    noticeCard: {
        borderWidth: 1,
        borderColor: theme.colors.border.default,
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: theme.colors.surface.base,
        gap: 6,
    },
    noticeTitle: {
        ...Typography.default('semiBold'),
        fontSize: 18,
        lineHeight: 24,
        color: theme.colors.text.primary,
    },
    mutedText: {
        ...Typography.default(),
        fontSize: 14,
        lineHeight: 20,
        color: theme.colors.text.secondary,
    },
    form: {
        gap: 14,
    },
    field: {
        gap: 6,
    },
    label: {
        ...Typography.default('semiBold'),
        fontSize: 13,
        color: theme.colors.text.secondary,
    },
    input: {
        backgroundColor: theme.colors.input.background,
        borderColor: theme.colors.border.default,
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 16,
        minHeight: 48,
    },
    passwordWrapper: {
        position: 'relative',
        justifyContent: 'center',
    },
    passwordInput: {
        paddingRight: 48,
    },
    revealButton: {
        position: 'absolute',
        right: 10,
        top: 0,
        bottom: 0,
        justifyContent: 'center',
        paddingHorizontal: 6,
    },
    errorText: {
        ...Typography.default(),
        fontSize: 14,
        lineHeight: 20,
    },
    buttonStack: {
        gap: 12,
    },
    switchText: {
        ...Typography.default('semiBold'),
        fontSize: 14,
        textAlign: 'center',
    },
    footnote: {
        ...Typography.default(),
        fontSize: 13,
        lineHeight: 18,
        textAlign: 'center',
        color: theme.colors.text.tertiary,
    },
}));
