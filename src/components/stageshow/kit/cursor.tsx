import type { ReactNode, Ref } from 'react'
import { MacGrab, MacIbeam, MacPointer } from './cursors'
import type { Point } from './measure'
import './cursor.css'

// The cursor a stage draws: the glyph for each kind and where its hotspot sits.

/** pointer: the arrow. ibeam: over text. grab: the closed hand while a drag is held. */
export type CursorKind = 'pointer' | 'ibeam' | 'grab'

const GLYPHS: Record<CursorKind, () => ReactNode> = {
  pointer: MacPointer,
  ibeam: MacIbeam,
  grab: MacGrab,
}

// Where each glyph's hotspot sits inside its box, so the point is the click.
const HOTSPOT: Record<CursorKind, Point> = {
  pointer: { x: 7.5, y: 5.25 },
  ibeam: { x: 5, y: 8 },
  grab: { x: 12, y: 12 },
}

/** The cursor element. The stage moves it (a transform on cursorRef) and marks it pressed or idle. */
export function Cursor({ cursorRef, kind }: { cursorRef: Ref<HTMLDivElement>; kind: CursorKind }) {
  return (
    <div ref={cursorRef} className="ss-cursor" data-kind={kind} aria-hidden>
      <div className="ss-cursor__press">
        {(Object.keys(GLYPHS) as CursorKind[]).map((k) => {
          const Glyph = GLYPHS[k]
          const hot = HOTSPOT[k]
          return (
            <div
              key={k}
              className="ss-cursor__glyph"
              data-glyph={k}
              data-active={k === kind}
              style={{ marginLeft: -hot.x, marginTop: -hot.y, transformOrigin: `${hot.x}px ${hot.y}px` }}
            >
              <Glyph />
            </div>
          )
        })}
      </div>
    </div>
  )
}
