"use client";

import {
  Airplane01Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Calendar03Icon,
  MinusSignIcon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { type Act, Collapse, Count, Stage } from "@/components/stageshow/kit";
import { monthGrid } from "@/lib/day-editor";
import type { SummaryLine } from "@/lib/invoice-summary";
import { cn } from "@/lib/utils";

import {
  type Bill,
  type Kind,
  OT_DATE,
  TERMS,
  billFor,
  hoursOf,
  money,
  splitText,
} from "./bill";
import "./caley-demo.css";

// Caley's own editor, painting a job: drag Monday to Thursday as work days,
// switch to Travel for Friday, then give Thursday three hours of overtime. The
// bill builds beside it from the same billing code the product runs, and the
// total rolls to what the client is owed. The reset is the story leaving the
// way it came: Friday, then each work day, then the overtime.
//
// Drawn in the app's own classes (tiles in a recessed well, the bill's strip,
// lines and total band) so it is the redesigned editor, not a likeness of an
// older one. Real strings: the days, the brushes, the month, the overtime
// split, the client, job and lines.

type S = {
  brush: Kind;
  painted: Record<string, Kind>;
  selected: string | null;
  /** What's typed into the overtime field */
  ot: string;
};

const initial: S = { brush: "work", painted: {}, selected: null, ot: "" };

const WORK_DAYS = ["2026-10-12", "2026-10-13", "2026-10-14", OT_DATE];
const TRAVEL_DAY = "2026-10-16";
const JOB_DAYS = [...WORK_DAYS, TRAVEL_DAY];

const POSTER: S = {
  brush: "travel",
  painted: {
    "2026-10-12": "work",
    "2026-10-13": "work",
    "2026-10-14": "work",
    [OT_DATE]: "work",
    [TRAVEL_DAY]: "travel",
  },
  selected: OT_DATE,
  ot: "3",
};

const GRID = monthGrid(2026, 9);
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const BRUSHES: { id: string; label: string; kind?: Kind }[] = [
  { id: "work", label: "Work", kind: "work" },
  { id: "worktravel", label: "Work + travel" },
  { id: "travel", label: "Travel", kind: "travel" },
  { id: "dark", label: "Dark" },
  { id: "off", label: "Off" },
];

/** The travel hatch on a tile, as DayCalendar draws it */
const TRAVEL_TILE =
  "bg-tile bg-[repeating-linear-gradient(135deg,var(--primary-line)_0_1.5px,var(--primary-tint)_1.5px_5px)] text-primary inset-ring inset-ring-primary-line";

const find = (lines: SummaryLine[], start: string) =>
  lines.find((line) => line.description.startsWith(start));

/** The places a line can appear, in the order the bill draws them */
const slots = (bill: Bill) => {
  const { labour, perDiems } = bill.summary;
  const hourly = TERMS.dayRate / 10;
  return [
    [
      { key: "work", label: "Work days", line: find(labour, "Work days"), rate: TERMS.dayRate },
      { key: "travel", label: "Travel days", line: find(labour, "Travel days"), rate: TERMS.dayRate },
      { key: "ot1", label: "Overtime at 1.5×", line: find(labour, "Overtime at 1.5×"), rate: hourly * 1.5, unit: "h" },
      { key: "ot2", label: "Overtime at 2×", line: find(labour, "Overtime at 2×"), rate: hourly * 2, unit: "h" },
    ],
    [
      { key: "pdwork", label: "Work per diem", line: find(perDiems, "Work days"), rate: TERMS.perDiem.work },
      { key: "pdtravel", label: "Travel per diem", line: find(perDiems, "Travel days"), rate: TERMS.perDiem.travel },
    ],
  ];
};

const whole = (n: number) => money(n).replace(/\.\d\d$/, "");
const pence = (n: number) => money(n).slice(-3);

const shortDay = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    timeZone: "UTC",
  });

function Line({
  label,
  line,
  rate,
  unit,
}: {
  label: string;
  line?: SummaryLine;
  rate: number;
  unit?: string;
}) {
  return (
    <Collapse open={Boolean(line)}>
      <div className="cd-line">
        <span className="cd-line__label">{label}</span>
        <span className="cd-line__how">
          <Count
            value={line?.qty ?? 0}
            format={(n) => `${Math.round(n * 2) / 2}${unit ?? ""}`}
          />{" "}
          × {money(rate)}
        </span>
        <span className="cd-line__amount figures">
          <Count value={line?.amount ?? 0} format={money} />
        </span>
      </div>
    </Collapse>
  );
}

async function script(a: Act<S>) {
  const day = (iso: string) => `day-${iso}`;
  await a.wait(700);

  // 1. Drag across Monday to Thursday with the Work brush
  a.mark("paint");
  await a.move({ at: day(WORK_DAYS[0]!), x: 0.5, y: 0.55 });
  await a.wait(250);
  const end = a.rect(day(WORK_DAYS[3]!));
  await a.set((s) => ({ painted: { ...s.painted, [WORK_DAYS[0]!]: "work" } }));
  await a.drag(
    { x: end.x + end.width * 0.5, y: end.y + end.height * 0.55 },
    (at) => {
      a.put((s) => {
        const next = { ...s.painted };
        for (const iso of WORK_DAYS) {
          const r = a.rect(day(iso));
          if (at.x >= r.x) next[iso] = "work";
        }
        return { painted: next };
      });
    },
    { duration: 1200 },
  );
  await a.wait(900);

  // 2. Friday is a travel day: change the brush, then paint it
  a.mark("travel");
  await a.move({ at: "brush-travel", x: 0.3, y: 0.6 });
  await a.wait(250);
  await a.click();
  await a.set({ brush: "travel" });
  await a.wait(500);
  await a.move({ at: day(TRAVEL_DAY), x: 0.5, y: 0.55 });
  await a.wait(200);
  await a.click();
  await a.set((s) => ({ painted: { ...s.painted, [TRAVEL_DAY]: "travel" } }));
  await a.wait(1000);

  // 3. Thursday ran late: select it and type the hours
  a.mark("overtime");
  await a.set({ brush: "work" });
  await a.move({ at: day(OT_DATE), x: 0.5, y: 0.55 });
  await a.wait(250);
  await a.click();
  await a.set({ selected: OT_DATE });
  await a.wait(700);
  await a.move({ at: "ot-field", x: 0.6, y: 0.55 });
  await a.wait(250);
  await a.click();
  await a.type("ot", "3", { interval: 120 });
  await a.wait(500);
  await a.move("rest");

  // 4. The result holds: the total is what the client is owed
  a.mark("payoff");
  await a.wait(2600);

  // Leave the way it came, so the next loop opens on the empty editor
  await a.set({ selected: null });
  await a.wait(150);
  await a.set({ ot: "" });
  await a.stagger(
    [TRAVEL_DAY, ...[...WORK_DAYS].reverse()],
    (iso) =>
      a.set((s) => {
        const next = { ...s.painted };
        delete next[iso];
        return { painted: next };
      }),
    70,
  );
  await a.set({ brush: "work" });
  await a.wait(300);
}

const Field = ({
  label,
  required,
  value,
  icon,
}: {
  label: string;
  required?: boolean;
  value: string;
  icon?: typeof ArrowDown01Icon;
}) => (
  <div className="min-w-0">
    <div className="text-foreground text-[13px] font-medium">
      {label}
      {required && (
        <span className="text-muted-foreground font-normal"> Required</span>
      )}
    </div>
    <div className="bg-card shadow-control text-foreground mt-1.5 flex h-10 items-center justify-between gap-2 rounded-[8px] px-3 text-[14px]">
      <span className="truncate">{value}</span>
      {icon && (
        <HugeiconsIcon
          icon={icon}
          size={15}
          className="text-muted-foreground shrink-0"
        />
      )}
    </div>
  </div>
);

// No <p>, <label> or <button> in the scene: the kit resets those elements
// to the browser's defaults (`all: revert`, stage.css) to keep host CSS out,
// which would also undo their Tailwind classes. Divs and spans keep them.
export function CaleyDemo() {
  return (
    <Stage<S>
      width={1088}
      height={640}
      initial={initial}
      poster={POSTER}
      script={script}
      cursor={{ at: "rest" }}
      compact={{ below: 600, width: 358, height: 700 }}
      className="cd"
    >
      {(s, _rect, layout) => {
        const compact = layout === "compact";
        const bill = billFor(s.painted, s.ot);
        const groups = slots(bill);
        const hours = hoursOf(s.ot);
        const selectedKind = s.selected ? s.painted[s.selected] : undefined;
        const painted = JOB_DAYS.filter((iso) => s.painted[iso]);
        const billed = painted.length;
        const lastDay = Number(painted.at(-1)?.slice(8) ?? 0);

        return (
          <div className="cd-scene text-foreground" data-compact={compact || undefined}>
            {/* The calendar surface */}
            <section className="cd-surface cd-cal">
              {!compact && (
                <div className="cd-section grid grid-cols-[1fr_1fr_0.8fr] gap-3">
                  <Field label="Client" required value="Foxglove Pictures" icon={ArrowDown01Icon} />
                  <Field label="Job" required value="Harbour Lights Pilot" />
                  <Field label="Invoice date" value="19 Oct 2026" icon={Calendar03Icon} />
                </div>
              )}

              <div className="cd-section">
                <div className="cd-toolbar">
                  <div className="cd-brushes">
                    {BRUSHES.filter(
                      (b) => !compact || ["work", "travel", "dark"].includes(b.id),
                    ).map((b) => (
                      <span
                        key={b.id}
                        className="cd-brush"
                        data-on={(b.kind && s.brush === b.kind) || undefined}
                        data-target={b.kind ? `brush-${b.kind}` : undefined}
                      >
                        <span
                          className={cn(
                            "rounded-mark h-3 w-2.5 shrink-0",
                            b.id === "work" && "bg-primary",
                            b.id === "travel" && "day-travel",
                            b.id === "dark" && "bg-day-dark",
                            b.id === "worktravel" &&
                              "bg-[linear-gradient(90deg,var(--primary-tint)_0_36%,var(--primary)_36%)] inset-ring inset-ring-primary-line",
                            b.id === "off" && "inset-ring-input border-input border border-dashed",
                          )}
                        />
                        {b.label}
                      </span>
                    ))}
                  </div>
                  <div className="cd-month">
                    <HugeiconsIcon icon={ArrowLeft01Icon} size={16} className="text-foreground-2" />
                    <span className="text-[15px] font-semibold tracking-[-0.008em]">
                      October 2026
                    </span>
                    <HugeiconsIcon icon={ArrowRight01Icon} size={16} className="text-foreground-2" />
                  </div>
                </div>

                <div className="cd-well bg-inset inset-ring-border inset-ring">
                  <div className="cd-weekdays text-muted-foreground">
                    {WEEKDAYS.map((d) => (
                      <span key={d}>{d}</span>
                    ))}
                  </div>
                  <div className="cd-grid">
                    {(compact ? GRID.slice(14, 28) : GRID).map((iso) => {
                      const kind = s.painted[iso];
                      const out = !iso.startsWith("2026-10");
                      const overtime =
                        iso === OT_DATE && kind === "work" ? hours : 0;
                      return (
                        <div
                          key={iso}
                          data-target={`day-${iso}`}
                          className={cn(
                            "cd-day",
                            kind === "work" && "cd-day--work bg-primary text-primary-foreground",
                            kind === "travel" && cn("cd-day--travel", TRAVEL_TILE),
                            !kind && !out && "bg-tile shadow-raised",
                            !kind && out && "text-muted-foreground font-normal",
                            s.selected === iso && "cd-day--selected",
                          )}
                        >
                          <span
                            className={cn(
                              "flex items-center gap-0.5 leading-none tabular-nums",
                              kind === "travel" && "bg-tile -ml-1 rounded-[3px] px-1 py-0.5",
                            )}
                          >
                            {Number(iso.slice(8))}
                            {kind === "travel" && (
                              <HugeiconsIcon
                                icon={Airplane01Icon}
                                size={compact ? 12 : 13}
                                className="-scale-x-100"
                              />
                            )}
                          </span>
                          {!compact && kind && (
                            <span
                              className={cn(
                                "text-[12px] leading-none font-medium",
                                kind === "travel" && "bg-tile -ml-1 rounded-[3px] px-1 py-0.5",
                              )}
                            >
                              {kind === "work" ? "Work" : "Travel"}
                            </span>
                          )}
                          {overtime > 0 && (
                            <span className="cd-day__ot bg-primary-foreground text-primary">
                              +{overtime}h
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* The selected day: always there, so nothing shifts */}
                <div className="cd-dayrow">
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold">
                      {selectedKind === "work" ? "Thu 15 Oct, work day" : "Overtime"}
                    </div>
                    <div className="text-foreground-2 mt-0.5 text-[12.5px] text-pretty">
                      {selectedKind === "work"
                        ? splitText(hours)
                        : "Pick a work day to add its overtime."}
                    </div>
                  </div>
                  <div
                    className={cn(
                      "cd-stepper shadow-control bg-card",
                      selectedKind !== "work" && "opacity-50",
                    )}
                  >
                    <span className="cd-stepper__btn">
                      <HugeiconsIcon icon={MinusSignIcon} size={14} />
                    </span>
                    <span
                      className="cd-stepper__value border-input"
                      data-target="ot-field"
                      data-cursor="ibeam"
                    >
                      {s.ot || "0"}h
                    </span>
                    <span className="cd-stepper__btn">
                      <HugeiconsIcon icon={PlusSignIcon} size={14} />
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* The bill surface */}
            <section className="cd-surface cd-bill">
              <div className="cd-section pb-4">
                <div className="flex items-baseline gap-3">
                  <div className="text-[15px] font-semibold tracking-[-0.008em]">Bill</div>
                  <span className="text-muted-foreground ml-auto text-[13px] tabular-nums">
                    {billed === 0
                      ? "No days yet"
                      : billed === 1
                        ? "1 day, 12 Oct"
                        : `${billed} days, 12 to ${lastDay} Oct`}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-5 gap-[3px]">
                  {JOB_DAYS.map((iso) => {
                    const kind = s.painted[iso];
                    const ot = iso === OT_DATE && kind === "work" ? hours : 0;
                    return (
                      <span
                        key={iso}
                        className={cn(
                          "cd-cell first:rounded-l-tile last:rounded-r-tile relative h-6.5 rounded-[3px]",
                          kind === "work" && "bg-primary",
                          kind === "travel" && "day-travel",
                          !kind && "inset-ring-input inset-ring-[1.5px]",
                        )}
                      >
                        {ot > 0 && (
                          <span className="text-primary-foreground absolute top-1/2 right-1.5 -translate-y-1/2 text-[10px] leading-none font-semibold">
                            +{ot}h
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
                <div className="text-muted-foreground mt-1.5 grid grid-cols-5 gap-[3px] text-[12px]">
                  {JOB_DAYS.map((iso) => (
                    <span key={iso}>
                      {shortDay(iso)}{" "}
                      <span className="text-foreground font-medium">
                        {Number(iso.slice(8))}
                      </span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="cd-section cd-lines">
                <Collapse open={bill.total === 0}>
                  <div className="cd-lines-empty text-foreground-2 py-3.5 text-[13px]">
                    Paint the job&apos;s days: the bill follows.
                  </div>
                </Collapse>
                {groups.flat().map((row) => (
                  <Line key={row.key} label={row.label} line={row.line} rate={row.rate} unit={row.unit} />
                ))}
              </div>

              <div className="cd-section bg-surface-sub flex items-end justify-between gap-3">
                <span className="text-foreground-2 pb-1 text-[14px] font-medium">Total</span>
                <span
                  className="figures-figure text-[26px] leading-none font-semibold tracking-[-0.025em]"
                  data-target="total"
                >
                  <Count value={bill.total} format={whole} />
                  <span className="text-muted-foreground font-medium">
                    <Count value={bill.total} format={pence} />
                  </span>
                </span>
              </div>
              {!compact && (
                <div className="cd-section bg-surface-sub cd-action">
                  <span className="bg-primary text-primary-foreground shadow-button flex h-11 items-center justify-center rounded-[8px] text-[14px] font-medium">
                    Create invoice
                  </span>
                  <div className="text-muted-foreground mt-2.5 text-center text-[12px]">
                    Saved as a draft. Nothing is sent.
                  </div>
                </div>
              )}
            </section>
            <span data-target="rest" className="cd-rest" />
          </div>
        );
      }}
    </Stage>
  );
}
