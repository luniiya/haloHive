import * as React from 'react';
import { View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { formatDeviceUserCode, normalizeDeviceUserCode } from '@halohive/protocol';

import { RoundButton } from '@/components/ui/buttons/RoundButton';
import { ActivitySpinner } from '@/components/ui/feedback/ActivitySpinner';
import { Icon } from '@/components/ui/icons/Icon';
import { Text, TextInput } from '@/components/ui/text/Text';
import { Typography } from '@/constants/Typography';
import {
    decideDeviceAuthRequest,
    fetchDeviceAuthRequest,
    PasswordAuthApiError,
} from '@/sync/api/auth/apiPasswordAuth';
import { t } from '@/text';

import {
    resolveDeviceApproveViewFromError,
    resolveDeviceApproveViewFromInfo,
    type DeviceApproveView,
} from './deviceApproveModel';

export type DeviceApprovePanelProps = Readonly<{
    token: string;
    /** Raw `?code=` from the link, if any. */
    initialCode: string | null;
    /** Keeps the URL in sync with the code being reviewed. */
    onCodeChange?: (normalized: string | null) => void;
    nowMs?: () => number;
}>;

function errorCode(error: unknown): string {
    return error instanceof PasswordAuthApiError ? error.code : 'unknown';
}

/** Signed-in half of `/device`: look up a CLI user code, then approve or deny it. */
export function DeviceApprovePanel(props: DeviceApprovePanelProps): React.ReactElement {
    const styles = stylesheet;
    const { theme } = useUnistyles();
    const { token, onCodeChange } = props;
    const now = props.nowMs ?? Date.now;

    const initialNormalized = normalizeDeviceUserCode(props.initialCode);
    const [code, setCode] = React.useState<string | null>(initialNormalized);
    const [codeInput, setCodeInput] = React.useState(props.initialCode ?? '');
    const [view, setView] = React.useState<DeviceApproveView>(
        initialNormalized
            ? { kind: 'loading' }
            : { kind: 'enter-code', invalidCode: Boolean(props.initialCode && props.initialCode.trim()) },
    );
    const [deciding, setDeciding] = React.useState<'approve' | 'deny' | null>(null);

    React.useEffect(() => {
        if (!code) return;
        let cancelled = false;
        setView({ kind: 'loading' });
        fetchDeviceAuthRequest(token, code)
            .then((info) => {
                if (!cancelled) setView(resolveDeviceApproveViewFromInfo(info, now()));
            })
            .catch((error) => {
                if (!cancelled) setView(resolveDeviceApproveViewFromError(errorCode(error)));
            });
        return () => {
            cancelled = true;
        };
        // `now` is a clock, not an input.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [code, token]);

    const submitCode = () => {
        const normalized = normalizeDeviceUserCode(codeInput);
        if (!normalized) {
            setView({ kind: 'enter-code', invalidCode: true });
            return;
        }
        setCode(normalized);
        onCodeChange?.(normalized);
    };

    const startOver = () => {
        setCode(null);
        setCodeInput('');
        setView({ kind: 'enter-code', invalidCode: false });
        onCodeChange?.(null);
    };

    const decide = async (decision: 'approve' | 'deny') => {
        if (!code || deciding) return;
        setDeciding(decision);
        try {
            await decideDeviceAuthRequest(token, code, decision);
            setView(decision === 'approve' ? { kind: 'approved' } : { kind: 'denied' });
        } catch (error) {
            setView(resolveDeviceApproveViewFromError(errorCode(error)));
        } finally {
            setDeciding(null);
        }
    };

    const heading = (
        <View style={styles.headingBlock}>
            <Text testID="device-approve-title" accessibilityRole="header" style={styles.title}>
                {t('deviceApprove.title')}
            </Text>
            <Text style={styles.subtitle}>{t('deviceApprove.subtitle')}</Text>
        </View>
    );

    if (view.kind === 'enter-code') {
        return (
            <View testID="device-approve" style={styles.panel}>
                {heading}
                <View style={styles.field}>
                    <Text style={styles.label}>{t('deviceApprove.codeLabel')}</Text>
                    <TextInput
                        testID="device-approve-code-input"
                        style={[styles.codeInput, { color: theme.colors.input.text }]}
                        value={codeInput}
                        onChangeText={setCodeInput}
                        placeholder="BCDF-GHJK"
                        placeholderTextColor={theme.colors.input.placeholder}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        returnKeyType="go"
                        onSubmitEditing={submitCode}
                    />
                    {view.invalidCode ? (
                        <Text testID="device-approve-invalid-code" style={[styles.body, { color: theme.colors.status.error }]}>
                            {t('deviceApprove.invalidCode')}
                        </Text>
                    ) : null}
                </View>
                <RoundButton testID="device-approve-lookup" title={t('deviceApprove.lookupButton')} onPress={submitCode} />
            </View>
        );
    }

    if (view.kind === 'loading') {
        return (
            <View testID="device-approve" style={styles.panel}>
                {heading}
                <View style={styles.loadingBlock}>
                    <ActivitySpinner />
                </View>
            </View>
        );
    }

    if (view.kind === 'review') {
        const info = view.info;
        return (
            <View testID="device-approve" style={styles.panel}>
                {heading}
                <View testID="device-approve-review" style={styles.card}>
                    <Text testID="device-approve-code" style={styles.code}>{formatDeviceUserCode(code ?? info.userCode)}</Text>
                    <Text style={styles.body}>{t('deviceApprove.matchHint')}</Text>
                    <View style={styles.detailRows}>
                        <DetailRow label={t('deviceApprove.deviceLabel')} value={info.label ?? t('deviceApprove.unknownDevice')} />
                        {info.requestIp ? <DetailRow label={t('deviceApprove.ipLabel')} value={info.requestIp} /> : null}
                        <DetailRow label={t('deviceApprove.requestedLabel')} value={new Date(info.createdAt).toLocaleString()} />
                    </View>
                </View>
                <View style={styles.buttonStack}>
                    <RoundButton
                        testID="device-approve-approve"
                        title={t('deviceApprove.approveButton')}
                        loading={deciding === 'approve'}
                        disabled={deciding !== null}
                        onPress={() => void decide('approve')}
                    />
                    <RoundButton
                        testID="device-approve-deny"
                        title={t('deviceApprove.denyButton')}
                        display="inverted"
                        loading={deciding === 'deny'}
                        disabled={deciding !== null}
                        onPress={() => void decide('deny')}
                    />
                </View>
            </View>
        );
    }

    const outcome = (() => {
        switch (view.kind) {
            case 'approved':
                return { icon: 'check-circle' as const, title: t('deviceApprove.approvedTitle'), body: t('deviceApprove.approvedBody'), tone: theme.colors.status.connected };
            case 'denied':
                return { icon: 'x-circle' as const, title: t('deviceApprove.deniedTitle'), body: t('deviceApprove.deniedBody'), tone: theme.colors.text.secondary };
            case 'expired':
                return { icon: 'clock' as const, title: t('deviceApprove.expiredTitle'), body: t('deviceApprove.expiredBody'), tone: theme.colors.text.secondary };
            case 'already-used':
                return { icon: 'info' as const, title: t('deviceApprove.alreadyUsedTitle'), body: t('deviceApprove.alreadyUsedBody'), tone: theme.colors.text.secondary };
            case 'not-found':
                return { icon: 'warning' as const, title: t('deviceApprove.notFoundTitle'), body: t('deviceApprove.notFoundBody'), tone: theme.colors.status.error };
            case 'error':
                return { icon: 'warning' as const, title: t('deviceApprove.errorTitle'), body: t('deviceApprove.errorBody'), tone: theme.colors.status.error };
        }
    })();

    return (
        <View testID="device-approve" style={styles.panel}>
            {heading}
            <View testID={`device-approve-outcome-${view.kind}`} style={styles.card}>
                <View style={styles.outcomeHeader}>
                    <Icon name={outcome.icon} size={22} color={outcome.tone} />
                    <Text style={styles.outcomeTitle}>{outcome.title}</Text>
                </View>
                <Text style={styles.body}>{outcome.body}</Text>
            </View>
            {view.kind !== 'approved' ? (
                <RoundButton
                    testID="device-approve-start-over"
                    title={t('deviceApprove.enterAnotherCode')}
                    display="inverted"
                    onPress={startOver}
                />
            ) : null}
        </View>
    );
}

function DetailRow(props: Readonly<{ label: string; value: string }>) {
    const styles = stylesheet;
    return (
        <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>{props.label}</Text>
            <Text style={styles.detailValue} numberOfLines={1}>{props.value}</Text>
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
    field: {
        gap: 6,
    },
    label: {
        ...Typography.default('semiBold'),
        fontSize: 13,
        color: theme.colors.text.secondary,
    },
    codeInput: {
        backgroundColor: theme.colors.input.background,
        borderColor: theme.colors.border.default,
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        minHeight: 52,
        fontSize: 22,
        letterSpacing: 3,
        fontFamily: 'IBMPlexMono-Regular',
        textAlign: 'center',
    },
    loadingBlock: {
        alignItems: 'center',
        paddingVertical: 24,
    },
    card: {
        borderWidth: 1,
        borderColor: theme.colors.border.default,
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 16,
        backgroundColor: theme.colors.surface.base,
        gap: 12,
    },
    code: {
        fontFamily: 'IBMPlexMono-Regular',
        fontSize: 28,
        letterSpacing: 4,
        textAlign: 'center',
        color: theme.colors.text.primary,
    },
    body: {
        ...Typography.default(),
        fontSize: 14,
        lineHeight: 20,
        color: theme.colors.text.secondary,
    },
    detailRows: {
        gap: 8,
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 12,
    },
    detailLabel: {
        ...Typography.default(),
        fontSize: 14,
        color: theme.colors.text.secondary,
    },
    detailValue: {
        ...Typography.default('semiBold'),
        fontSize: 14,
        color: theme.colors.text.primary,
        flexShrink: 1,
        textAlign: 'right',
    },
    buttonStack: {
        gap: 12,
    },
    outcomeHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    outcomeTitle: {
        ...Typography.default('semiBold'),
        fontSize: 18,
        color: theme.colors.text.primary,
    },
}));
