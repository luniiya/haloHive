import * as React from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native-unistyles';

import { formatDeviceUserCode } from '@halohive/protocol';

import { useAuth } from '@/auth/context/AuthContext';
import { AuthEntry } from '@/components/account/auth/AuthEntry';
import { DeviceApprovePanel } from '@/components/account/auth/DeviceApprovePanel';
import { UnauthenticatedSplitShell } from '@/components/onboarding/unauthShell';
import { t } from '@/text';

const ignoreBrandHeroGetStarted = () => undefined;

/**
 * `/device?code=BCDF-GHJK`: approve a CLI device login. Public route: a signed-out visitor
 * signs in right here and the approval panel takes over without leaving the page.
 */
export default function DeviceApproveRoute() {
    const auth = useAuth();
    const router = useRouter();
    const params = useLocalSearchParams<{ code?: string | string[] }>();
    const rawCode = typeof params.code === 'string' ? params.code : Array.isArray(params.code) ? (params.code[0] ?? null) : null;
    const token = auth.isAuthenticated ? auth.credentials?.token ?? null : null;

    // Signed in: this is a short form inside the app, so it gets the plain page, not the sign-in hero.
    if (token) {
        return (
            <ScrollView testID="device-approve-page" style={styles.page} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
                <View style={styles.body}>
                    <DeviceApprovePanel
                        key={token}
                        token={token}
                        initialCode={rawCode}
                        onCodeChange={(normalized) => {
                            router.setParams({ code: normalized ? formatDeviceUserCode(normalized) : undefined });
                        }}
                    />
                </View>
            </ScrollView>
        );
    }

    return (
        <UnauthenticatedSplitShell
            stepId={token ? 'device-approve' : 'device-sign-in'}
            isWelcomeStep={false}
            allowMobileBrandHero={false}
            onBrandHeroGetStarted={ignoreBrandHeroGetStarted}
            onBack={token ? () => router.replace('/') : undefined}
            testID="unauth-shell-route-device"
        >
            <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
                <View style={styles.body}>
                    {token ? (
                        <DeviceApprovePanel
                            key={token}
                            token={token}
                            initialCode={rawCode}
                            onCodeChange={(normalized) => {
                                router.setParams({ code: normalized ? formatDeviceUserCode(normalized) : undefined });
                            }}
                        />
                    ) : (
                        <AuthEntry
                            testID="device-auth-entry"
                            contextNotice={t('deviceApprove.signInFirst')}
                        />
                    )}
                </View>
            </ScrollView>
        </UnauthenticatedSplitShell>
    );
}

const styles = StyleSheet.create((theme) => ({
    page: {
        flex: 1,
        width: '100%',
        backgroundColor: theme.colors.surface.base,
    },
    scroll: {
        flex: 1,
        width: '100%',
    },
    scrollContent: {
        flexGrow: 1,
        justifyContent: 'center',
        paddingVertical: 24,
    },
    body: {
        width: '100%',
        alignItems: 'center',
    },
}));
