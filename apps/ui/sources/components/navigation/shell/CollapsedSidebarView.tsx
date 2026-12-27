import * as React from 'react';
import { Platform, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';
import { useLocalSettingMutable } from '@/sync/domains/state/storage';
import { useChromeSafeAreaInsets } from '@/components/ui/layout/useChromeSafeAreaInsets';
import { useHeaderHeight } from '@/utils/platform/responsive';
import { t } from '@/text';
import { SidebarExpandIcon } from './SidebarIcons';
import { SidebarLogoButton } from './SidebarLogoButton';
import {
    DESKTOP_SIDEBAR_CHROME_COLLAPSED_HORIZONTAL_PADDING_PX,
    DESKTOP_SIDEBAR_CHROME_COLLAPSED_VERTICAL_GAP_PX,
    DESKTOP_SIDEBAR_CHROME_ICON_GLYPH_SIZE_PX,
} from './desktopChrome/desktopChromeMetrics';
import { runGuardedNavigation } from '@/utils/navigation/runGuardedNavigation';
import { fireAndForget } from '@/utils/system/fireAndForget';
import { ActionOperationActivityButton } from '@/components/inbox/actionOperations/ActionOperationActivityButton';
import { InboxPopoverButton } from '@/components/inbox/InboxPopoverButton';
import { UpdatesEntry } from '@/components/updates/UpdatesPopoverButton';
import type { InboxSummary } from '@/hooks/inbox/useInboxSummary';
import { Icon } from '@/components/ui/icons/Icon';
import {
    shouldForceFreshNewSessionEntryFromPressEvent,
    useResolveNewSessionOrdinaryEntryRoute,
} from '@/components/sessions/new/navigation/newSessionOrdinaryEntryRoute';
import { resolveSidebarCardContentWidthPx, resolveSidebarPrimaryColors, SIDEBAR_CARD_RADIUS_PX } from './sidebarSurface';
import { SIDEBAR_COLLAPSED_WIDTH_PX } from './sidebarSizing';

const NEW_SESSION_BUTTON_PX = 44;
/** Same gap below the button as on its sides: the rail's inner width (card minus its 1px borders) less the button. */
const NEW_SESSION_BUTTON_GAP_PX = (resolveSidebarCardContentWidthPx(SIDEBAR_COLLAPSED_WIDTH_PX) - 2 - NEW_SESSION_BUTTON_PX) / 2;

export type CollapsedSidebarViewProps = Readonly<{
    focusModeActive?: boolean;
    onExitFocusMode?: () => void;
    onRequestExpand?: () => void;
    inboxSummary?: InboxSummary | null;
    inboxEnabled?: boolean;
}>;

const styles = StyleSheet.create((theme) => ({
    container: {
        flex: 1,
        // Transparent: the floating sidebar card behind it is the surface.
        paddingHorizontal: DESKTOP_SIDEBAR_CHROME_COLLAPSED_HORIZONTAL_PADDING_PX,
        gap: DESKTOP_SIDEBAR_CHROME_COLLAPSED_VERTICAL_GAP_PX,
    },
    chrome: {
        alignItems: 'center',
        gap: DESKTOP_SIDEBAR_CHROME_COLLAPSED_VERTICAL_GAP_PX,
        paddingTop: 12,
    },
    button: {
        alignItems: 'center',
        justifyContent: 'center',
        width: 40,
        height: 32,
    },
    logoButton: {
        alignItems: 'center',
        justifyContent: 'center',
        width: 40,
        height: 40,
        marginBottom: 4,
    },
    newSessionButton: {
        position: 'absolute',
        alignSelf: 'center',
        width: NEW_SESSION_BUTTON_PX,
        height: NEW_SESSION_BUTTON_PX,
        // A rounded square whose corner is nested in the card's corner.
        borderRadius: SIDEBAR_CARD_RADIUS_PX - NEW_SESSION_BUTTON_GAP_PX,
        alignItems: 'center',
        justifyContent: 'center',
    },
}));

export const CollapsedSidebarView = React.memo((props: CollapsedSidebarViewProps) => {
    const { focusModeActive = false, onExitFocusMode, onRequestExpand } = props;
    const [, setSidebarCollapsed] = useLocalSettingMutable('sidebarCollapsed');
    const router = useRouter();
    const safeArea = useChromeSafeAreaInsets();
    const headerHeight = useHeaderHeight();
    const { theme } = useUnistyles();
    const primary = resolveSidebarPrimaryColors(theme.dark);
    const resolveNewSessionRoute = useResolveNewSessionOrdinaryEntryRoute();

    const handleNewSession = React.useCallback((event?: unknown) => {
        const { draftId, draftOrigin } = resolveNewSessionRoute({
            forceFresh: shouldForceFreshNewSessionEntryFromPressEvent(event),
        });
        router.push({ pathname: '/new', params: { draftId, draftOrigin } });
    }, [resolveNewSessionRoute, router]);

    const handleExpand = React.useCallback(() => {
        if (onRequestExpand) {
            onRequestExpand();
            return;
        }
        setSidebarCollapsed(false);
    }, [onRequestExpand, setSidebarCollapsed]);

    const handleHome = React.useCallback(() => {
        if (focusModeActive) {
            onExitFocusMode?.();
        }
        const result = runGuardedNavigation(() => router.push('/'));
        if (result !== true) {
            fireAndForget(result, { tag: 'CollapsedSidebarView.nav.home' });
        }
    }, [focusModeActive, onExitFocusMode, router]);

    return (
        <View style={[styles.container, { paddingTop: safeArea.top }]}>
            <View testID="desktop-collapsed-shell-chrome" style={[styles.chrome, { minHeight: headerHeight }]}>
                <SidebarLogoButton
                    testID="collapsed-sidebar-home-button"
                    onPress={handleHome}
                    style={styles.logoButton}
                    sizePx={30}
                />
                {props.inboxEnabled && props.inboxSummary ? (
                    <InboxPopoverButton
                        summary={props.inboxSummary}
                        buttonSize={32}
                        iconSize={DESKTOP_SIDEBAR_CHROME_ICON_GLYPH_SIZE_PX}
                        testID="collapsed-sidebar-inbox-button"
                    />
                ) : null}
                <UpdatesEntry variant="icon" buttonSize={32} iconSize={DESKTOP_SIDEBAR_CHROME_ICON_GLYPH_SIZE_PX} testID="collapsed-sidebar-updates-button" />
                <ActionOperationActivityButton
                    testID="collapsed-sidebar-action-operations"
                    buttonSize={32}
                    iconSize={DESKTOP_SIDEBAR_CHROME_ICON_GLYPH_SIZE_PX}
                />
                {Platform.OS === 'web' ? (
                    <Pressable
                        testID="sidebar-expand-button"
                        onPress={handleExpand}
                        style={styles.button}
                        accessibilityRole="button"
                        accessibilityLabel={t('common.expand')}
                    >
                        {/* The rail IS the collapsed state, so this button expands. It used to
                            take the collapse glyph and the component's default size, which made it
                            both the wrong icon and a different size from the same control in the
                            expanded chrome. */}
                        <SidebarExpandIcon
                            size={DESKTOP_SIDEBAR_CHROME_ICON_GLYPH_SIZE_PX}
                            color={theme.colors.chrome.header.foreground}
                        />
                    </Pressable>
                ) : null}
            </View>
            {/* The expanded sidebar's "Start New Session" pill, reduced to its plus. */}
            <Pressable
                testID="collapsed-sidebar-new-session-button"
                onPress={handleNewSession}
                accessibilityRole="button"
                accessibilityLabel={t('newSession.title')}
                style={({ pressed }) => [
                    styles.newSessionButton,
                    { bottom: safeArea.bottom + NEW_SESSION_BUTTON_GAP_PX, backgroundColor: pressed ? primary.pressedFill : primary.fill },
                    Platform.OS === 'web' ? ({ boxShadow: primary.shadow } as object) : null,
                ]}
            >
                <Icon name="plus" size={20} color={primary.ink} />
            </Pressable>
        </View>
    );
});
