"use client"

import { useEffect, useRef, useState } from "react"

import {
  ZOOM_TIP_LOUPE_PERIOD_MS,
  ZOOM_TIP_LOUPE_TEXT,
  ZOOM_TIP_MAGNIFY,
} from "@/lib/designer-constants"

// The zoom tip on the session's first stitched preview — in the designer and
// on the embroidery handoff (§2). It replaced a green "Preview is done"
// message under the canvas, which read as a success message and was missed.

/** The stitched render and the size it's drawn at on the canvas, in px. */
export type StitchCloseUp = { src: string; width: number; height: number }

type Rect = { x: number; y: number; w: number; h: number }

// Where the magnifier is over the design, as fractions of it, `t` ms in: a
// slow figure-of-eight around the middle, kept inside the design.
const loupePathAt = (t: number) => {
  const a = (t / ZOOM_TIP_LOUPE_PERIOD_MS) * Math.PI * 2
  return { u: 0.5 + 0.3 * Math.sin(a), v: 0.5 + 0.22 * Math.sin(2 * a) }
}

// The glass grows with the design: about three quarters of its average side,
// within these bounds — a small text gets a small glass, a big print a big one.
const LOUPE_SIDE_SHARE = 0.75
const LOUPE_MIN_PX = 56
const LOUPE_MAX_PX = 220
const loupeSize = (w: number, h: number) =>
  Math.round(Math.min(LOUPE_MAX_PX, Math.max(LOUPE_MIN_PX, Math.sqrt(w * h) * LOUPE_SIDE_SHARE)))

// The glass's rim; its picture is laid out inside it.
const RIM_PX = 3

const stopPress = (e: { stopPropagation: () => void }) => e.stopPropagation()
// How long the glass and bubble take to shrink away once clicked.
const LOUPE_EXIT_MS = 300

// Where an object-contain image is drawn inside its box.
function containRect(img: HTMLImageElement, box: Rect): Rect {
  const nw = img.naturalWidth
  const nh = img.naturalHeight
  if (!nw || !nh) return box
  const scale = Math.min(box.w / nw, box.h / nh)
  const w = nw * scale
  const h = nh * scale
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h }
}

// The canvas colour round the product photo: the first painted background
// from `el` up.
function backgroundBehind(el: HTMLElement | null): string {
  for (let node = el; node; node = node.parentElement) {
    const bg = getComputedStyle(node).backgroundColor
    if (bg && bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)") return bg
  }
  return "transparent"
}

// A layer of the glass's picture: `rect` (product-stage px) magnified around
// the glass's centre (cx, cy), for a glass `size` across.
const layerAt = (rect: Rect, cx: number, cy: number, size: number) => {
  const m = ZOOM_TIP_MAGNIFY
  const mid = size / 2 - RIM_PX
  return {
    size: `${rect.w * m}px ${rect.h * m}px`,
    position: `${(rect.x - cx) * m + mid}px ${(rect.y - cy) * m + mid}px`,
  }
}

// On the design itself. The stitched preview stays as it is, and a
// magnifying glass drifts slowly over it, showing what's under it — the
// stitches and the product around them — bigger (ZOOM_TIP_MAGNIFY), with
// the bubble riding on top. Nothing at the bottom: the row stays as it is.
// Placed in the print-area box, over the design's footprint (`bbox`,
// fractions of the print area); the product photo is the <img> beside that
// box. Everything is measured in the product stage's own layout px, so a
// phone's pinch transform (or a handoff's zoom) doesn't skew it.
export function ZoomTipLoupe({
  open,
  bbox,
  closeUp,
  zIndex,
  onZoomIn,
  exiting = false,
}: {
  open: boolean
  bbox: { x: number; y: number; w: number; h: number } | null
  closeUp: StitchCloseUp | null
  zIndex: number
  onZoomIn: () => void
  /** A scripted click (the handoff): shrink and fade away, as a real click does. */
  exiting?: boolean
}) {
  const rootRef = useRef<HTMLDivElement>(null)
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
  const stitchSrc = closeUp?.src ?? ""

  // Its own clock, so a re-render (a new but equal bbox) doesn't send it back
  // to the start of its path.
  const startRef = useRef<number | null>(null)
  if (!shown) startRef.current = null
  const [bx, by, bw, bh] = bbox ? [bbox.x, bbox.y, bbox.w, bbox.h] : [0, 0, 0, 0]

  // Moved frame by frame straight on the elements — no re-render per frame.
  useEffect(() => {
    if (!shown) return
    const root = rootRef.current
    const area = root?.parentElement
    const stage = area?.parentElement
    const productImg = stage?.querySelector(":scope > img") as HTMLImageElement | null
    if (!root || !area || !stage) return
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const canvasBg = backgroundBehind(stage)
    let frame = 0
    const start = (startRef.current ??= performance.now())
    const place = (now: number) => {
      const design: Rect = {
        x: area.offsetLeft + bx * area.offsetWidth,
        y: area.offsetTop + by * area.offsetHeight,
        w: bw * area.offsetWidth,
        h: bh * area.offsetHeight,
      }
      const size = loupeSize(design.w, design.h)
      const { u, v } = still ? { u: 0.5, v: 0.5 } : loupePathAt(now - start)
      const cx = design.x + u * design.w
      const cy = design.y + v * design.h
      const lens = lensRef.current
      const glass = glassRef.current
      if (lens) {
        lens.style.width = `${size}px`
        lens.style.height = `${size}px`
        lens.style.transform = `translate(${u * design.w - size / 2}px, ${v * design.h - size / 2}px)`
      }
      if (glass) {
        // The stitches on top, the product photo under them.
        const stitches = layerAt(design, cx, cy, size)
        const layers = [stitches]
        const images = [`url(${stitchSrc})`]
        if (productImg?.currentSrc || productImg?.src) {
          const product = containRect(productImg, {
            x: productImg.offsetLeft,
            y: productImg.offsetTop,
            w: productImg.offsetWidth,
            h: productImg.offsetHeight,
          })
          layers.push(layerAt(product, cx, cy, size))
          images.push(`url(${productImg.currentSrc || productImg.src})`)
        }
        glass.style.backgroundImage = images.join(", ")
        glass.style.backgroundSize = layers.map(l => l.size).join(", ")
        glass.style.backgroundPosition = layers.map(l => l.position).join(", ")
        glass.style.backgroundColor = canvasBg
      }
      if (!still) frame = requestAnimationFrame(place)
    }
    place(start)
    return () => cancelAnimationFrame(frame)
  }, [shown, bx, by, bw, bh, stitchSrc])

  if (!shown || !bbox) return null
  return (
    <div
      ref={rootRef}
      className="zoom-tip-loupe-in pointer-events-none absolute"
      style={{
        left: `${bbox.x * 100}%`,
        top: `${bbox.y * 100}%`,
        width: `${bbox.w * 100}%`,
        height: `${bbox.h * 100}%`,
        zIndex,
      }}
    >
      {/* The glass and its bubble move together. */}
      <div ref={lensRef} className="absolute top-0 left-0 will-change-transform">
        <div
          className={`group size-full transition-[opacity,scale] duration-300 ease-out motion-reduce:transition-none ${
            leaving || exiting ? "pointer-events-none scale-75 opacity-0" : ""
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
              // Hovering the glass or its bubble grows it a little.
              className="relative block size-full rounded-full border-[3px] border-neutral-900 bg-no-repeat shadow-[0_8px_24px_rgba(0,0,0,0.4),inset_0_0_0_2px_rgba(255,255,255,0.7)] transition-transform duration-300 ease-out group-hover:scale-115 motion-reduce:transition-none"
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
