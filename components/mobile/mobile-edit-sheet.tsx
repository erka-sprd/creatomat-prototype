"use client"

import MobileDrawer from "@/components/mobile/mobile-drawer"
import {
    COLOR_PALETTE,
    ColorBubble,
    RainbowBubble,
} from "@/components/mobile/color-bubbles"
import CustomColorPanel from "@/components/mobile/custom-color-panel"
import { MobileImageColors } from "@/components/mobile/mobile-image-colors"
import { THREAD_PALETTE } from "@/lib/thread-colors"
import { CurveStrip } from "@/components/ui/text-path/curve-tiles"
import {
    DeleteIcon,
    DuplicateIcon,
    KeyboardIcon,
    MinusIcon,
    PlusIcon,
} from "@/components/mobile/icons"
import { AlignIcon, BoldIcon, ItalicIcon, UnderlineIcon } from "@/components/ui/editor-bar"
import { WedgeSlider } from "@/components/ui/editor-bar/WedgeSlider"
import { FontButton } from "@/components/ui/font-panel/FontButton"
import { ShapeStrip } from "@/components/ui/shape-panel/ShapeStrip"
import { EffectSliders } from "@/components/ui/effects-panel/EffectSliders"
import { EffectStrip } from "@/components/ui/effects-panel/EffectStrip"
import { effectById, type AppliedEffect, type EffectDef } from "@/lib/effects"
import { MAX_FONT_SIZE, MIN_FONT_SIZE, fontsFor } from "@/lib/fonts"
import { type ShapeDef } from "@/lib/shapes"
import { type TextCurveId } from "@/lib/text-path"
import { ArrowLeft } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"

// Mobile edit bottom sheet — replica of create-omat's MobileEditDrawer
// (src/components/ui/mobile-edit/): pill tabs across the top (Write / Font /
// Size / Color / Format) with duplicate/delete at the row's end, a fixed
// 184px panel area under them, and no dim overlay / non-modal so the canvas
// stays visible while editing. Each panel mirrors its create-omat counterpart:
//   Font    a horizontal strip of 96px tiles (FontGrid mobile), not a grid
//   Format  bordered B / I / U buttons over the labelled alignment box
//   Color   the 8-column COLOR_PALETTE bubble grid + rainbow bubble that swaps
//           the sheet to the custom picker (back arrow in the title)
//   Size    minus / WedgeSlider / plus across the full width, the slider
//           reading out its percentage above the handle as create-omat does
//   Curve   the desktop panel's presets in one horizontal strip
// A selected graphic gets the "Edit image" version, opened by the editor
// bar's Shape or Effects: Remove Background (not wired) / Shapes / Effects
// tabs with duplicate/delete at the end.
//   Shapes   create-omat's ShapePanel strip
//   Effects  its EffectsPanel strip; the picked tile's sliders button swaps
//            the body for EffectControlsPanel, the effect's name and a back
//            arrow in the title

type TextValues = {
    fontFamily: string
    fontSize: number
    color: string
    colorSet: boolean
    textAlign: "left" | "center" | "right"
    bold: boolean
    italic: boolean
    underline: boolean
}

type MobileEditSheetProps = {
    open: boolean
    onClose: () => void
    blockType: "text" | "graphic" | null
    text: TextValues | null
    canBold: boolean
    canItalic: boolean
    onFontFamilyChange: (family: string) => void
    /** Largest size the print area allows — see the editor bar's maxFontSize. */
    maxFontSize: number
    onFontSizeChange: (size: number) => void
    /** The size gesture is over — see the editor bar's onFontSizeCommit. */
    onFontSizeCommit?: () => void
    onColorChange: (color: string) => void
    onTextAlignChange: (align: "left" | "center" | "right") => void
    onToggleBold: () => void
    onToggleItalic: () => void
    onToggleUnderline: () => void
    onDuplicate: () => void
    onDelete: () => void
    /** Enter inline text editing (create-omat's "Write" keyboard pill). */
    onWrite: () => void
    /** Which panel to show — set by whichever editor-bar item opened the sheet. */
    initialTab?: TextTab
    /** Active curve preset, or null while the text is on a straight baseline. */
    curveId: TextCurveId | null
    /** null clears the baseline — CE.SDK's setTextOnPath(id, null). */
    onCurveChange: (id: TextCurveId | null) => void
    /** The selected graphic's shape (lib/shapes); null when it has none. */
    graphicShapeId?: string | null
    onShapeChange?: (shape: ShapeDef | null) => void
    /** Which of the image's tabs is showing. */
    graphicTab?: GraphicTab
    onGraphicTabChange?: (tab: GraphicTab) => void
    /** The selected graphic's effect (lib/effects); null when it has none. */
    graphicEffect?: AppliedEffect | null
    onEffectPick?: (effect: EffectDef | null) => void
    onEffectValueChange?: (key: string, value: number) => void
    /**
     * Portal host. Given an element, the sheet is positioned absolutely inside
     * it instead of fixed to the viewport — how the handoff shows the real
     * sheet inside a demo frame rather than over the page.
     */
    container?: HTMLElement | null
    /** The selected graphic's artwork colours and what each shows as now. */
    graphicColors?: { initialColor: string; currentColor: string }[]
    onGraphicColorChange?: (initialColor: string, color: string) => void
    onGraphicColorsReset?: () => void
    /**
     * Embroidery: text and image colours come from the thread palette only, and
     * an image keeps just its Color tab (no shapes or effects are stitched).
     */
    threads?: boolean
}

const TEXT_TABS = ["Font", "Format", "Size", "Color", "Curve"] as const
export type TextTab = (typeof TEXT_TABS)[number]

type GraphicTab = "shapes" | "effects" | "colors"
// create-omat's DESIGN_MOBILE_PANELS order: shapes, effects, design-color.
const GRAPHIC_TABS: { id: GraphicTab; label: string }[] = [
    { id: "shapes", label: "Shapes" },
    { id: "effects", label: "Effects" },
    { id: "colors", label: "Color" },
]

export default function MobileEditSheet({
    open,
    onClose,
    blockType,
    text,
    canBold,
    canItalic,
    maxFontSize,
    onFontFamilyChange,
    onFontSizeChange,
    onFontSizeCommit,
    onColorChange,
    onTextAlignChange,
    onToggleBold,
    onToggleItalic,
    onToggleUnderline,
    onDuplicate,
    onDelete,
    onWrite,
    initialTab = "Font",
    curveId,
    onCurveChange,
    graphicShapeId = null,
    onShapeChange = () => {},
    graphicTab = "shapes",
    onGraphicTabChange = () => {},
    graphicEffect = null,
    onEffectPick = () => {},
    onEffectValueChange = () => {},
    container,
    graphicColors = [],
    onGraphicColorChange = () => {},
    onGraphicColorsReset = () => {},
    threads = false,
}: MobileEditSheetProps) {
    // The image colour picker fills the sheet in place of the tabs once one of
    // the image's colours is tapped (create-omat's isColorsExpanded).
    const [colorsExpanded, setColorsExpanded] = useState(false)
    const [activeColorIndex, setActiveColorIndex] = useState(0)
    useEffect(() => {
        setColorsExpanded(false)
    }, [graphicTab, open, blockType])
    useEffect(() => {
        if (activeColorIndex >= graphicColors.length) setActiveColorIndex(0)
    }, [graphicColors.length, activeColorIndex])
    const activeGraphicColor = graphicColors[activeColorIndex] ?? graphicColors[0]
    const graphicTabs = threads ? GRAPHIC_TABS.filter(tab => tab.id === "colors") : GRAPHIC_TABS
    // The effect whose sliders fill the sheet, or null for the tabs view.
    // Dropped on leaving the tab or the sheet, and if the effect is taken off.
    const [effectControls, setEffectControls] = useState<EffectDef | null>(null)
    useEffect(() => {
        setEffectControls(null)
    }, [graphicTab, open])
    useEffect(() => {
        if (effectControls && graphicEffect?.id !== effectControls.id) setEffectControls(null)
    }, [graphicEffect?.id, effectControls])
    const [activeTab, setActiveTab] = useState<TextTab>("Font")
    // The custom colour view replaces the whole sheet body, create-omat style;
    // the last colour picked there becomes the rainbow bubble's centre dot.
    const [showCustomPicker, setShowCustomPicker] = useState(false)
    const [lastCustomColor, setLastCustomColor] = useState<string | null>(null)

    // Open on whichever panel the editor bar asked for.
    useEffect(() => {
        if (open) setActiveTab(initialTab)
    }, [open, blockType, initialTab])

    // Leaving the tab (or the sheet) drops the picker view, as create-omat does
    // when activeMobilePanel changes.
    useEffect(() => {
        setShowCustomPicker(false)
    }, [activeTab, open, graphicTab, blockType])

    // The size slider paints an SVG track, so it needs a pixel width rather than
    // a flex rule. Measured through a CALLBACK ref, not an effect: the drawer
    // mounts its content on its own schedule, so an effect keyed on the open
    // state could run while the cell did not exist yet and never measure again
    // — which left the slider missing whenever the sheet opened straight onto
    // Size. A callback ref fires when the node actually appears, whenever that
    // is, and the observer keeps it right through rotation and resizes.
    const [sliderWidth, setSliderWidth] = useState(0)
    const sliderObserverRef = useRef<ResizeObserver | null>(null)
    const sliderCellRef = useCallback((node: HTMLDivElement | null) => {
        sliderObserverRef.current?.disconnect()
        sliderObserverRef.current = null
        if (!node) {
            setSliderWidth(0)
            return
        }
        const measure = () => setSliderWidth(node.clientWidth)
        measure()
        const ro = new ResizeObserver(measure)
        ro.observe(node)
        sliderObserverRef.current = ro
    }, [])

    // No rounding to whole pixels: the readout and the step buttons both work
    // in percent, and snapping the size to integers would make a "1%" step land
    // on anything but 1%.
    const sizeMax = Math.max(
        MIN_FONT_SIZE + 1,
        Math.min(MAX_FONT_SIZE, Math.floor(maxFontSize))
    )
    const clampSize = (v: number) => Math.min(sizeMax, Math.max(MIN_FONT_SIZE, v))
    const sizeValue = clampSize(text?.fontSize ?? MIN_FONT_SIZE)
    /** Move the size by whole percentage points of the slider's range. */
    const stepSizePercent = (delta: number) => {
        const range = sizeMax - MIN_FONT_SIZE
        const pct = ((sizeValue - MIN_FONT_SIZE) / range) * 100
        const next = Math.min(100, Math.max(0, Math.round(pct) + delta))
        onFontSizeChange(clampSize(MIN_FONT_SIZE + (next / 100) * range))
        onFontSizeCommit?.()
    }

    const title =
        blockType === "text" ? (
            showCustomPicker ? (
                <span className="flex h-full items-center gap-2 pt-1">
                    <button
                        type="button"
                        aria-label="Back"
                        onClick={() => setShowCustomPicker(false)}
                        className="-ml-1 cursor-pointer p-1"
                    >
                        <ArrowLeft className="size-6" strokeWidth={1.8} />
                    </button>
                    Custom color
                </span>
            ) : (
                "Text style"
            )
        ) : effectControls ? (
            <span className="flex h-full items-center gap-2 pt-1">
                <button
                    type="button"
                    aria-label="Back"
                    onClick={() => setEffectControls(null)}
                    className="-ml-1 cursor-pointer p-1"
                >
                    <ArrowLeft className="size-6" strokeWidth={1.8} />
                </button>
                {effectControls.label}
            </span>
        ) : showCustomPicker || colorsExpanded ? (
            // Back steps out one level: custom picker → colours → tabs.
            <span className="flex h-full items-center gap-2 pt-1">
                <button
                    type="button"
                    aria-label="Back"
                    onClick={() =>
                        showCustomPicker ? setShowCustomPicker(false) : setColorsExpanded(false)
                    }
                    className="-ml-1 cursor-pointer p-1"
                >
                    <ArrowLeft className="size-6" strokeWidth={1.8} />
                </button>
                {showCustomPicker ? "Custom color" : "Edit image colors"}
            </span>
        ) : (
            "Edit image"
        )
    const imageColors = (
        <MobileImageColors
            colors={graphicColors}
            expanded={colorsExpanded}
            activeIndex={activeColorIndex}
            onExpand={index => {
                setActiveColorIndex(index)
                setColorsExpanded(true)
            }}
            onActiveIndexChange={setActiveColorIndex}
            onChange={onGraphicColorChange}
            onReset={onGraphicColorsReset}
            lastCustomColor={lastCustomColor}
            onShowCustomPicker={() => setShowCustomPicker(true)}
            threads={threads}
        />
    )

    return (
        <MobileDrawer
            open={open}
            onOpenChange={o => {
                if (!o) onClose()
            }}
            overlay={false}
            modal={false}
            title={title}
            container={container}
        >
            {blockType === "text" && text && showCustomPicker ? (
                <div className="pb-[calc(8px+env(safe-area-inset-bottom))]">
                    <CustomColorPanel
                        currentColor={text.colorSet ? text.color : "#000000"}
                        onColorChange={color => {
                            onColorChange(color)
                            setLastCustomColor(color)
                        }}
                    />
                </div>
            ) : blockType === "text" && text ? (
                <div className="flex flex-col pb-[calc(8px+env(safe-area-inset-bottom))]">
                    {/* Pill tabs + duplicate/delete at the row's end, one scroller. */}
                    <div
                        // Named so anything outside can reach the row itself —
                        // the handoff scrolls the active tab into view and
                        // makes the row inert.
                        data-sheet-tabs="true"
                        className="no-scrollbar flex items-center gap-2 overflow-x-auto px-4 whitespace-nowrap"
                    >
                        <button
                            type="button"
                            onClick={onWrite}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full py-2 pr-4 pl-0 text-sm font-semibold transition"
                        >
                            <KeyboardIcon className="h-3 w-[17px]" />
                            Write
                        </button>
                        {TEXT_TABS.map(tab => (
                            <button
                                key={tab}
                                type="button"
                                onClick={() => setActiveTab(tab)}
                                className={
                                    "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full px-4 py-2 text-sm font-semibold transition " +
                                    (activeTab === tab ? "bg-neutral-100" : "")
                                }
                            >
                                {tab}
                            </button>
                        ))}
                        <div className="flex items-center gap-1 bg-white pl-2">
                            <button
                                type="button"
                                aria-label="Duplicate text"
                                onClick={onDuplicate}
                                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors active:bg-neutral-100"
                            >
                                <DuplicateIcon className="size-5" />
                            </button>
                            <button
                                type="button"
                                aria-label="Delete text"
                                onClick={() => {
                                    onDelete()
                                    onClose()
                                }}
                                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-red-600 transition-colors active:bg-neutral-50"
                            >
                                <DeleteIcon className="size-5" />
                            </button>
                        </div>
                    </div>

                    {/* Panel area — the fixed height create-omat's drawer keeps
                        (184px), panels centred inside it. */}
                    <div className="flex h-[184px] items-center justify-center">
                        {activeTab === "Font" && (
                            /* create-omat's FontGrid mobile: one horizontal
                               strip of 96px-wide tiles. */
                            <div className="no-scrollbar flex w-full items-center overflow-x-auto">
                                <div className="flex items-center gap-2 pr-4 pl-4">
                                    {fontsFor(threads).map(font => (
                                        <FontButton
                                            key={font.family}
                                            font={font}
                                            isSelected={font.family === text.fontFamily}
                                            onClick={f => onFontFamilyChange(f.family)}
                                            className="h-[100px] w-24 shrink-0"
                                        />
                                    ))}
                                </div>
                            </div>
                        )}

                        {activeTab === "Size" && (
                            /* Minus / slider / plus across the full width inside
                               the panel's padding, with create-omat's percentage
                               readout riding the handle. The slider draws an SVG
                               track and so needs a pixel width — the middle cell
                               flexes and reports its own. */
                            <div className="flex w-full items-center gap-2 px-4">
                                <button
                                    type="button"
                                    aria-label="Decrease font size"
                                    onClick={() => stepSizePercent(-1)}
                                    className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors active:bg-neutral-100"
                                >
                                    <MinusIcon className="size-6" />
                                </button>
                                <div ref={sliderCellRef} className="min-w-0 flex-1">
                                    {sliderWidth > 0 && (
                                        <WedgeSlider
                                            min={MIN_FONT_SIZE}
                                            max={sizeMax}
                                            value={sizeValue}
                                            onChange={v => onFontSizeChange(clampSize(v))}
                                            onCommit={onFontSizeCommit}
                                            width={sliderWidth}
                                            jumpOnTrackClick
                                            showPercentage
                                        />
                                    )}
                                </div>
                                <button
                                    type="button"
                                    aria-label="Increase font size"
                                    onClick={() => stepSizePercent(1)}
                                    className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors active:bg-neutral-100"
                                >
                                    <PlusIcon className="size-6" />
                                </button>
                            </div>
                        )}

                        {activeTab === "Curve" && (
                            <CurveStrip curveId={curveId} onCurveChange={onCurveChange} />
                        )}

                        {activeTab === "Color" && (
                            /* create-omat's text ColorPanel: COLOR_PALETTE in
                               an 8-column bubble grid, rainbow bubble last. */
                            <div className="grid w-full grid-cols-8 justify-items-center gap-y-2 px-4">
                                {(threads ? THREAD_PALETTE : COLOR_PALETTE).map(color => (
                                    <ColorBubble
                                        key={color}
                                        color={color}
                                        isActive={
                                            text.colorSet &&
                                            text.color.toLowerCase() === color.toLowerCase()
                                        }
                                        onClick={() => onColorChange(color)}
                                    />
                                ))}
                                {/* No custom colour in embroidery. */}
                                {!threads && (
                                    <RainbowBubble
                                        lastCustomColor={lastCustomColor}
                                        onClick={() => setShowCustomPicker(true)}
                                    />
                                )}
                            </div>
                        )}

                        {activeTab === "Format" && (
                            /* create-omat's FormatPanel: bordered B / I / U
                               buttons, then the labelled alignment box. */
                            <div className="animate-in fade-in slide-in-from-bottom-2 flex w-full flex-col gap-4 px-4">
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        aria-label="Bold"
                                        onClick={onToggleBold}
                                        disabled={!canBold}
                                        className={
                                            "flex h-[52px] max-w-[62px] flex-1 cursor-pointer items-center justify-center rounded-lg border border-neutral-200 transition-colors " +
                                            (text.bold && canBold ? "bg-neutral-100" : "bg-white") +
                                            (!canBold ? " cursor-not-allowed opacity-30" : "")
                                        }
                                    >
                                        <BoldIcon />
                                    </button>
                                    <button
                                        type="button"
                                        aria-label="Italic"
                                        onClick={onToggleItalic}
                                        disabled={!canItalic}
                                        className={
                                            "flex h-[52px] max-w-[62px] flex-1 cursor-pointer items-center justify-center rounded-lg border border-neutral-200 transition-colors " +
                                            (text.italic && canItalic
                                                ? "bg-neutral-100"
                                                : "bg-white") +
                                            (!canItalic ? " cursor-not-allowed opacity-30" : "")
                                        }
                                    >
                                        <ItalicIcon />
                                    </button>
                                    <button
                                        type="button"
                                        aria-label="Underline"
                                        onClick={onToggleUnderline}
                                        className={
                                            "flex h-[52px] max-w-[62px] flex-1 cursor-pointer items-center justify-center rounded-lg border border-neutral-200 transition-colors " +
                                            (text.underline ? "bg-neutral-100" : "bg-white")
                                        }
                                    >
                                        <UnderlineIcon />
                                    </button>
                                </div>

                                <div className="flex min-h-[81px] max-w-[342px] items-center overflow-hidden rounded-lg border border-neutral-200 bg-white px-1">
                                    {(["left", "center", "right"] as const).map(align => (
                                        <button
                                            key={align}
                                            type="button"
                                            aria-label={`Align ${align}`}
                                            onClick={() => onTextAlignChange(align)}
                                            className={
                                                "relative flex min-h-[69px] flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg py-2 transition-all duration-300 " +
                                                (text.textAlign === align
                                                    ? "bg-neutral-100"
                                                    : "active:bg-neutral-50")
                                            }
                                        >
                                            <AlignIcon align={align} />
                                            <span className="text-[11px] leading-tight font-normal text-black capitalize">
                                                {align}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            ) : null}

            {blockType === "graphic" && effectControls && (
                /* create-omat's EffectControlsPanel: the effect's sliders in a
                   228px body, centred while they fit and scrolling once not. */
                <div className="h-[228px] overflow-hidden pt-2 pb-[env(safe-area-inset-bottom)]">
                    <div className="no-scrollbar flex h-full w-full flex-col overflow-y-auto px-4 py-2">
                        <div className="my-auto flex w-full flex-col gap-6 px-1.5">
                            <EffectSliders
                                variant="mobile"
                                effect={effectControls}
                                values={graphicEffect?.values ?? {}}
                                onChange={onEffectValueChange}
                            />
                        </div>
                    </div>
                </div>
            )}

            {blockType === "graphic" && !effectControls && showCustomPicker && (
                <div className="pb-[calc(8px+env(safe-area-inset-bottom))]">
                    {activeGraphicColor && (
                        <CustomColorPanel
                            currentColor={activeGraphicColor.currentColor}
                            onColorChange={color => {
                                onGraphicColorChange(activeGraphicColor.initialColor, color)
                                setLastCustomColor(color)
                            }}
                        />
                    )}
                </div>
            )}

            {blockType === "graphic" && !effectControls && !showCustomPicker && colorsExpanded && (
                <div className="pt-2 pb-[calc(8px+env(safe-area-inset-bottom))]">{imageColors}</div>
            )}

            {blockType === "graphic" && !effectControls && !showCustomPicker && !colorsExpanded && (
                <div className="flex flex-col pb-[calc(8px+env(safe-area-inset-bottom))]">
                    {/* create-omat's DESIGN_MOBILE_PANELS row: Remove Background
                        is an action set flush (px-0 mr-4), then the tabs. */}
                    <div
                        data-sheet-tabs="true"
                        className="no-scrollbar flex items-center gap-2 overflow-x-auto px-4 whitespace-nowrap"
                    >
                        <button
                            type="button"
                            className="mr-4 inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full px-0 py-2 text-sm font-semibold transition"
                        >
                            Remove Background
                        </button>
                        {graphicTabs.map(tab => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => onGraphicTabChange(tab.id)}
                                className={
                                    "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full px-4 py-2 text-sm font-semibold transition " +
                                    (graphicTab === tab.id ? "bg-neutral-100" : "")
                                }
                            >
                                {tab.label}
                            </button>
                        ))}
                        <div className="flex items-center gap-1 bg-white pl-2">
                            <button
                                type="button"
                                aria-label="Duplicate image"
                                onClick={onDuplicate}
                                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors active:bg-neutral-100"
                            >
                                <DuplicateIcon className="size-5" />
                            </button>
                            <button
                                type="button"
                                aria-label="Delete image"
                                onClick={() => {
                                    onDelete()
                                    onClose()
                                }}
                                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-red-600 transition-colors active:bg-neutral-50"
                            >
                                <DeleteIcon className="size-5" />
                            </button>
                        </div>
                    </div>

                    <div className="flex h-[184px] items-center justify-center">
                        {graphicTab === "colors" ? (
                            imageColors
                        ) : graphicTab === "shapes" ? (
                            <ShapeStrip currentShapeId={graphicShapeId} onChange={onShapeChange} />
                        ) : (
                            <EffectStrip
                                currentId={effectById(graphicEffect?.id)?.id ?? null}
                                onPick={onEffectPick}
                                onShowControls={setEffectControls}
                            />
                        )}
                    </div>
                </div>
            )}
        </MobileDrawer>
    )
}
