/** True on touch-first screens (phones, tablets), where Enter in the composer is a newline by default. */
export const coarsePointer = () => typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
