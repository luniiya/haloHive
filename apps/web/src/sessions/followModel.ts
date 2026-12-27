/** How close to the end of the transcript still counts as reading the newest message. */
export const FOLLOW_PX = 80;

export interface ScrollBox {
    scrollTop: number;
    scrollHeight: number;
    clientHeight: number;
}

export const fromBottom = (el: ScrollBox) => el.scrollHeight - el.scrollTop - el.clientHeight;

/**
 * Whether the transcript keeps following the newest message after a scroll event. Only moving up stops it:
 * content can also grow between our own scroll to the end and its event, and that must not let go.
 */
export function followsBottom(following: boolean, previousTop: number, el: ScrollBox): boolean {
    if (fromBottom(el) < FOLLOW_PX) return true;
    return following && el.scrollTop >= previousTop;
}
