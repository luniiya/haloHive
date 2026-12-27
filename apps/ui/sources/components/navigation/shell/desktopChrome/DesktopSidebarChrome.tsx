import * as React from 'react';
import { Pressable, View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';
import { ItemRowActions } from '@/components/ui/lists/ItemRowActions';
import type { ItemAction } from '@/components/ui/lists/itemActions';
import { t } from '@/text';
import {
    DESKTOP_SIDEBAR_CHROME_ACTIONS_COMPACT_THRESHOLD_PX,
    DESKTOP_SIDEBAR_CHROME_ICON_GLYPH_SIZE_PX,
} from './desktopChromeMetrics';
import { desktopSidebarChromeStyles } from './desktopSidebarChromeStyles';
import { BrandWordmark } from '@/components/onboarding/unauthShell/BrandWordmark';
import { SidebarCollapseIcon } from '../SidebarIcons';
import { ActionOperationActivityButton } from '@/components/inbox/actionOperations/ActionOperationActivityButton';
import { InboxPopoverButton } from '@/components/inbox/InboxPopoverButton';
import { UpdatesEntry } from '@/components/updates/UpdatesPopoverButton';
import type { InboxSummary } from '@/hooks/inbox/useInboxSummary';

const COMPACT_CONTENT_ACTION_IDS = ['projects', 'settings', 'addMachine'];

type DesktopSidebarChromeProps = Readonly<{
    sidebarWidthPx?: number | null;
    headerHeightPx: number;
    onPressHome: () => void;
    /** Collapses the sidebar to the icon rail. No button when omitted. */
    onPressCollapse?: () => void;
    headerActions: ItemAction[];
    renderHeaderOverflowVisual: () => React.ReactNode;
    popoverBoundaryRef: React.RefObject<any>;
    inboxSummary?: InboxSummary | null;
    inboxEnabled?: boolean;
}>;

export const DesktopSidebarChrome = React.memo((props: DesktopSidebarChromeProps) => {
    const styles = desktopSidebarChromeStyles;
    const { theme } = useUnistyles();
    const contentHeaderActions = props.headerActions;

    const actionsRow = (
        <View testID="desktop-sidebar-chrome-actions-row" style={styles.rightContainer}>
            <ItemRowActions
                title={t('common.moreActions')}
                actions={contentHeaderActions}
                layoutWidthPx={props.sidebarWidthPx ?? null}
                compactThreshold={DESKTOP_SIDEBAR_CHROME_ACTIONS_COMPACT_THRESHOLD_PX}
                compactActionIds={COMPACT_CONTENT_ACTION_IDS}
                pinnedActionIds={COMPACT_CONTENT_ACTION_IDS}
                leadingPinnedContent={(
                    <View style={styles.inlineUtilityRow}>
                        {/* Updates leads this icon row so the icons after it stay put when it appears. */}
                        <UpdatesEntry
                            variant="icon"
                            buttonSize={32}
                            iconSize={DESKTOP_SIDEBAR_CHROME_ICON_GLYPH_SIZE_PX}
                            testID="desktop-sidebar-updates-button"
                        />
                        {props.inboxEnabled && props.inboxSummary ? (
                            <InboxPopoverButton
                                summary={props.inboxSummary}
                                testID="sidebar-inbox-button"
                                buttonSize={32}
                                iconSize={DESKTOP_SIDEBAR_CHROME_ICON_GLYPH_SIZE_PX}
                            />
                        ) : null}
                        <ActionOperationActivityButton
                            testID="desktop-sidebar-action-operations"
                            buttonSize={32}
                            iconSize={DESKTOP_SIDEBAR_CHROME_ICON_GLYPH_SIZE_PX}
                        />
                    </View>
                )}
                overflowPosition="beforePinned"
                overflowTriggerTestID="sidebar-header-actions-overflow"
                popoverBoundaryRef={props.popoverBoundaryRef}
                gap={4}
                renderOverflowTrigger={({ open, toggle, testID, accessibilityLabel, accessibilityHint }) => (
                    <Pressable
                        testID={testID}
                        hitSlop={15}
                        style={open ? { opacity: 0 } : undefined}
                        pointerEvents={open ? 'none' : 'auto'}
                        onPress={open ? undefined : toggle}
                        focusable={!open}
                        accessibilityRole="button"
                        accessibilityLabel={accessibilityLabel}
                        accessibilityHint={accessibilityHint}
                        accessibilityState={{ expanded: open, disabled: open }}
                        accessibilityElementsHidden={open}
                        importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
                    >
                        {props.renderHeaderOverflowVisual()}
                    </Pressable>
                )}
            />
            {props.onPressCollapse ? (
                <Pressable
                    testID="sidebar-collapse-button"
                    onPress={props.onPressCollapse}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={t('common.collapse')}
                    style={styles.iconButton}
                >
                    <SidebarCollapseIcon
                        size={DESKTOP_SIDEBAR_CHROME_ICON_GLYPH_SIZE_PX}
                        color={theme.colors.chrome.header.foreground}
                    />
                </Pressable>
            ) : null}
        </View>
    );

    return (
        <View testID="desktop-sidebar-chrome" style={styles.header}>
            <View
                testID="desktop-sidebar-chrome-content-row"
                style={[styles.contentRow, { minHeight: props.headerHeightPx }]}
            >
                <View testID="desktop-sidebar-chrome-brand-group" style={styles.brandGroup}>
                    {/* The full logotype; the collapsed rail shows the logo alone. */}
                    <Pressable
                        testID="desktop-sidebar-brand-button"
                        onPress={props.onPressHome}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t('common.home')}
                        style={styles.brandButton}
                    >
                        <BrandWordmark height={23} testID="desktop-sidebar-logotype" />
                    </Pressable>
                </View>

                {actionsRow}
            </View>
        </View>
    );
});
