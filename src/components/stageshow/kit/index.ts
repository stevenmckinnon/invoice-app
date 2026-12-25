// Vendored from the Stageshow skill and pruned to what the landing demo uses:
// the stage and two motion parts. Each part imports its own
// CSS. To bring a part back, copy it (and what it imports) from the skill.
// The stage and its script API are trimmed too: no window frame, keycaps,
// scrolling, touch or large cursors, looks or grounds.
export { Stage } from './stage'
export type { Act } from './act'
export { Collapse, Count } from './motion'
