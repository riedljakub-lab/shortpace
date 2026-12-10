/**
 * A finger rather than a mouse: phones and tablets. Swiping and wheels are for them; a laptop gets
 * ordinary grids and buttons.
 */
export const isTouch = () => window.matchMedia?.('(pointer: coarse)').matches ?? false
