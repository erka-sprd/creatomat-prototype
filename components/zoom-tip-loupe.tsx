"use client"

import { useEffect, useRef, useState } from "react"

import {
  ZOOM_TIP_LOUPE_PERIOD_MS,
  ZOOM_TIP_LOUPE_TEXT,
  ZOOM_TIP_MAGNIFY,
} from "@/lib/designer-constants"

// The zoom tip on the session's first stitched preview. It replaced a green
// "Preview is done" message under the canvas (EmbroideryZoomTipDock, still on
// the embroidery handoff), which read as a success message and was missed.

/** The stitched render and the size it's drawn at on the canvas, in px. */
export type StitchCloseUp = { src: string; width: number; height: number }

// Where the magnifier is over the design, as fractions of it, `t` ms in: a
// slow figure-of-eight around the middle, kept inside the design.
const loupePathAt = (t: number) => {
  const a = (t / ZOOM_TIP_LOUPE_PERIOD_MS) * Math.PI * 2
  return { u: 0.5 + 0.3 * Math.sin(a), v: 0.5 + 0.22 * Math.sin(2 * a) }
}

const stopPress = (e: { stopPropagation: () => void }) => e.stopPropagation()
// How long the glass and bubble take to shrink away once clicked.
const LOUPE_EXIT_MS = 300

// On the design itself. The stitched preview stays as it is, and a
// magnifying glass drifts slowly over it, showing the part under it bigger
// (ZOOM_TIP_MAGNIFY) — with a dark bubble above the design. Nothing at the
// bottom: the row stays as it is. Placed in the print-area box, over the
// design's footprint (`bbox`, fractions of the print area).
export function ZoomTipLoupe({
  open,
  bbox,
  closeUp,
  zIndex,
  onZoomIn,
}: {
  open: boolean
  bbox: { x: number; y: number; w: number; h: number } | null
  closeUp: StitchCloseUp | null
  zIndex: number
  onZoomIn: () => void
}) {
  const lensRef = useRef<HTMLDivElement>(null)
  const glassRef = useRef<HTMLSpanElement>(null)
  const shown = open && !!bbox && !!closeUp
  // A click shrinks and fades the glass and bubble away first, then zooms in
  // — the zoom re-lays the canvas, which would cut a fade short.
  const [leaving, setLeaving] = useState(false)
  const exitTimerRef = useRef(0)
  useEffect(() => () => clearTimeout(exitTimerRef.current), [])
  const leave = () => {
    if (leaving) return
    setLeaving(true)
    exitTimerRef.current = window.setTimeout(() => {
      setLeaving(false)
      onZoomIn()
    }, LOUPE_EXIT_MS)
  }
  const width = closeUp?.width ?? 0
  const height = closeUp?.height ?? 0
  const size = Math.round(Math.min(104, Math.max(80, Math.min(width, height) * 0.6)))

  // Moved frame by frame straight on the elements — no re-render per frame.
  useEffect(() => {
    if (!shown) return
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const magW = width * ZOOM_TIP_MAGNIFY
    const magH = height * ZOOM_TIP_MAGNIFY
    let frame = 0
    const start = performance.now()
    const place = (now: number) => {
      const { u, v } = still ? { u: 0.5, v: 0.5 } : loupePathAt(now - start)
      if (lensRef.current) {
        lensRef.current.style.transform = `translate(${u * width - size / 2}px, ${v * height - size / 2}px)`
      }
      if (glassRef.current) {
        glassRef.current.style.backgroundPosition = `${size / 2 - u * magW}px ${size / 2 - v * magH}px`
      }
      if (!still) frame = requestAnimationFrame(place)
    }
    place(start)
    return () => cancelAnimationFrame(frame)
  }, [shown, width, height, size])

  if (!shown || !bbox || !closeUp) return null
  const box = bbox
  const shot = closeUp
  const gone = leaving
  return (
    <div
      className="zoom-tip-loupe-in pointer-events-none absolute"
      style={{
        left: `${box.x * 100}%`,
        top: `${box.y * 100}%`,
        width: `${box.w * 100}%`,
        height: `${box.h * 100}%`,
        zIndex,
      }}
    >
      {/* The glass and its bubble move together. */}
      <div
        ref={lensRef}
        className="absolute top-0 left-0 will-change-transform"
        style={{ width: size, height: size }}
      >
        <div
          className={`group size-full transition-[opacity,scale] duration-300 ease-out motion-reduce:transition-none ${
            gone ? "pointer-events-none scale-75 opacity-0" : ""
          }`}
        >
          <button
            type="button"
            aria-label={ZOOM_TIP_LOUPE_TEXT}
            onClick={leave}
            onPointerDown={stopPress}
            onMouseDown={stopPress}
            className="pointer-events-auto block size-full cursor-zoom-in"
          >
            <span
              ref={glassRef}
              aria-hidden="true"
              // The blur hides the design's own, unmagnified pixels under the
              // glass wherever the close-up is transparent.
              // Hovering the glass or its bubble grows it a little.
              className="relative block size-full rounded-full border-[3px] border-neutral-900 bg-no-repeat backdrop-blur-xl transition-transform duration-300 ease-out group-hover:scale-115 motion-reduce:transition-none shadow-[0_8px_24px_rgba(0,0,0,0.4),inset_0_0_0_2px_rgba(255,255,255,0.7)]"
              style={{
                backgroundImage: `url(${shot.src})`,
                backgroundSize: `${width * ZOOM_TIP_MAGNIFY}px ${height * ZOOM_TIP_MAGNIFY}px`,
                backgroundColor: "transparent",
              }}
            />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={leave}
            onPointerDown={stopPress}
            onMouseDown={stopPress}
            className="pointer-events-auto absolute bottom-[calc(100%+12px)] left-1/2 z-10 flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full bg-black py-2 pr-3.5 pl-2 text-sm leading-none font-semibold whitespace-nowrap text-white shadow-[0_6px_16px_rgba(0,0,0,0.25)]"
          >
            {/* The preview is done: the good-size green's ✓. */}
            <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-[#16A34A] text-[10px] leading-none font-bold text-white">
              ✓
            </span>
            {ZOOM_TIP_LOUPE_TEXT}
            <span className="absolute top-full left-1/2 size-0 -translate-x-1/2 border-x-[7px] border-t-[7px] border-x-transparent border-t-black" />
          </button>
        </div>
      </div>
    </div>
  )
}
