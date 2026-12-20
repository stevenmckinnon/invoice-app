import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import {
  TOUR,
  TOUR_DAYS,
  gbp,
  tourSummary,
  tourTotal,
} from "@/components/hero/walkthrough";
import { toStripDays } from "@/lib/day-strip";

// The link preview: the hero line on the stone canvas beside the editor's
// bill for the home page's week on tour, in Instrument Sans, the app's face.
// The image renderer reads TTF but not woff2 or variable axes, so
// src/fonts/og holds three static instances from Google Fonts (OFL): regular,
// semibold, and semibold semi-condensed for the money, as the app narrows its
// figures. Colours are globals.css's light tokens as hex.
export const alt =
  "Caley: invoicing for freelancers who bill by the day. The bill for a week on tour, built from its days.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const CANVAS = "#f5f2ed";
const CARD = "#fefdfc";
const SUB = "#f9f7f4";
const INK = "#1e1814";
const INK_2 = "#554e49";
const MUTED = "#706b65";
const PRIMARY = "#006aba";
const TINT = "#dbeefe";
const LINE = "#3e8cc9";
const BORDER = "#e6e3df";
const INPUT = "#d5d1cc";
const DARK = "#3d3732";

const font = (file: string) =>
  readFile(join(process.cwd(), "src/fonts/og", file));

const sum = (lines: { amount: number }[]) =>
  lines.reduce((n, l) => n + l.amount, 0);

export default async function Image() {
  const [regular, semibold, narrow, logo] = await Promise.all([
    font("InstrumentSans-Regular.ttf"),
    font("InstrumentSans-SemiBold.ttf"),
    font("InstrumentSans-SemiBoldSemiCondensed.ttf"),
    readFile(join(process.cwd(), "src/app/icon0.svg"), "utf8"),
  ]);
  const logoPath = logo.match(/<path[^>]*\sd="([^"]+)"/)?.[1] ?? "";

  const isOvertime = (l: { description: string }) =>
    l.description.startsWith("Overtime");
  const lines = [
    { label: "Days", how: "2 travel, 4 work, 1 dark", amount: sum(tourSummary.labour.filter((l) => !isOvertime(l))) },
    { label: "Overtime", how: "3h on 12 Nov", amount: sum(tourSummary.labour.filter(isOvertime)) },
    { label: "Per diems", how: "7 days", amount: sum(tourSummary.perDiems) },
    { label: "Expenses", how: "Taxi and parking", amount: sum(tourSummary.expenses) },
  ];
  const total = gbp(tourTotal);
  const strip = toStripDays(TOUR_DAYS);
  const weekday = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", {
      weekday: "short",
      timeZone: "UTC",
    });

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: CANVAS,
          color: INK,
          fontFamily: "Instrument Sans",
          padding: "60px 64px 60px 72px",
          gap: 56,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <svg width="44" height="44" viewBox="0 0 500 500">
              <path d={logoPath} fill={PRIMARY} />
            </svg>
            <span style={{ fontSize: 32, fontWeight: 600, letterSpacing: "-0.015em" }}>
              Caley
            </span>
          </div>

          <div
            style={{
              display: "flex",
              marginTop: 64,
              fontSize: 66,
              fontWeight: 600,
              lineHeight: 1.04,
              letterSpacing: "-0.04em",
            }}
          >
            Invoicing for freelancers who bill by the day.
          </div>

          <div
            style={{
              display: "flex",
              marginTop: "auto",
              fontSize: 23,
              color: INK_2,
              lineHeight: 1.4,
            }}
          >
            Day rates, per diems, travel and dark days, overtime.
          </div>
        </div>

        {/* The editor's bill, as a surface */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: 430,
            alignSelf: "center",
            background: CARD,
            borderRadius: 14,
            border: `1px solid ${BORDER}`,
            boxShadow: "0 2px 5px -2px rgba(60,40,20,0.06), 0 18px 36px -18px rgba(60,40,20,0.22)",
            overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", padding: "22px 26px 18px" }}>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
              <span style={{ fontSize: 19, fontWeight: 600 }}>Bill</span>
              <span style={{ fontSize: 15, color: MUTED }}>
                {TOUR.invoiceNumber}, {TOUR.client}
              </span>
            </div>
            <div style={{ display: "flex", gap: 3, marginTop: 14 }}>
              {strip.map((day) => (
                <div
                  key={day.date}
                  style={{
                    display: "flex",
                    flex: 1,
                    height: 28,
                    borderRadius: 4,
                    alignItems: "center",
                    justifyContent: "flex-end",
                    paddingRight: 6,
                    fontSize: 11,
                    fontWeight: 600,
                    color: CARD,
                    ...(day.type === "work"
                      ? { background: PRIMARY }
                      : day.type === "dark"
                        ? { background: DARK }
                        : {
                            backgroundColor: TINT,
                            backgroundImage: `repeating-linear-gradient(135deg, ${LINE} 0px, ${LINE} 1.5px, transparent 1.5px, transparent 5px)`,
                            border: `1px solid ${LINE}`,
                          }),
                  }}
                >
                  {day.overtimeHours ? `+${day.overtimeHours}h` : ""}
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 3, marginTop: 6 }}>
              {strip.map((day) => (
                <span key={day.date} style={{ display: "flex", flex: 1, fontSize: 12, color: MUTED, gap: 3 }}>
                  {weekday(day.date)}
                  <span style={{ color: INK, fontWeight: 600 }}>{Number(day.date.slice(8))}</span>
                </span>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", padding: "0 26px" }}>
            {lines.map((line) => (
              <div
                key={line.label}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "11px 0",
                  borderTop: `1px solid ${BORDER}`,
                }}
              >
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <span style={{ fontSize: 18, fontWeight: 600 }}>{line.label}</span>
                  <span style={{ fontSize: 13, color: MUTED, marginTop: 2 }}>{line.how}</span>
                </div>
                <span style={{ fontFamily: "Instrument Sans Narrow", fontSize: 18 }}>
                  {gbp(line.amount)}
                </span>
              </div>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              marginTop: 4,
              padding: "16px 26px 20px",
              background: SUB,
              borderTop: `1px solid ${INPUT}`,
            }}
          >
            <span style={{ fontSize: 18, color: INK_2, paddingBottom: 4 }}>Total</span>
            <span
              style={{
                display: "flex",
                fontFamily: "Instrument Sans Narrow",
                fontSize: 40,
                letterSpacing: "-0.025em",
                lineHeight: 1,
              }}
            >
              {total.slice(0, -3)}
              <span style={{ color: MUTED }}>{total.slice(-3)}</span>
            </span>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Instrument Sans", data: regular, weight: 400, style: "normal" },
        { name: "Instrument Sans", data: semibold, weight: 600, style: "normal" },
        { name: "Instrument Sans Narrow", data: narrow, weight: 600, style: "normal" },
      ],
    },
  );
}
