import { useAuth } from '@/auth/context/AuthContext';
import * as React from 'react';
import { Stack, usePathname } from 'expo-router';
import { useIsTablet } from '@/utils/platform/responsive';
import { SidebarView } from './SidebarView';
import { CollapsedSidebarView } from './CollapsedSidebarView';
import { View, useWindowDimensions, Platform } from 'react-native';
import { useLocalSetting, useLocalSettingMutable } from '@/sync/domains/state/storage';
import { ResizableDockedPane, type ResizableDockedPaneCommitMeta } from '@/components/ui/panels/ResizableDockedPane';
import { PANE_SIZING_DEFAULTS } from '@/components/appShell/panes/layout/paneSizing';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';
import {
    resolveFoldAlignedSidebarWidthPx,
    resolveSidebarDockMaxWidthPx,
    resolveSidebarDockWidthPx,
    SIDEBAR_COLLAPSED_WIDTH_PX,
    SIDEBAR_DOCK_MIN_WIDTH_PX,
} from './sidebarSizing';
import { useWindowFoldMetrics } from '@/utils/platform/useWindowFoldMetrics';
import {
    HorizontalSafeAreaProvider,
    NavigatorSafeAreaBleed,
    useHorizontalSafeArea,
} from '@/components/navigation/safeArea/HorizontalSafeArea';
import { renderAppStackScreen } from '@/components/navigation/appStackScreenLayout';
import { resolveSidebarInsetSplit } from '@/components/navigation/safeArea/horizontalSafeAreaResolvers';
import { useAppPaneContext } from '@/components/appShell/panes/AppPaneProvider';
import { resolvePaneFocusModeRouteScopeId } from '@/components/appShell/panes/focusMode/resolvePaneFocusModeRouteScopeId';
import { useInboxAvailable } from '@/hooks/inbox/useInboxAvailable';
import { InboxSummaryProvider, useInboxSummary } from '@/hooks/inbox/useInboxSummary';
import { useReducedMotionPreference } from '@/hooks/ui/useReducedMotionPreference';
import { SidebarContentFade } from './SidebarContentFade';
import {
    resolveSidebarCardContentWidthPx,
    resolveSidebarSurfaceColors,
    SIDEBAR_CARD_INSET_PX,
    SIDEBAR_CARD_RADIUS_PX,
    SIDEBAR_TRANSITION_EASING,
    SIDEBAR_TRANSITION_MS,
} from './sidebarSurface';

const TERMINAL_CONNECT_ROUTE = '/terminal/connect';
const EXPANDED_SIDEBAR_MIN_WINDOW_WIDTH_PX = SIDEBAR_DOCK_MIN_WIDTH_PX + PANE_SIZING_DEFAULTS.mainMinPx;

function isTerminalConnectWebPathname(pathname: string | null | undefined): boolean {
    const route = String(pathname ?? '').split('?')[0]?.replace(/\/+$/, '');
    return route === TERMINAL_CONNECT_ROUTE;
}

const stylesheet = StyleSheet.create((theme) => ({
    root: {
        flexDirection: 'row',
        minWidth: 0,
        minHeight: 0,
        flex: 1,
        position: 'relative',
    },
    canvas: {
        // The plane the page and the floating sidebar card share.
        backgroundColor: theme.colors.surface.base,
    },
    sidebarCard: {
        position: 'absolute',
        top: SIDEBAR_CARD_INSET_PX,
        bottom: SIDEBAR_CARD_INSET_PX,
        right: SIDEBAR_CARD_INSET_PX,
        borderRadius: SIDEBAR_CARD_RADIUS_PX,
        borderWidth: 1,
        borderColor: resolveSidebarSurfaceColors(theme.dark).cardBorder,
        backgroundColor: resolveSidebarSurfaceColors(theme.dark).card,
        overflow: 'hidden',
        ...(Platform.OS === 'web' ? {
            boxShadow: resolveSidebarSurfaceColors(theme.dark).cardShadow,
        } as object : {}),
    },
    sidebarCardContent: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
    },
    content: {
        flex: 1,
        minWidth: 0,
        minHeight: 0,
    },
}));

export const SidebarNavigator = React.memo(() => {
    const styles = stylesheet;
    const { theme } = useUnistyles();
    const auth = useAuth();
    const isTablet = useIsTablet();
    const pathname = usePathname();
    const bypassSidebar = Platform.OS === 'web' && isTerminalConnectWebPathname(pathname);
    const showSidebar = auth.isAuthenticated && isTablet && !bypassSidebar;
    const inboxSummary = useInboxSummary();
    const inboxEnabled = useInboxAvailable();
    const routeScopeId = React.useMemo(() => resolvePaneFocusModeRouteScopeId(pathname), [pathname]);
    const { state: paneState, dispatch: dispatchPaneAction } = useAppPaneContext();
    const focusedScopeId = paneState.focusMode.scopeId;
    const focusedScope = focusedScopeId ? paneState.scopes[focusedScopeId] : undefined;
    const paneFocusModeChromeActive =
        Boolean(focusedScopeId)
        && focusedScopeId === routeScopeId
        && paneState.activeScopeId === focusedScopeId
        && Boolean(focusedScope?.right.isOpen || focusedScope?.details.isOpen);
    const { width: windowWidth } = useWindowDimensions();
    const foldMetrics = useWindowFoldMetrics();
    const insetSplit = resolveSidebarInsetSplit(useHorizontalSafeArea(), { sidebarShown: showSidebar });
    const sidebarCollapsed = useLocalSetting('sidebarCollapsed');
    const [, setSidebarCollapsed] = useLocalSettingMutable('sidebarCollapsed');
    const sidebarWidthPx = useLocalSetting('sidebarWidthPx');
    const [, setSidebarWidthPx] = useLocalSettingMutable('sidebarWidthPx');
    const [, setSidebarWidthBasisPx] = useLocalSettingMutable('sidebarWidthBasisPx');
    const [dragSidebarWidthPx, setDragSidebarWidthPx] = React.useState<number | null>(null);
    const collapseTriggeredDuringDragRef = React.useRef(false);
    const forceCompactSidebarForViewport =
        Platform.OS === 'web'
        && showSidebar
        && Number.isFinite(windowWidth)
        && windowWidth < EXPANDED_SIDEBAR_MIN_WINDOW_WIDTH_PX;
    const effectiveSidebarCollapsed = Boolean(sidebarCollapsed || paneFocusModeChromeActive || forceCompactSidebarForViewport);
    const reducedMotion = useReducedMotionPreference();

    React.useEffect(() => {
        if (!focusedScopeId) return;
        if (focusedScopeId !== routeScopeId) {
            dispatchPaneAction({ type: 'exitFocusMode', scopeId: focusedScopeId });
            return;
        }
        if (!focusedScope?.right.isOpen && !focusedScope?.details.isOpen) {
            dispatchPaneAction({ type: 'exitFocusMode', scopeId: focusedScopeId });
        }
    }, [
        dispatchPaneAction,
        focusedScope?.details.isOpen,
        focusedScope?.right.isOpen,
        focusedScopeId,
        routeScopeId,
    ]);

    const stopScrollEventPropagationOnWeb = React.useCallback((event: { stopPropagation?: () => void }) => {
        // Expo Router (Vaul/Radix) modals on web often install document-level scroll-lock listeners
        // that `preventDefault()` wheel/touch scroll, which breaks scrolling inside nested scroll views
        // (including the docked sidebar). Stopping propagation here keeps scroll events
        // within the sidebar subtree so native scrolling works.
        if (Platform.OS !== 'web') return;
        if (typeof event?.stopPropagation === 'function') event.stopPropagation();
    }, []);

    const sidebarMaxWidthPx = React.useMemo(() => resolveSidebarDockMaxWidthPx(windowWidth), [windowWidth]);

    // Fixed width: the user's px width, not scaled with the window.
    const effectiveSidebarWidthPx = React.useMemo(
        () => resolveSidebarDockWidthPx({ preferredWidthPx: sidebarWidthPx, windowWidthPx: windowWidth }),
        [sidebarWidthPx, windowWidth],
    );

    // On a window split by a vertical crease the expanded sidebar ends on the crease. This is
    // presentation only: the persisted width is never written here and applies again once the
    // division goes away. Resizing is disabled meanwhile (min = max) so a drag cannot fight the crease.
    const foldAlignedSidebarWidthPx = showSidebar && !effectiveSidebarCollapsed
        ? resolveFoldAlignedSidebarWidthPx({ foldMetrics, sidebarStartPx: insetSplit.sidebar.padding })
        : null;

    // Hidden chrome occupies no space; the mounted navigation owner is unchanged.
    const sidebarWidth = React.useMemo(() => {
        if (!showSidebar) return 0;
        if (effectiveSidebarCollapsed) return SIDEBAR_COLLAPSED_WIDTH_PX;
        return foldAlignedSidebarWidthPx ?? dragSidebarWidthPx ?? effectiveSidebarWidthPx;
    }, [dragSidebarWidthPx, effectiveSidebarCollapsed, effectiveSidebarWidthPx, foldAlignedSidebarWidthPx, showSidebar]);

    const handleSidebarWidthDrag = React.useCallback((nextWidthPx: number | null, dragMeta?: ResizableDockedPaneCommitMeta | null) => {
        if (nextWidthPx == null) {
            collapseTriggeredDuringDragRef.current = false;
            setDragSidebarWidthPx(null);
            return;
        }

        const shouldCollapseToCompactView =
            Platform.OS === 'web'
            && !effectiveSidebarCollapsed
            && !collapseTriggeredDuringDragRef.current
            && nextWidthPx <= SIDEBAR_DOCK_MIN_WIDTH_PX
            && dragMeta?.exceededMinPx === true;

        if (shouldCollapseToCompactView) {
            collapseTriggeredDuringDragRef.current = true;
            setDragSidebarWidthPx(null);
            setSidebarCollapsed(true);
            return;
        }

        setDragSidebarWidthPx(nextWidthPx);
    }, [effectiveSidebarCollapsed, setSidebarCollapsed]);

    const handleSidebarWidthCommit = React.useCallback((nextWidthPx: number) => {
        collapseTriggeredDuringDragRef.current = false;
        setDragSidebarWidthPx(null);
        setSidebarWidthPx(nextWidthPx);
        setSidebarWidthBasisPx(windowWidth);
    }, [setSidebarWidthBasisPx, setSidebarWidthPx, windowWidth]);

    const handleCollapsedSidebarExpand = React.useCallback(() => {
        if (paneFocusModeChromeActive) {
            dispatchPaneAction({ type: 'exitFocusMode' });
        }
        setSidebarCollapsed(false);
    }, [dispatchPaneAction, paneFocusModeChromeActive, setSidebarCollapsed]);

    const handleCollapsedSidebarExitFocusMode = React.useCallback(() => {
        if (paneFocusModeChromeActive) {
            dispatchPaneAction({ type: 'exitFocusMode' });
        }
    }, [dispatchPaneAction, paneFocusModeChromeActive]);

    const stackNavigationOptions = React.useMemo(() => ({
        lazy: false,
        headerShown: false,
    }), []);

    // The card is laid out at its final width and clipped by the slot, so while the slot's width
    // animates the incoming rail/panel is revealed (and faded in) instead of reflowing every frame.
    const sidebarContentWidthPx = resolveSidebarCardContentWidthPx(sidebarWidth);
    const sidebarContent = effectiveSidebarCollapsed ? (
        <CollapsedSidebarView
            focusModeActive={paneFocusModeChromeActive}
            onExitFocusMode={handleCollapsedSidebarExitFocusMode}
            onRequestExpand={handleCollapsedSidebarExpand}
            inboxSummary={inboxSummary}
            inboxEnabled={inboxEnabled}
        />
    ) : (
        <View
            style={{ flex: 1, flexShrink: 0, minHeight: 0 }}
            {...(Platform.OS === 'web'
                ? { onWheel: stopScrollEventPropagationOnWeb, onTouchMove: stopScrollEventPropagationOnWeb }
                : {})}
        >
            <SidebarView
                sidebarWidthPx={sidebarContentWidthPx}
                inboxSummary={inboxSummary}
                inboxEnabled={inboxEnabled}
            />
        </View>
    );

    const sidebar = !showSidebar ? null : (
        <>
            {effectiveSidebarCollapsed ? null : (
                // Only the resize handle: it sits just past the slot's trailing edge, beside the card.
                <ResizableDockedPane
                    widthPx={sidebarWidth}
                    minWidthPx={foldAlignedSidebarWidthPx ?? SIDEBAR_DOCK_MIN_WIDTH_PX}
                    maxWidthPx={foldAlignedSidebarWidthPx ?? sidebarMaxWidthPx}
                    resizeEdge="right"
                    onDragWidthPx={handleSidebarWidthDrag}
                    onCommitWidthPx={handleSidebarWidthCommit}
                >
                    {null}
                </ResizableDockedPane>
            )}
            <View testID="sidebar-card" style={[styles.sidebarCard, { left: insetSplit.sidebar.padding + SIDEBAR_CARD_INSET_PX }]}>
                <SidebarContentFade
                    key={effectiveSidebarCollapsed ? 'rail' : 'panel'}
                    style={[styles.sidebarCardContent, { width: sidebarContentWidthPx - 2 }]}
                >
                    {sidebarContent}
                </SidebarContentFade>
            </View>
        </>
    );

    const sidebarSlotWebStyle = Platform.OS === 'web'
        ? ({
            ...(dragSidebarWidthPx === null && !reducedMotion ? {
                transitionProperty: 'width',
                transitionDuration: `${SIDEBAR_TRANSITION_MS}ms`,
                transitionTimingFunction: SIDEBAR_TRANSITION_EASING,
            } : {}),
        } as object)
        : null;

    // A sidebar is presentation, not a second navigator. Keep the root Stack and its
    // ancestry mounted through resize, auth changes, and chrome-bypass routes.
    return (
        <InboxSummaryProvider summary={inboxSummary}>
        <View style={[styles.root, showSidebar && styles.canvas]}>
            {showSidebar ? (
                // The sidebar owns the window's leading edge: its canvas reaches the edge, its content stays safe.
                <View
                    testID="navigation-sidebar"
                    style={[{
                        width: sidebarWidth + insetSplit.sidebar.padding,
                        marginLeft: insetSplit.sidebar.margin,
                        paddingLeft: insetSplit.sidebar.padding,
                        flexShrink: 0,
                        position: 'relative',
                        // The outward resize target must sit above the adjacent route content.
                        zIndex: Platform.OS === 'web' && !effectiveSidebarCollapsed ? 1 : undefined,
                        backgroundColor: theme.colors.surface.base,
                    }, sidebarSlotWebStyle]}
                >
                    {sidebar}
                </View>
            ) : null}
            {/*
              * The root stack is a native container that clips its screens, so it must itself reach
              * the window edge (the content side only, when the sidebar owns the leading edge) for any
              * nested stack header or screen backdrop to paint under the side insets.
              */}
            <HorizontalSafeAreaProvider value={insetSplit.content}>
                <NavigatorSafeAreaBleed>
                    <View key="route-content" style={styles.content}>
                        <Stack screenOptions={stackNavigationOptions} screenLayout={renderAppStackScreen} />
                    </View>
                </NavigatorSafeAreaBleed>
            </HorizontalSafeAreaProvider>
        </View>
        </InboxSummaryProvider>
    );
});
