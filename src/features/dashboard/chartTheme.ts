/*
 * Chart colors, drawn on the Bone canvas (#efe7da).
 * Data: Bottle Green. Alert: Vermilion. Very different lightness, so a big-jump bar stands
 * out for colour-blind users and in greyscale too. Both pass 3:1 against Bone, as chart
 * marks must. Grid/axis/text colors reuse the app's design tokens.
 */
export interface ChartColors {
  series1: string
  /** Status "serious": only for a big-jump week, always with a label in legend/tooltip/table. */
  alert: string
  grid: string
  axis: string
  reference: string
  surface: string
}

export const CHART_COLORS: ChartColors = {
  series1: '#0f372b',
  alert: '#e8392b',
  grid: '#d8ccb9',
  axis: '#4a5f56',
  reference: '#4a5f56',
  surface: '#efe7da',
}
