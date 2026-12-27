import * as React from 'react';
import { Platform, View } from 'react-native';
import { useLocalSettingMutable } from '@/sync/domains/state/storage';
import { useRouter } from 'expo-router';
import { useHeaderHeight } from '@/utils/platform/responsive';
import { VoiceSurface } from '@/components/voice/surface/VoiceSurface';
import { MainView } from './MainView';
import { StyleSheet } from 'react-native-unistyles';
import { PopoverScope } from '@/components/ui/popover';
import { useFeatureEnabled } from '@/hooks/server/useFeatureEnabled';
import { fireAndForget } from '@/utils/system/fireAndForget';
import { runGuardedNavigation } from '@/utils/navigation/runGuardedNavigation';
import { DesktopSidebarChrome } from './desktopChrome/DesktopSidebarChrome';
import { useSidebarHeaderActions } from './desktopChrome/useSidebarHeaderActions';
import { useChromeSafeAreaInsets } from '@/components/ui/layout/useChromeSafeAreaInsets';
import type { InboxSummary } from '@/hooks/inbox/useInboxSummary';

export type SidebarViewProps = Readonly<{
    sidebarWidthPx?: number | null;
    inboxSummary?: InboxSummary | null;
    inboxEnabled?: boolean;
}>;

const stylesheet = StyleSheet.create(() => ({
    container: {
        flex: 1,
        // No border. This drew a hairline on all FOUR sides of the sidebar, so the top,
        // bottom and left strokes ran along the window edge for no reason, and the right
        // stroke doubled the drawer's own divider at the seam.
        // Transparent: the floating sidebar card behind it is the surface.
        overflow: 'visible',
    },
}));

export const SidebarView = React.memo((props: SidebarViewProps) => {
    const styles = stylesheet;
    const safeArea = useChromeSafeAreaInsets();
    const router = useRouter();
    const headerHeight = useHeaderHeight();
    const popoverBoundaryRef = React.useRef<any>(null);
    const voiceEnabled = useFeatureEnabled('voice');
    const { headerActions, renderHeaderOverflowVisual } = useSidebarHeaderActions();
    const [, setSidebarCollapsed] = useLocalSettingMutable('sidebarCollapsed');
    const handleCollapse = React.useCallback(() => setSidebarCollapsed(true), [setSidebarCollapsed]);

    const handleHome = React.useCallback(() => {
        const result = runGuardedNavigation(() => router.push('/'));
        if (result !== true) {
            fireAndForget(result, { tag: 'SidebarView.nav.home' });
        }
    }, [router]);

    return (
        <View testID="sidebar-view" ref={popoverBoundaryRef} style={[styles.container, { paddingTop: safeArea.top }]}>
            <PopoverScope boundaryRef={popoverBoundaryRef}>
                <DesktopSidebarChrome
                    sidebarWidthPx={props.sidebarWidthPx ?? null}
                    headerHeightPx={headerHeight}
                    onPressHome={handleHome}
                    onPressCollapse={Platform.OS === 'web' ? handleCollapse : undefined}
                    headerActions={headerActions}
                    renderHeaderOverflowVisual={renderHeaderOverflowVisual}
                    popoverBoundaryRef={popoverBoundaryRef}
                    inboxSummary={props.inboxSummary}
                    inboxEnabled={props.inboxEnabled}
                />
                {voiceEnabled ? <VoiceSurface variant="sidebar" /> : null}
                <MainView variant="sidebar" />
            </PopoverScope>
        </View>
    );
});
