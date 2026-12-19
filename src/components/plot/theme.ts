/** Trace colours in fixed order, checked for colour-blind separation on each surface. */
export const THEMES = {
  dark: {
    surface: '#15191b', text: '#efefef', muted: '#9c9c9c', grid: '#2c3236', axis: '#4a5258',
    series: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
  },
  light: {
    surface: '#ffffff', text: '#191919', muted: '#666666', grid: '#e7e7e7', axis: '#c2c2c2',
    series: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
  },
}

export type ThemeName = keyof typeof THEMES
