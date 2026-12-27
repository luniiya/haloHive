/** Between the phone layout (its sidebar is the home list) and this width, the sidebar collapses by itself so the conversation keeps room. */
export const NARROW = "(min-width: 761px) and (max-width: 1024px)";

/**
 * Whether the sidebar shows collapsed. Phone: never (the sidebar is the home list there). Wide: the
 * saved choice. Narrow: collapsed unless opened by hand while narrow (that opening is not saved, so a
 * wide window gets the saved choice back).
 */
export const sidebarCollapsed = (saved: boolean, narrow: boolean, openedWhileNarrow: boolean, phone = false) =>
    phone ? false : narrow ? !openedWhileNarrow : saved;
