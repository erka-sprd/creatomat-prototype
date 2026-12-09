"use client"

import { ColorBubble, RainbowBubble } from "@/components/mobile/color-bubbles"
import { colorName, isColorDarkTone, isColorMatch } from "@/lib/image-colors"
import { DESIGN_COLOR_ROWS } from "@/lib/mobile-design-colors"
import { THREAD_PALETTE, threadColorName } from "@/lib/thread-colors"

// The image colours inside the mobile "Edit image" sheet — create-omat's
// mobile ColorPanel, `design` variant (src/components/ui/mobile-edit/
// ColorPanel.tsx). An image with several colours first shows them as one strip
// ("Tap to change image colors", or Reset colors once any is changed); a tap
// on one expands to the picker, which the sheet shows in place of its tabs.
// An image with a single colour gets the picker straight away.

type MobileImageColor = { initialColor: string; currentColor: string }

type MobileImageColorsProps = {
    colors: MobileImageColor[]
    /** The picker is up (the sheet swaps its tabs for it). */
    expanded: boolean
    activeIndex: number
    /** Tap on a colour of the collapsed strip. */
    onExpand: (index: number) => void
    onActiveIndexChange: (index: number) => void
    onChange: (initialColor: string, color: string) => void
    onReset: () => void
    lastCustomColor: string | null
    onShowCustomPicker: () => void
    /** Embroidery: thread colours only, under their names, no custom colour. */
    threads?: boolean
}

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

export function MobileImageColors({
    colors,
    expanded,
    activeIndex,
    onExpand,
    onActiveIndexChange,
    onChange,
    onReset,
    lastCustomColor,
    onShowCustomPicker,
    threads = false,
}: MobileImageColorsProps) {
    const active = colors[activeIndex] ?? colors[0]
    const sourceColor = active?.currentColor ?? ""
    const isRecolored = colors.some(color => color.currentColor !== color.initialColor)
    const nameOf = threads ? threadColorName : colorName
    const isActive = (color: string) => !!sourceColor && isColorMatch(sourceColor, color)
    const pick = (color: string) => {
        if (active) onChange(active.initialColor, color)
    }

    if (colors.length > 1 && !expanded) {
        return (
            <div className="flex w-full flex-col items-center gap-4">
                <div className="flex h-10 w-full max-w-[240px] items-center justify-center overflow-hidden rounded-2xl border border-white">
                    {colors.map((color, index) => (
                        <button
                            key={index}
                            type="button"
                            aria-label={`Change ${nameOf(color.currentColor)}`}
                            onClick={() => onExpand(index)}
                            className={
                                "relative flex h-full flex-1 basis-0 cursor-pointer items-center justify-center transition-all " +
                                (isColorMatch(color.currentColor, "#FFFFFF")
                                    ? "border border-black/20 "
                                    : "") +
                                (index === 0 ? "rounded-l-2xl " : "") +
                                (index === colors.length - 1 ? "rounded-r-2xl" : "")
                            }
                            style={{ backgroundColor: color.currentColor }}
                        />
                    ))}
                </div>
                <span className="text-center text-sm leading-5 font-normal text-black">
                    {isRecolored ? (
                        <button
                            type="button"
                            onClick={onReset}
                            className="inline-flex cursor-pointer items-center gap-1 text-black"
                        >
                            <ResetIcon /> Reset colors
                        </button>
                    ) : (
                        "Tap to change image colors"
                    )}
                </span>
            </div>
        )
    }

    const rows = threads ? [THREAD_PALETTE] : DESIGN_COLOR_ROWS
    const isInPalette = rows.flat().some(color => isColorMatch(color, sourceColor))
    const isInitialColor = !!active && isColorMatch(active.currentColor, active.initialColor)
    const rainbowColor = !isInPalette && !isInitialColor ? sourceColor : lastCustomColor

    return (
        <div className="flex flex-col items-center gap-3 px-4">
            {colors.length > 1 && (
                <div className="flex h-10 w-60 overflow-hidden rounded-2xl border border-white">
                    {colors.map((color, index) => {
                        const hex = color.currentColor
                        const current = activeIndex === index
                        return (
                            <button
                                key={index}
                                type="button"
                                onClick={() => onActiveIndexChange(index)}
                                className={
                                    "relative flex h-full flex-1 cursor-pointer items-center justify-center transition-all " +
                                    (current
                                        ? "z-10 w-[100px] flex-none border-black ring-2 ring-black ring-inset "
                                        : "") +
                                    (current && index === 0 ? "rounded-l-2xl " : "") +
                                    (current && index === colors.length - 1 ? "rounded-r-2xl" : "")
                                }
                                style={{ backgroundColor: hex }}
                            >
                                {current && (
                                    <span
                                        className={
                                            "truncate px-1 text-xs leading-5 font-medium tracking-wider " +
                                            (isColorDarkTone(hex) ? "text-white/90" : "text-black")
                                        }
                                    >
                                        {nameOf(hex)}
                                    </span>
                                )}
                            </button>
                        )
                    })}
                </div>
            )}

            <div className="flex flex-col gap-2">
                {rows.map((row, i) => (
                    <div
                        key={i}
                        className="grid grid-cols-8 justify-items-center gap-x-2 gap-y-2.5"
                    >
                        {row.map(color => (
                            <ColorBubble
                                key={color}
                                color={color}
                                isActive={isActive(color)}
                                onClick={() => pick(color)}
                            />
                        ))}
                    </div>
                ))}
            </div>

            {/* The image's own colours and the custom picker — not in
                embroidery, which stitches thread colours only. */}
            {!threads && (
                <div className="flex items-center justify-center gap-2.5 pb-2">
                    {!isInPalette &&
                        colors.map((color, index) => (
                            <ColorBubble
                                key={index}
                                color={color.initialColor}
                                isActive={isColorMatch(sourceColor, color.initialColor)}
                                onClick={() => pick(color.initialColor)}
                            />
                        ))}
                    <RainbowBubble lastCustomColor={rainbowColor} onClick={onShowCustomPicker} />
                </div>
            )}
        </div>
    )
}
