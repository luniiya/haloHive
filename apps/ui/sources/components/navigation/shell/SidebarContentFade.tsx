import * as React from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { useReducedMotionPreference } from '@/hooks/ui/useReducedMotionPreference';
import { SIDEBAR_TRANSITION_EASING, SIDEBAR_TRANSITION_MS } from './sidebarSurface';

/**
 * Fades its content in when it mounts (web). Keyed by sidebar mode, so expanding or collapsing
 * fades the incoming rail/panel in while the card's width animates.
 */
export function SidebarContentFade(props: Readonly<{ style?: StyleProp<ViewStyle>; children: React.ReactNode }>) {
    const reducedMotion = useReducedMotionPreference();
    const animate = Platform.OS === 'web' && !reducedMotion;
    const [shown, setShown] = React.useState(!animate);

    React.useEffect(() => {
        if (shown || typeof requestAnimationFrame !== 'function') return;
        const frame = requestAnimationFrame(() => setShown(true));
        return () => cancelAnimationFrame(frame);
    }, [shown]);

    const fadeStyle = animate
        ? ({
            opacity: shown ? 1 : 0,
            transitionProperty: 'opacity',
            transitionDuration: `${SIDEBAR_TRANSITION_MS}ms`,
            transitionTimingFunction: SIDEBAR_TRANSITION_EASING,
        } as unknown as ViewStyle)
        : null;

    return <View style={[props.style, fadeStyle]}>{props.children}</View>;
}
