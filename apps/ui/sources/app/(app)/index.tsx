import { useAuth } from "@/auth/context/AuthContext";
import { View } from 'react-native';
import * as React from 'react';
import { useRouter, useLocalSearchParams } from "expo-router";
import { StyleSheet } from "react-native-unistyles";
import { MainView } from "@/components/navigation/shell/MainView";
import { fireAndForget } from "@/utils/system/fireAndForget";
import { getServerRetentionPolicy } from '@/sync/api/capabilities/serverRetentionPolicyClient';
import { formatServerRetentionDisclosure } from '@/sync/domains/server/retention/formatServerRetentionPolicy';
import { isAuthenticatedRootDeepLinkRedirectAllowed } from "@/auth/routing/isAuthenticatedRootDeepLinkRedirectAllowed";
import { buildScopedSessionRouteHref } from "@/hooks/session/sessionRouteServerScope";
import { AuthEntry } from "@/components/account/auth/AuthEntry";
import { UnauthenticatedSplitShell, useApplyBrandHeroSeen } from "@/components/onboarding/unauthShell";

export default function Home() {
    const auth = useAuth();
    if (!auth.isAuthenticated) {
        return <NotAuthenticated />;
    }
    return (
        <Authenticated />
    )
}

function Authenticated() {
    const params = useLocalSearchParams<{
        id?: string | string[];
        serverId?: string | string[];
        messageId?: string | string[];
        jumpChildId?: string | string[];
    }>();
    const router = useRouter();

    const sessionId = typeof params.id === 'string' ? params.id : Array.isArray(params.id) ? (params.id[0] ?? null) : null;
    const serverId = typeof params.serverId === 'string' ? params.serverId : Array.isArray(params.serverId) ? (params.serverId[0] ?? null) : null;
    const messageId = typeof params.messageId === 'string' ? params.messageId : Array.isArray(params.messageId) ? (params.messageId[0] ?? null) : null;
    const jumpChildId = typeof params.jumpChildId === 'string' ? params.jumpChildId : Array.isArray(params.jumpChildId) ? (params.jumpChildId[0] ?? null) : null;

    React.useEffect(() => {
        const sid = String(sessionId ?? '').trim();
        if (!sid) return;
        if (!isAuthenticatedRootDeepLinkRedirectAllowed()) return;
        const normalizedServerId = String(serverId ?? '').trim() || null;
        const mid = String(messageId ?? '').trim();
        const child = String(jumpChildId ?? '').trim();

        const href = buildScopedSessionRouteHref({
            sessionId: sid,
            serverId: normalizedServerId,
            suffix: mid ? `/message/${encodeURIComponent(mid)}` : '',
            query: child ? { jumpChildId: child } : undefined,
        });
        router.replace(href);
    }, [jumpChildId, messageId, router, serverId, sessionId]);


    return <MainView variant="phone" />;
}

function NotAuthenticated() {
    const applyBrandHeroSeen = useApplyBrandHeroSeen();
    const [retentionSummary, setRetentionSummary] = React.useState<string | null>(null);

    React.useEffect(() => {
        let mounted = true;
        fireAndForget((async () => {
            const retentionPolicy = await getServerRetentionPolicy();
            if (mounted) setRetentionSummary(formatServerRetentionDisclosure(retentionPolicy));
        })(), { tag: 'welcome.retentionPolicy' });
        return () => {
            mounted = false;
        };
    }, []);

    return (
        <UnauthenticatedSplitShell
            stepId="welcome"
            isWelcomeStep
            allowMobileBrandHero
            onBrandHeroGetStarted={applyBrandHeroSeen}
            retentionSummary={retentionSummary}
            testID="unauth-shell-route-welcome"
        >
            <View style={styles.welcomeBody}>
                <AuthEntry />
            </View>
        </UnauthenticatedSplitShell>
    );
}

const styles = StyleSheet.create((theme) => ({
    // NotAuthenticated styles
    welcomeBody: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
    },
}));
