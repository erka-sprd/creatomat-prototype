"use client"

import { useEffect, useRef, useState } from "react"

import { dockClass, dockDelay, useDockPresence } from "@/components/embroidery-label"
import { KitButton } from "@/components/kit-button"
import {
  ZOOM_TIP_LOUPE_PERIOD_MS,
  ZOOM_TIP_LOUPE_TEXT,
  ZOOM_TIP_MAGNIFY,
  ZOOM_TIP_TASK_BODY,
  ZOOM_TIP_TASK_TITLE,
} from "@/lib/designer-constants"

// TEMPORARY — two alternatives to the green "Preview is done" zoom tip
// (EmbroideryZoomTipDock), which read as a success message and got missed.

/** The stitched render and the size it's drawn at on the canvas, in px. */
export type StitchCloseUp = { src: string; width: number; height: number }

function MagnifierIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="2.2" />
      <path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M10.5 7.5v6M7.5 10.5h6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** A round window onto the middle of the stitched render, magnified. */
function CloseUp({ closeUp, size }: { closeUp: StitchCloseUp; size: number }) {
  const w = closeUp.width * ZOOM_TIP_MAGNIFY
  const h = closeUp.height * ZOOM_TIP_MAGNIFY
  return (
    <span
      aria-hidden="true"
      className="block rounded-full bg-neutral-100 bg-no-repeat"
      style={{
        width: size,
        height: size,
        backgroundImage: `url(${closeUp.src})`,
        backgroundSize: `${w}px ${h}px`,
        backgroundPosition: `${size / 2 - w / 2}px ${size / 2 - h / 2}px`,
      }}
    />
  )
}

// A: a to-do, not a result. Same spot as today's tip, holding the row back
// the same way, but neutral (no green ✓), led by what to do, with a close-up
// of the real stitches as the reason to look — and a primary button.
export function ZoomTipTaskDock({
  open,
  closeUp,
  onZoomIn,
}: {
  open: boolean
  closeUp: StitchCloseUp | null
  onZoomIn: () => void
}) {
  const [shownCloseUp, setShownCloseUp] = useState(closeUp)
  if (closeUp && closeUp !== shownCloseUp) setShownCloseUp(closeUp)
  const { mounted, entered } = useDockPresence(open)
  if (!mounted) return null
  return (
    <div
      aria-hidden={!entered}
      className={dockClass(entered)}
      style={{ transitionDelay: dockDelay(entered) }}
    >
      <div
        role="status"
        className="flex items-center gap-4 rounded-2xl border border-neutral-200 bg-white p-3 pr-4 shadow-[0_8px_24px_rgba(0,0,0,0.12)] max-dlg:w-[calc(100cqw-48px)]"
      >
        <button
          type="button"
          onClick={onZoomIn}
          tabIndex={-1}
          aria-hidden="true"
          className="zoom-tip-ring relative shrink-0 cursor-pointer rounded-full border-2 border-black"
        >
          {shownCloseUp ? (
            <CloseUp closeUp={shownCloseUp} size={56} />
          ) : (
            <span className="flex size-14 items-center justify-center rounded-full bg-neutral-100">
              <MagnifierIcon className="size-6" />
            </span>
          )}
          <span className="absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full bg-black text-white">
            <MagnifierIcon className="size-3.5" />
          </span>
        </button>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-sm leading-tight font-semibold text-black">
            {ZOOM_TIP_TASK_TITLE}
          </span>
          <span className="text-xs leading-snug text-neutral-600 dlg:max-w-56">
            {ZOOM_TIP_TASK_BODY}
          </span>
        </div>
        <KitButton
          onClick={onZoomIn}
          tabIndex={entered ? 0 : -1}
          className="shrink-0 whitespace-nowrap"
          startIcon={<MagnifierIcon />}
        >
          Zoom in
        </KitButton>
      </div>
    </div>
  )
}

// Where the magnifier is over the design, as fractions of it, `t` ms in: a
// slow figure-of-eight around the middle, kept inside the design.
const loupePathAt = (t: number) => {
  const a = (t / ZOOM_TIP_LOUPE_PERIOD_MS) * Math.PI * 2
  return { u: 0.5 + 0.3 * Math.sin(a), v: 0.5 + 0.22 * Math.sin(2 * a) }
}

const stopPress = (e: { stopPropagation: () => void }) => e.stopPropagation()
// How long the glass and bubble take to shrink away once clicked.
const LOUPE_EXIT_MS = 300

// B: on the design itself. The stitched preview stays as it is, and a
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
