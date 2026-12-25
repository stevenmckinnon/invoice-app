// What a stage tells its scene: the theme it is filmed in, and which of its
// designs (wide or compact) is showing.

export type Theme = 'light' | 'dark'
/** wide: the design size. compact: the smaller design used below `compact.below`. */
export type Layout = 'wide' | 'compact'
