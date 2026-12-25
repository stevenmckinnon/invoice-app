/**
 * The day marks' visual language, shared by the strip, the paper's mini
 * schedule, the calendar and the legend so they always agree. One
 * vocabulary (see the day-* utilities in globals.css):
 *
 *   work      the accent, solid                      bg-primary / day-work
 *   travel    the accent as a wash with an edge;      TRAVEL_FILL
 *             hatched where no label sits on it      TRAVEL_HATCH / day-travel
 *   dark      warm graphite, solid                   DARK_FILL / bg-day-dark
 *   overtime  ink: a dot above the day in compact    OT_* (the cap on the strip)
 *             marks, a cap on the strip
 *
 * Labels never sit on the hatch: stripes through text make its contrast
 * vary letter by letter, so anything carrying words takes the flat wash.
 * The travel edge (primary-line) and the graphite hold 3:1 against the
 * surface in both themes, so the marks read without their labels.
 */
export const TRAVEL_FILL = "bg-primary-tint inset-ring inset-ring-primary-line";
export const TRAVEL_HATCH = "day-travel";
export const DARK_FILL = "bg-day-dark text-day-dark-foreground";
export const WORK_FILL = "bg-primary text-primary-foreground";
/** Overtime at 1.5x: outlined ink. At 2x: solid ink */
export const OT_FIRST_FILL = "bg-foreground/10 inset-ring inset-ring-foreground";
export const OT_AFTER_FILL = "bg-foreground";

/** 6px an hour: at 4 a single hour past the tier was a 4px sliver */
export const OT_PX_PER_HOUR = 6;

/** Share of a day's width the travel sliver takes on a travel + work day */
export const SLIVER = 0.36;
