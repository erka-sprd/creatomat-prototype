"use client"

import { useEffect, useState } from "react"

import CustomColorPanel from "@/components/mobile/custom-color-panel"
import { MASTER_COLOR_PALETTE } from "@/components/ui/text-color-panel/TextColorPanel"
import {
  DESIGN_EXTRA_COLOR,
  colorName,
  isColorDarkTone,
  isColorLight,
  isColorMatch,
} from "@/lib/image-colors"
import { THREAD_PALETTE, threadColorName } from "@/lib/thread-colors"

export type ImageColor = { initialColor: string; currentColor: string }

type ImageColorsPanelProps = {
  open: boolean
  onClose: () => void
  /** The selected image's id: a new image starts on its first colour. */
  imageId: string | null
  /** Its artwork colours and what each shows as now. */
  colors: ImageColor[]
  /** Swap artwork colour `initialColor` for `color`. */
  onChange: (initialColor: string, color: string) => void
  onReset: () => void
  /** Embroidery: only the thread colours are offered, under their own names. */
  threads?: boolean
}

const RAINBOW =
  "conic-gradient(from 90deg, rgba(43, 113, 247, 1) 0deg, rgba(254, 48, 195, 1) 83.07deg, rgba(254, 28, 31, 1) 157.5deg, rgba(244, 245, 71, 1) 240.57deg, rgba(1, 241, 87, 1) 294.23deg, rgba(102, 102, 102, 1) 360deg)"

function ResetIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M5.97279 2.70765e-05C8.99188 0.00908166 11.534 2.26003 11.9085 5.25582C12.283 8.25161 10.3731 11.0591 7.44915 11.811C5.1471 12.4029 2.78103 11.5756 1.33347 9.82817L1.33341 11.3069C1.33341 11.6488 1.07605 11.9305 0.744489 11.9691L0.666742 11.9735C0.324851 11.9735 0.0430704 11.7162 0.00456036 11.3846L7.52098e-05 11.3069V7.97354C7.52098e-05 7.63165 0.257435 7.34986 0.588994 7.31135L0.666742 7.30687H4.00008C4.36827 7.30687 4.66674 7.60535 4.66674 7.97354C4.66674 8.31543 4.40938 8.59721 4.07782 8.63572L4.00008 8.6402L2.10646 8.64083C3.19414 10.2276 5.18461 11.0166 7.11708 10.5196C9.39128 9.93483 10.8767 7.75126 10.5855 5.4212C10.2942 3.09114 8.31698 1.3404 5.9688 1.33335C3.62061 1.32635 1.63294 3.06524 1.32775 5.39351C1.2799 5.75858 0.945165 6.01573 0.580098 5.96788C0.215031 5.92003 -0.0421227 5.58529 0.00572962 5.22023C0.398111 2.22673 2.95368 -0.00897306 5.97279 2.70765e-05Z"
        fill="currentColor"
      />
    </svg>
  )
}

// create-omat's ColorBubble at desktop size: a ringed swatch, the active one
// with a white inner border and a tone-aware check.
function Bubble({
  color,
  name,
  isActive,
  onClick,
}: {
  color: string
  name: string
  isActive: boolean
  onClick: () => void
}) {
  const dark = isColorDarkTone(color)
  return (
    <button
      type="button"
      aria-label={name}
      title={`${name}\n${color.toUpperCase()}`}
      onClick={onClick}
      className={`group relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-all ${
        isActive
          ? "z-10 ring-1 ring-black outline outline-[1.5px] outline-offset-[-2.5px] outline-white"
          : "border border-black/20 outline outline-offset-[-1px] outline-black/10 hover:outline-1 hover:outline-black"
      }`}
      style={{ background: color }}
    >
      {isActive && (
        <span
          className={`flex size-full items-center justify-center rounded-full border-[2px] border-white shadow-[inset_0_0_0_1.5px_rgba(0,0,0,0.2)] ${
            dark ? "text-white" : "text-black"
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            width="17"
            height="17"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </span>
      )}
    </button>
  )
}

// create-omat's ColorPanel in design mode ("Image Colors"): the left drawer
// with Reset colors, a strip of the image's colours (when it has more than
// one) to pick which to change, the palette, the image's own colours that
// aren't in the palette, and the rainbow bubble opening the custom picker.
export function ImageColorsPanel({
  open,
  onClose,
  imageId,
  colors,
  onChange,
  onReset,
  threads = false,
}: ImageColorsPanelProps) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [showCustomPicker, setShowCustomPicker] = useState(false)
  const [lastCustomColor, setLastCustomColor] = useState<string | null>(null)

  useEffect(() => {
    setActiveIndex(0)
    setShowCustomPicker(false)
  }, [imageId])
  useEffect(() => {
    if (!open) setShowCustomPicker(false)
  }, [open])
  useEffect(() => {
    if (colors.length > 0 && activeIndex >= colors.length) setActiveIndex(0)
  }, [colors.length, activeIndex])

  useEffect(() => {
    if (threads) setShowCustomPicker(false)
  }, [threads])

  const palette = threads ? [...THREAD_PALETTE] : [...MASTER_COLOR_PALETTE.flat(), DESIGN_EXTRA_COLOR]
  const nameOf = threads ? threadColorName : colorName
  const active = colors[activeIndex] ?? colors[0]
  const sourceColor = active?.currentColor ?? ""
  const isRecolored = colors.some(color => color.currentColor !== color.initialColor)
  const uniqueInitialColors = colors
    .map(color => color.initialColor)
    .filter(initial => !palette.some(entry => isColorMatch(entry, initial)))
  const isActive = (color: string) => !!sourceColor && isColorMatch(sourceColor, color)
  const pick = (color: string) => {
    if (active) onChange(active.initialColor, color)
  }

  return (
    <div
      data-image-colors-panel="true"
      className={`absolute inset-y-[4px] left-[4px] z-40 flex w-[275px] flex-col rounded-[12px] bg-white shadow-[32px_0px_50px_0px_rgba(0,0,0,0.05)] transition-transform duration-300 ease-out ${
        open ? "translate-x-0" : "-translate-x-[calc(100%+100px)]"
      }`}
    >
      {!showCustomPicker ? (
        <div className="flex-1 overflow-y-auto">
          <div className="px-7 pt-6">
            <h3 className="font-display mb-1 text-lg leading-[26px] font-medium">Image Colors</h3>
            <button
              type="button"
              onClick={onReset}
              disabled={!isRecolored}
              className={`mb-4 flex w-full items-center gap-1.5 pt-2 pb-4 text-left text-sm leading-4 transition-opacity ${
                isRecolored
                  ? "cursor-pointer font-normal text-black opacity-100"
                  : "cursor-not-allowed font-medium text-neutral-500 opacity-50"
              }`}
            >
              <span className="shrink-0 leading-none">
                <ResetIcon />
              </span>
              <span className="min-w-0 truncate">Reset colors</span>
            </button>
            {colors.length > 1 && (
              <div className="mx-auto mb-4 flex h-9 w-[228px] rounded-2xl border border-white">
                {colors.map((color, i) => {
                  const hex = color.currentColor
                  const current = i === activeIndex
                  const first = i === 0
                  const last = i === colors.length - 1
                  const dark = isColorDarkTone(hex)
                  const classes = [
                    "flex h-full cursor-pointer items-center justify-center transition-all duration-200",
                    current ? "z-10 flex-[2.5] px-1" : "flex-1 border-y border-black/20",
                    current && (dark ? "border-2 border-white/50" : "border-2 border-black"),
                    current && first && "rounded-l-[15px]",
                    current && last && "rounded-r-[15px]",
                    !current && isColorLight(hex) && "border-x border-black/20",
                    first && !current && "rounded-l-[15px] border-l border-black/20",
                    last && !current && "rounded-r-[15px] border-r border-l-0 border-black/20",
                  ]
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setActiveIndex(i)}
                      className={classes.filter(Boolean).join(" ")}
                      style={{ backgroundColor: hex }}
                    >
                      {current && (
                        <span
                          className={`truncate text-xs font-medium ${
                            dark ? "text-white" : "text-black"
                          }`}
                        >
                          {nameOf(hex)}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          <div className="mt-4 px-6 pt-2 pb-6">
            <div className="grid w-[228px] grid-cols-5 gap-x-3 gap-y-3">
              {palette.map(color => (
                <Bubble
                  key={color}
                  color={color}
                  name={nameOf(color)}
                  isActive={isActive(color)}
                  onClick={() => pick(color)}
                />
              ))}
              {/* The image's own colours and the custom picker: not in
                  embroidery, which stitches thread colours only. */}
              {!threads &&
                uniqueInitialColors.map((color, i) => (
                  <Bubble
                    key={`initial-${i}`}
                    color={color}
                    name={nameOf(color)}
                    isActive={isActive(color)}
                    onClick={() => pick(color)}
                  />
                ))}
              {!threads && (
                <button
                  type="button"
                  aria-label="Choose custom color"
                  onClick={() => setShowCustomPicker(true)}
                  className="relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-all"
                  style={{ background: RAINBOW }}
                >
                  <span
                    className={`rounded-full ${
                      lastCustomColor ? "size-7 border-[4px] border-white" : "size-6 bg-white"
                    }`}
                    style={{ backgroundColor: lastCustomColor ?? "white" }}
                  />
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          <div className="px-7 pt-4">
            <div className="flex h-full items-center gap-2 pt-1">
              <button
                type="button"
                aria-label="Back to colors"
                onClick={() => setShowCustomPicker(false)}
                className="cursor-pointer pr-2"
              >
                <img src="/icons/icon-chevron-left.svg" alt="" className="size-6" />
              </button>
              <span className="font-display text-lg leading-[26px] font-black">Custom color</span>
            </div>
            <span className="text-sm leading-5 font-medium">{sourceColor.toUpperCase()}</span>
          </div>
          <div className="px-4 pt-2">
            {sourceColor && (
              <CustomColorPanel
                currentColor={sourceColor}
                onColorChange={color => {
                  pick(color)
                  setLastCustomColor(color)
                }}
              />
            )}
          </div>
        </div>
      )}
      <button
        type="button"
        aria-label="Close image colors panel"
        onClick={onClose}
        className="absolute top-1/2 -right-3.5 -translate-y-1/2 cursor-pointer rounded-2xl border border-neutral-200 bg-white px-0.5 py-3 hover:bg-neutral-50"
      >
        <img src="/icons/icon-chevron-left.svg" alt="" className="size-6" />
      </button>
    </div>
  )
}
