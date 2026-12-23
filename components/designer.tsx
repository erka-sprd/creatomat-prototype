"use client"

import {
  type CSSProperties,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { createPortal, flushSync } from "react-dom"
import * as Popover from "@radix-ui/react-popover"
import { Basket, type BasketItem, mergeIntoBasket } from "@/components/basket"
import { EmbroideryPreview } from "@/components/embroidery-preview"
import {
  buildOutOfStockMap,
  buildTiles,
  getPrintAreaOverlay,
  getProductType,
  type ProductTypeData,
  type StaticProduct,
  type StaticView,
} from "product-catalog-client"
import { hasImageDrag, readImageDrag, startImageDrag } from "@/lib/canvas-drop"
import { ResizeSizeLabels } from "@/components/resize-size-labels"
import { formatDeliveryWindow } from "@/lib/delivery"
import { getUsStateName, stateExtraDays } from "@/lib/us-states"
import {
  embroideryHoopFillScale,
  embroideryHoopFitScale,
  embroideryMinSizeScale,
  embroideryHoopFrameFraction,
} from "@/lib/embroidery-limits"
import { buildCarryMap, carryBox, carryTextPoint, type CarrySource } from "@/lib/design-carry"
import { fromSavedSrc, loadSnapshot, saveSnapshot, toSavedSrc } from "@/lib/canvas-persist"
import { IMAGE_SERVER_BASE, loadCatalog, modelImagesFor } from "@/lib/catalog"
import { AI_MAX_PRINT_AREA_FRACTION, isAiImage } from "@/lib/graphics-library"
import { printMaxWidthMm, uploadPixelWidth } from "@/lib/print-quality"
import {
  COMPLEX_GRAPHIC_SRCS,
  EMBROIDERY_ISSUE_FLOW,
  EMBROIDERY_MIN_BOUNCE_MS,
  EMBROIDERY_MIN_BOUNCE_SCALE,
  EMBROIDERY_MIN_LOADER_MS,
  HOOP_ARROW_MIN_RATIO_GAP,
  HOOP_GUIDE_BLUR_MS,
  HOOP_GUIDE_BLUR_TRANSITION,
  HOOP_GUIDE_CONTENT_BLUR_PX,
  HOOP_RESIZE_FIT_TOLERANCE,
  isLightProductColor,
  LIGHT_PRODUCT_IMAGE_SHADOW,
  lightProductImageShadow,
  MAX_ZOOM,
  CANVAS_SHORT_SCREEN_INSET_PX,
  CANVAS_SHORT_SCREEN_QUERY,
  ZOOM_COMMIT_DELAY_MS,
  ZOOM_INSET_EASE_MS,
  PRINT_TOO_LARGE_TOLERANCE,
  RECOVERED_GOOD_SIZE_MS,
  SELECTION_FRAME_TRANSITION,
  SELECTION_TONE,
  SIMPLIFY_RUN_MS,
  THIN_LINE_GRAPHIC_SRCS,
  TRASH_BUTTON_CLASS,
  TRASH_BUTTON_SIZE,
  TRASH_OFFSET,
  ZOOM_STOPS,
} from "@/lib/designer-constants"
import { ZoomTipLoupe } from "@/components/zoom-tip-loupe"
import { DesignsPanel } from "@/components/designs-panel/designs-panel"
import { printAreaCosts, printAreaTotal } from "@/lib/print-area-pricing"
import { FREE_SHIPPING_THRESHOLD } from "@/lib/shipping"
import {
  majorVolumeDiscountTiersForProduct,
  nextVolumeDiscountTier,
  volumeDiscountPercentage,
} from "@/lib/volume-discount"
import {
  SIZE_MEASURE_LABELS,
  fetchSizeGuide,
  formatMeasure,
  sizeGuideFor,
  sizeMeasure,
  sizeMeasureColumns,
  type SizeEntry,
} from "@/lib/size-guide"
import {
  applyDropdownPick,
  onlyDigits,
  shouldTriggerRemoveOnBlur,
} from "@/lib/quantity-utils"
import { DiscountIcon } from "@/components/kit-icons"
import ProductsDrawer, { type SelectedProduct } from "@/components/products-drawer"
import VolumeDiscountPopoverContent from "@/components/volume-discount-popover-content"
import MobileActionHeader from "@/components/mobile/mobile-action-header"
import MobileColorDrawer from "@/components/mobile/mobile-color-drawer"
import MobileDrawer from "@/components/mobile/mobile-drawer"
import { EmbroideryInstructions } from "@/components/embroidery-instructions"
import { EmbroiderySolutions } from "@/components/embroidery-solutions"
import SoldOutStrike from "@/components/sold-out-strike"
import MobileDock from "@/components/mobile/mobile-dock"
import {
  EmbroideryMaxSizeBadge,
  EmbroideryPreviewStatus,
  EmbroideryIssueDock,
  EmbroideryPreviewDock,
  EmbroiderySimplifyDock,
  EmbroiderySizeBadge,
  ThinLineHelpPopover,
  type EmbroideryDesignIssue,
  type EmbroiderySizeStatus,
} from "@/components/embroidery-label"
import { SWAP_DELAY_MS } from "@/lib/embroidery-label"
import MobileEditSheet from "@/components/mobile/mobile-edit-sheet"
import MobileEditorBar, {
  type MobileEditorBarPanel,
} from "@/components/mobile/mobile-editor-bar"
import MobileMoreMenu from "@/components/mobile/mobile-more-menu"
import DeliveryInfoDialog from "@/components/us-delivery/delivery-info-dialog"
import RailDeliveryLine from "@/components/us-delivery/rail-delivery-line"
import UsDeliveryDialog from "@/components/us-delivery/us-delivery-dialog"
import MobilePanelsDrawer from "@/components/mobile/mobile-panels-drawer"
import MobileSizeSheet from "@/components/mobile/mobile-size-sheet"
import MobileViewSwitcher from "@/components/mobile/mobile-view-switcher"
import { useDlgMobile } from "@/hooks/use-dlg-mobile"
import SiteHeader from "@/components/site-header"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import QuantityStepper from "@/components/quantity-stepper"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { EditorBar } from "@/components/ui/editor-bar"
import { GraphicEditorBar } from "@/components/ui/editor-bar/GraphicEditorBar"
import { WedgeSlider } from "@/components/ui/editor-bar/WedgeSlider"
import { MergedBottomRow, TechniqueSwitcher } from "@/components/merged-bottom-row"
import {
  ScopedDialog,
  ScopedDialogClose,
  ScopedDialogTitle,
} from "@/components/ui/scoped-dialog"
import { FontPanel } from "@/components/ui/font-panel/FontPanel"
import { ShapePanel } from "@/components/ui/shape-panel/ShapePanel"
import { isInBoxAt, isOpaqueAt } from "@/lib/canvas-hit-test"
import { drawPlacedGraphic, flipTransform, toggleFlip, type FlipAxis } from "@/lib/flip"
import { shapeBoxScale, shapedImageStyle, type ShapeDef } from "@/lib/shapes"
import { EffectsPanel } from "@/components/ui/effects-panel/EffectsPanel"
import { defaultEffectValues, type AppliedEffect, type EffectDef } from "@/lib/effects"
import { effectRenderKey, renderEffect } from "@/lib/effect-render"
import { ImageColorsPanel } from "@/components/ui/image-colors-panel/ImageColorsPanel"
import { currentColors, extractArtworkColors, withRecolor, type Recolor } from "@/lib/image-colors"
import { recolorKey, renderRecolor } from "@/lib/recolor-render"
import {
  EMBROIDERY_TEXT_DARK,
  EMBROIDERY_TEXT_LIGHT,
  THREAD_PALETTE,
  isThreadColor,
  nearestThreadColor,
  recolorsOnThreads,
  threadColorName,
} from "@/lib/thread-colors"
import { CurvedText } from "@/components/ui/text-path/CurvedText"
import { TextPathPanel } from "@/components/ui/text-path/TextPathPanel"
import {
  type TextCurveId,
  curveIdForPath,
  curvedLayout,
  invalidateTextMetrics,
  pointAtLength,
  textBoundaryWidths,
  textCurve,
} from "@/lib/text-path"
import { EMBROIDERY_DEFAULT_FONT, MAX_FONT_SIZE, MIN_FONT_SIZE } from "@/lib/fonts"
import {
  type EmbroideryConflicts,
  findEmbroideryConflicts,
  restrictGraphic,
  restrictText,
} from "@/lib/embroidery-restrictions"
import { TechniqueRestrictionsAlert } from "@/components/technique-restrictions-alert"
import { useFonts, getFontVariants } from "@/hooks/useFonts"
import LottieLoader from "@/components/ui/lottie/LottieLoader"
import CustomerServiceMode from "@/components/cs-mode/CustomerServiceMode"
import HelpMenu from "@/components/help-menu"
import ProductsIcon from "@/components/products-icon"
import ShareButton from "@/components/share-button"
import { DtfPatchPreview, type DtfPatchPad } from "@/components/dtf-patch-preview"
import {
  graphicInkFractions,
  lineBaseline,
  rotatedBounds,
  textInkPx,
  type InkRect,
} from "@/lib/ink-bounds"
import DockHoverIcon from "@/components/ui/lottie/DockHoverIcon"
import aiImageAnim from "@/components/ui/lottie/ai-image.json"
import graphicsAnim from "@/components/ui/lottie/graphics.json"
import templatesAnim from "@/components/ui/lottie/templates.json"
import textAnim from "@/components/ui/lottie/text.json"
import uploadsAnim from "@/components/ui/lottie/uploads.json"
import { TextColorPanel } from "@/components/ui/text-color-panel/TextColorPanel"
import { AIPanel } from "@/components/ai-panel/ai-panel"
import { simplifyImage, thickenLines } from "@/lib/simplify-image"
import { KitButton } from "@/components/kit-button"
import { UploadPanel } from "@/components/ui/upload-panel/UploadPanel"

/**
 * Changes made (minimal):
 * - #size-buttons-row now WRAPS (no horizontal scroll)
 * - Removed ALL size-row scroll logic (rowRef, canScrollLeft/Right, observers, arrows, fades, scrollByPx)
 * - Dropdown/tooltip repositioning no longer listens to #size-buttons-row scroll (keeps window scroll/resize)
 * - ✅ Kept ALL SVG syntax exactly as-is
 * - ✅ Kept the plus icon inside size buttons
 * - ✅ Kept "30-Day easy returns" and Shipping rows in place
 */

type DesignerPanel = "graphics" | "uploads" | "ai" | "templates"
// The selected image's own panels (editor bar → Shape / Effects).
type ImagePanel = "shapes" | "effects" | "colors"

const DEFAULT_PRODUCT_ID = "812" // Men's Premium Organic T-Shirt

// How long the canvas waits after the last change before it is saved for a
// refresh (lib/canvas-persist) — a drag doesn't write on every frame.
const CANVAS_SAVE_DEBOUNCE_MS = 400

// Desktop view switcher variant. "thumbs" replicates create-omat's ProductAreas
// row (one thumbnail per view, label under the selected one). "dropdown" is the
// previous pill + thumbnail dropdown, kept fully intact — flip this back to
// return to it.
const DESKTOP_VIEW_SWITCHER: "thumbs" | "dropdown" = "thumbs"

// The Standard print / Embroidery pill at the bottom-right of the desktop
// canvas. Gated off for now — set to true to bring it back. (CS mode keeps its
// own technique section inside the CS modal regardless.)
const SHOW_PRINT_TECHNIQUE_SELECTOR: boolean = false

// Monotonic unique id — Date.now() alone collides when two elements are created
// in the same millisecond (e.g. uploading/placing several at once).
let uidCounter = 0
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(uidCounter++).toString(36)}`

// Degrees of tolerance around 0/90/180/270 where rotation snaps to the cardinal
// angle. Wide enough that vertical/horizontal lock in sharply.
const ROTATE_SNAP_DEG = 8

// Where the zoom tip's "Zoom in" takes a phone's pinch zoom.
const MOBILE_TIP_ZOOM = 2
// DTF: the zoom levels its render is remade at (see dtfZoomStep), and the
// longest side that render may reach — the patch's shape is computed per
// pixel, so this caps the wait at high zoom.
const DTF_ZOOM_STEPS = [1, 2, 4, 8, MAX_ZOOM]
const DTF_MAX_RENDER_PX = 3072

// True while the keyboard event targets a real text input — there the browser's
// own copy/cut/paste (and Backspace) must win over the canvas shortcuts.
const isTypingTarget = (target: EventTarget | null) => {
  const el = target as HTMLElement | null
  if (!el || !el.tagName) return false
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable
}

// How far (in print-area %) a pasted copy is nudged from the original when it
// lands in the same print area — same offset the duplicate action uses.
const PASTE_OFFSET_PCT = 5

// The delete button's place, from its centre and top (see trashPos).
const trashTransform = ({ x, top }: { x: number; top: number }) =>
  `translate(${x.toFixed(2)}px, ${top.toFixed(2)}px) translateX(-50%)`

// The floating delete button's glyph (its size, gap and look: TRASH_* in
// lib/designer-constants.ts).
export function TrashIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M14 2C15.0543 2 15.9177 2.81581 15.9941 3.85059L16 4V6H20C20.5523 6 21 6.44772 21 7C21 7.51284 20.6136 7.9354 20.1162 7.99316L20 8H19.9199L19 19C19 20.5975 17.7513 21.9036 16.1768 21.9951L16 22H8C6.4024 22 5.09608 20.7512 5.00781 19.251L5.00391 19.083L4.08008 8H4C3.44772 8 3 7.55228 3 7C3 6.48716 3.38645 6.0646 3.88379 6.00684L4 6H8V4C8 2.9457 8.81581 2.08229 9.85059 2.00586L10 2H14ZM7 19C7 19.5128 7.38645 19.9354 7.88379 19.9932L8 20H16C16.5155 20 16.94 19.6096 16.9971 19.041L17.0039 18.917L17.9141 8H6.08594L7 19ZM10 10C10.5128 10 10.9354 10.3865 10.9932 10.8838L11 11V17C11 17.5523 10.5523 18 10 18C9.48716 18 9.0646 17.6135 9.00684 17.1162L9 17V11C9 10.4477 9.44772 10 10 10ZM14 10C14.5128 10 14.9354 10.3865 14.9932 10.8838L15 11V17C15 17.5523 14.5523 18 14 18C13.4872 18 13.0646 17.6135 13.0068 17.1162L13 17V11C13 10.4477 13.4477 10 14 10ZM10 6H14V4H10V6Z" fill="currentColor"/>
    </svg>
  )
}

// Custom cursor for the rotate handle: a circular arrow with a white halo so it
// reads on any background. Hotspot centred at 12,12.
const ROTATE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24"><g transform="translate(6 6)"><path fill-rule="evenodd" clip-rule="evenodd" d="M5.97279 2.70765e-05C8.99188 0.00908166 11.534 2.26003 11.9085 5.25582C12.283 8.25161 10.3731 11.0591 7.44915 11.811C5.1471 12.4029 2.78103 11.5756 1.33347 9.82817L1.33341 11.3069C1.33341 11.6488 1.07605 11.9305 0.744489 11.9691L0.666742 11.9735C0.324851 11.9735 0.0430704 11.7162 0.00456036 11.3846L7.52098e-05 11.3069V7.97354C7.52098e-05 7.63165 0.257435 7.34986 0.588994 7.31135L0.666742 7.30687H4.00008C4.36827 7.30687 4.66674 7.60535 4.66674 7.97354C4.66674 8.31543 4.40938 8.59721 4.07782 8.63572L4.00008 8.6402L2.10646 8.64083C3.19414 10.2276 5.18461 11.0166 7.11708 10.5196C9.39128 9.93483 10.8767 7.75126 10.5855 5.4212C10.2942 3.09114 8.31698 1.3404 5.9688 1.33335C3.62061 1.32635 1.63294 3.06524 1.32775 5.39351C1.2799 5.75858 0.945165 6.01573 0.580098 5.96788C0.215031 5.92003 -0.0421227 5.58529 0.00572962 5.22023C0.398111 2.22673 2.95368 -0.00897306 5.97279 2.70765e-05Z" fill="#111827" stroke="#ffffff" stroke-width="1.6" paint-order="stroke"/></g></svg>`
)}") 16 16,grab`

// Canva-style diagonal resize cursors: a slim double-headed arrow with a white
// halo so it stays crisp on any fabric colour. macOS renders the plain resize
// keywords as legacy glyphs, so we ship our own image (keyword kept as fallback).
const RESIZE_NWSE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6 L18 18 M6 6 L6 10 M6 6 L10 6 M18 18 L14 18 M18 18 L18 14" stroke="#ffffff" stroke-width="3.5"/><path d="M6 6 L18 18 M6 6 L6 10 M6 6 L10 6 M18 18 L14 18 M18 18 L18 14" stroke="#111827" stroke-width="1.7"/></g></svg>`
)}") 16 16,nwse-resize`
const RESIZE_NESW_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 L6 18 M18 6 L14 6 M18 6 L18 10 M6 18 L10 18 M6 18 L6 14" stroke="#ffffff" stroke-width="3.5"/><path d="M18 6 L6 18 M18 6 L14 6 M18 6 L18 10 M6 18 L10 18 M6 18 L6 14" stroke="#111827" stroke-width="1.7"/></g></svg>`
)}") 16 16,nesw-resize`

// Bottom selection handles under a selected element — rotate + move, traced
// from the imgly gizmo create-omat shows: white circles with a #3355FF ring
// and glyph (2px smaller than the 28px trash button, which reads larger),
// 20px below the frame, 12px apart. Hover fills the disc. While a thin-line or
// too-complex warning shows they wear the warning orange, like the frame.
const BOTTOM_HANDLE_BASE =
  "flex size-[26px] touch-none items-center justify-center rounded-full border-2 bg-white transition-colors duration-300 ease-out hover:text-white"
const BOTTOM_HANDLE_TONE = {
  default: "border-[#3355FF] text-[#3355FF] hover:bg-[#3355FF]",
  warning: "border-[#EA580C] text-[#EA580C] hover:bg-[#EA580C]",
}

export function SelectionBottomHandles({
  onRotateStart,
  onMoveStart,
  warning = false,
}: {
  onRotateStart: (e: React.PointerEvent) => void
  onMoveStart: (e: React.PointerEvent) => void
  warning?: boolean
}) {
  const BOTTOM_HANDLE_CLASS = `${BOTTOM_HANDLE_BASE} ${BOTTOM_HANDLE_TONE[warning ? "warning" : "default"]}`
  return (
    // pt-5 rather than mt-5, and scaled from the top: a phone's pinch zoom is
    // undone (--inv-zoom, set on its zoomed wrapper) for the gap and the
    // buttons alike, so both keep their size on screen. The gap itself lets
    // touches through.
    <span className="pointer-events-none absolute top-full left-1/2 z-30 flex origin-top -translate-x-1/2 scale-[var(--inv-zoom,1)] gap-3 pt-5 *:pointer-events-auto">
      <span
        onPointerDown={onRotateStart}
        style={{ cursor: ROTATE_CURSOR }}
        className={BOTTOM_HANDLE_CLASS}
        aria-label="Rotate"
      >
        {/* Two-arrow circular glyph, as the engine draws it. */}
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
          <path d="M21 3v5h-5" />
          <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
          <path d="M3 21v-5h5" />
        </svg>
      </span>
      <span onPointerDown={onMoveStart} className={`${BOTTOM_HANDLE_CLASS} cursor-move`} aria-label="Move">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2v20M2 12h20" />
          <path d="m9 5 3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3" />
        </svg>
      </span>
    </span>
  )
}

// Mask an icon so a `bg-current` element paints it in the current text colour —
// used for the thicker filled chevron assets (same approach as product-tile).
const chevronMask = (icon: string): CSSProperties => ({
  maskImage: `url(${icon})`,
  WebkitMaskImage: `url(${icon})`,
  maskRepeat: "no-repeat",
  WebkitMaskRepeat: "no-repeat",
  maskPosition: "center",
  WebkitMaskPosition: "center",
  maskSize: "contain",
  WebkitMaskSize: "contain",
})

// Treat a product color as "dark" only when very close to black.
// Returns true only for near-black colors (e.g., #1A1A1A, #2F3031), so non-dark
// hues (red, blue, etc.) get black text and white products get black text.
const isDarkProductColor = (hex?: string): boolean => {
  if (!hex) return false
  const h = hex.replace("#", "")
  if (h.length !== 6) return false
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  if ([r, g, b].some(n => Number.isNaN(n))) return false
  const brightness = (r * 299 + g * 587 + b * 114) / 1000
  return brightness < 80
}

// How long an accepted result waits for its check to start before the bottom
// row stops waiting for it (acceptCheck) — should the check not run at all.
const ACCEPT_CHECK_START_MS = 1000
// "Fit to best size": how long the object takes to shrink into the hoop
// frame, and how far it overshoots on the way (easeOutBack's c1; 1.70158 is
// the usual, this a smaller bounce).
// Where the zoom tip's (ZoomTipLoupe) "seen" is kept.
const ZOOM_HINT_SEEN_KEY = "embroidery-zoom-hint-seen"
const FIT_TO_HOOP_MS = 500
const FIT_TO_HOOP_OVERSHOOT = 1.2
// 0 → 1, overshooting 1 a little on the way (by FIT_TO_HOOP_OVERSHOOT).
const fitEaseOutBack = (p: number) =>
  1 + (FIT_TO_HOOP_OVERSHOOT + 1) * Math.pow(p - 1, 3) + FIT_TO_HOOP_OVERSHOOT * Math.pow(p - 1, 2)
// 0 → 1 with no overshoot, for a step that another follows.
const fitEaseInOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2)
// Bisection steps for how close a combination's objects must come.
const FIT_GROUP_SEARCH_STEPS = 24
const isComplexGraphic = (src: string) => COMPLEX_GRAPHIC_SRCS.some(s => src.endsWith(s))
const isThinLineGraphic = (src: string) => THIN_LINE_GRAPHIC_SRCS.some(s => src.endsWith(s))
// Designs whose lines become too thin to stitch below a size: in embroidery
// they can't be made smaller than this (mm, on their longer side) — the
// resize stops there with a bounce and "Min. size for embroidery". The beaver's
// outlines need 4 cm.
const DESIGN_MIN_MM: Record<string, number> = {
  "/img/graphics/graphics9.png": 40,
}
const designMinMm = (src: string | undefined) =>
  src ? (Object.entries(DESIGN_MIN_MM).find(([s]) => src.endsWith(s))?.[1] ?? null) : null

// Embroidery resize: how close (screen px, along the drag) the dragged corner
// has to come to the hoop-frame size before it snaps onto it.
const HOOP_SNAP_PX = 10

// How long "Max. size for embroidery" stays after the resize is released.
const EMBROIDERY_MAX_SIZE_LINGER_MS = 1000
// Its exit animation (EmbroideryMaxSizeBadge's duration-150).
const EMBROIDERY_MAX_SIZE_EXIT_MS = 150
// The bounce an object gives when its resize runs into the hoop frame: up to
// this scale and back, over this long.
// A new object added beside a group in embroidery (hoopFreeSlot): the gap it
// keeps from the group, and the least room worth placing it in, both as
// shares of the hoop frame.
const HOOP_SLOT_GAP = 0.06
const HOOP_SLOT_MIN = 0.25
// How far inside the hoop frame a group is held (hoopGroupMetrics), as a share
// of it.
const HOOP_GROUP_MARGIN = 0.005


// Blur applied to the designer frame (canvas, left tools, right sidebar — not
// the header) while the view dropdown is open. Tweak freely.
const VIEW_DROPDOWN_BLUR_PX = 6

// Embroidery can't stitch beyond the hoop frame. Ported from the dock-change
// prototype: scale the design down until it fits the product's hoop frame (a
// share of the print area's width and height — see lib/embroidery-limits),
// anchored to its center. Returns the same bbox if it already fits or there is
// no limit (null).
type DesignBbox = { x: number; y: number; w: number; h: number }
function clampEmbroideryBbox(b: DesignBbox, hoopFrame: number | null): DesignBbox {
  const scale = embroideryHoopFitScale(b.w, b.h, hoopFrame)
  if (scale === 1) return b
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const w = b.w * scale
  const h = b.h * scale
  return { x: cx - w / 2, y: cy - h / 2, w, h }
}

export default function Designer({
  csMode = false,
  dtf = false,
  startOnEmbroidery = false,
  embroideryResizeGuide = false,
  mergedDesigner = true,
  usStore = false,
  detectedShippingState,
}: {
  /**
   * The /us storefront: delivery is quoted per US state, like create-omat's
   * "Enter state" (feat/DEV-236082-us-delivery-state). The rail's delivery
   * line asks for a state or names it, and opens "Delivery within the US".
   */
  usStore?: boolean
  /** State the /us page detected for the visitor (geo header or ?state=). */
  detectedShippingState?: string
  csMode?: boolean
  /**
   * ?dtf=true: the DTF version. Runs the embroidery preview flow — flatten,
   * "Creating preview", reveal — but renders the design as a patch
   * (DtfPatchPreview) and drops every embroidery limit and warning: no hoop
   * frame, no minimum size, no design issues.
   */
  dtf?: boolean
  /** ?embroidery=true: the print type starts on embroidery (where the product allows it). */
  startOnEmbroidery?: boolean
  /**
   * ?resize=guide: the earlier embroidery resize. A lone object may be dragged
   * past the hoop frame, and once the too-large warning has shown, the green
   * hoop guide (with its snap) points back to the largest size that fits.
   * Off by default: a lone object then can't grow past the hoop frame at all,
   * and pushing against that limit shows "Max. size for embroidery" under it.
   */
  embroideryResizeGuide?: boolean
  /**
   * Desktop's bottom controls merged into one row under the canvas — zoom, a
   * product-views strip centred on the canvas, and the print technique
   * dropdown — in one shared style (MergedBottomRow). On by default on every
   * designer page; false brings back the earlier upright zoom and centred
   * view thumbnails.
   */
  mergedDesigner?: boolean
}) {
  // Product catalogue is fetched once from the central host at runtime.
  const [products, setProducts] = useState<StaticProduct[]>([])
  useEffect(() => {
    loadCatalog().then(c => setProducts(c.products))
  }, [])
  const allTiles = useMemo(() => buildTiles(products).allTiles, [products])
  // Enrich the "All products" tiles with a front model/mood image for hover.
  const allTilesWithModel = useMemo(
    () =>
      allTiles.map(t => {
        const product = products.find(p => p.id === t.id)
        return { ...t, modelImages: product ? modelImagesFor(product, t.appearanceId) : [] }
      }),
    [allTiles, products]
  )

  const [selectedProduct, setSelectedProduct] = useState<SelectedProduct | null>(null)
  const productId = selectedProduct?.id ?? DEFAULT_PRODUCT_ID
  const productData: ProductTypeData | null = useMemo(
    () => getProductType(products, productId),
    [products, productId]
  )
  // Embroidery hoop frame for this product, as a share of the print area's
  // width/height (null: no limit) — see lib/embroidery-limits. None in the
  // DTF version, which takes none of embroidery's limits.
  const embroideryHoopFrame =
    productData && !dtf ? embroideryHoopFrameFraction(productData.name) : null
  const [activeColorIndex, setActiveColorIndex] = useState(0)
  // Canvas zoom (1 = fit, up to MAX_ZOOM) controlled by the slider at the bottom-left.
  // When zoomed in, the canvas area scrolls so different parts of the product
  // can be reached; the controls stay fixed.
  const [zoom, setZoom] = useState(1)
  // DTF renders its design flat, so its render is made for the zoom it's seen
  // at — rounded up to one of DTF_ZOOM_STEPS, so a zoom only re-renders when
  // it crosses a step rather than on every tick.
  const dtfZoomStep = dtf ? (DTF_ZOOM_STEPS.find(s => s >= zoom) ?? MAX_ZOOM) : 1
  // Animate the zoom only for the +/- buttons (a discrete step). Continuous
  // gestures (pinch, slider drag) keep it off so they don't feel laggy.
  const [zoomAnimate, setZoomAnimate] = useState(false)
  // True while a desktop wheel / trackpad pinch is in flight (see onWheel):
  // the canvas drops its zoom-1 bottom inset at once, not when the zoom lands.
  const [zoomGesture, setZoomGesture] = useState(false)
  const canvasScrollRef = useRef<HTMLDivElement>(null)
  // Puts the trash button back over its object (see trashPos). The pinch
  // below moves the canvas without a render, so it calls this itself.
  const placeTrashRef = useRef<(() => void) | null>(null)
  // Live mirror of zoom so the +/- easing can read the current value.
  const zoomRef = useRef(zoom)
  useEffect(() => {
    zoomRef.current = zoom
  }, [zoom])
  // rAF handle for the +/- zoom easing (see animateZoomTo).
  const zoomRafRef = useRef<number | null>(null)
  const cancelZoomAnim = () => {
    if (zoomRafRef.current != null) {
      cancelAnimationFrame(zoomRafRef.current)
      zoomRafRef.current = null
    }
  }
  useEffect(() => cancelZoomAnim, [])
  // While a pinch is in flight, the zoom anchors on the cursor's content point
  // instead of the design's group centre. Recomputing the group centre on every
  // tick reads object rects that depend on the scroll we just set — a feedback
  // loop that makes the product tremble. Cursor-anchoring has no such loop.
  const pinchAnchorRef = useRef<{
    fracX: number
    fracY: number
    offsetX: number
    offsetY: number
  } | null>(null)
  const pinchEndTimerRef = useRef<number | null>(null)
  // Bumped when a zoom gesture ends on desktop — re-runs the centering effect
  // (anchor already cleared) so the group-centre branch pulls the product back
  // into view instead of leaving it wherever the cursor parked it.
  const [recenterTick, setRecenterTick] = useState(0)
  // ---- Mobile pinch-zoom (CSS transform, see the gesture effect below) ------
  // Visual scale + pan of the product wrapper. Independent of `zoom` (the
  // desktop layout-based zoom), which stays 1 on mobile.
  const [mobileZoom, setMobileZoom] = useState(1)
  const [mobilePan, setMobilePan] = useState({ x: 0, y: 0 })
  // Live mirrors so the (once-registered) gesture handlers read current values.
  const mobileZoomRef = useRef(1)
  const mobilePanRef = useRef({ x: 0, y: 0 })
  useEffect(() => {
    mobileZoomRef.current = mobileZoom
  }, [mobileZoom])
  useEffect(() => {
    mobilePanRef.current = mobilePan
  }, [mobilePan])
  // The product's current visual scale — element drag/resize math multiplies
  // layout px (offsetWidth/Height, unaffected by transforms) by this to compare
  // them against screen-space rects. 1 on desktop, where zoom is real layout.
  const canvasScaleRef = useRef(1)
  canvasScaleRef.current = mobileZoom
  const gestureRef = useRef<{
    mode: "idle" | "pinch" | "pan"
    startDist: number
    startZoom: number
    startPan: { x: number; y: number }
    startCenter: { x: number; y: number }
    startTouch: { x: number; y: number }
  }>({
    mode: "idle",
    startDist: 0,
    startZoom: 1,
    startPan: { x: 0, y: 0 },
    startCenter: { x: 0, y: 0 },
    startTouch: { x: 0, y: 0 },
  })
  // Zoom via wheel: a trackpad pinch arrives as a wheel event with ctrlKey set,
  // and the same path covers mouse Ctrl/⌘ + scroll. Plain wheel is left alone so
  // it still pans the canvas. Prevent the browser's page zoom. Needs a
  // non-passive listener so preventDefault is honoured.
  useEffect(() => {
    const el = canvasScrollRef.current
    if (!el) return
    // While the gesture runs, the zoom is only a transform on the product
    // wrapper — no React render, no re-layout of the product and its designs —
    // laid exactly where the real layout will put it. When the wheel goes
    // quiet, the real zoom is committed and the transform dropped in the same
    // frame, so the canvas turns sharp without moving.
    let live: { zoom: number; anchor: NonNullable<typeof pinchAnchorRef.current> } | null = null
    let raf: number | null = null
    let commitTimer: number | null = null
    let savedTransition = ""
    // Whether the transform currently aims at the 1× inset layout, and when
    // that last flipped (the ease between the two must finish before commit).
    let aimsAtInset = false
    let insetFlippedAt = 0
    const wrapper = () => el.firstElementChild as HTMLElement | null

    const applyLiveTransform = () => {
      raf = null
      const w = wrapper()
      if (!live || !w) return
      // Back at 1× on a short screen, the bottom inset returns once the zoom
      // lands — so aim at that smaller layout now, while the pinch is still
      // on, eased, rather than shrinking after the user has let go.
      const inset =
        live.zoom === 1 && window.matchMedia(CANVAS_SHORT_SCREEN_QUERY).matches
          ? CANVAS_SHORT_SCREEN_INSET_PX
          : 0
      const view = el.clientHeight - inset
      // The product's height is zoom × (60% of the canvas + 100px).
      const perZoom = w.offsetHeight / zoomRef.current
      const s = (live.zoom * (perZoom - 0.6 * inset)) / w.offsetHeight
      // The layout effect's placement at the new zoom (see the centring
      // layout effect below): centred while smaller than the canvas, else
      // scrolled so the cursor's content point stays under the cursor.
      const place = (size: number, room: number, frac: number, offset: number) =>
        size <= room ? (room - size) / 2 : -Math.max(0, Math.min(size - room, frac * size - offset))
      const left = place(w.offsetWidth * s, el.clientWidth, live.anchor.fracX, live.anchor.offsetX)
      const top = place(w.offsetHeight * s, view, live.anchor.fracY, live.anchor.offsetY)
      const dx = left - (w.offsetLeft - el.scrollLeft)
      const dy = top - (w.offsetTop - el.scrollTop)
      const flipped = (inset > 0) !== aimsAtInset
      if (flipped) {
        aimsAtInset = inset > 0
        insetFlippedAt = performance.now()
      }
      const easing = performance.now() - insetFlippedAt < ZOOM_INSET_EASE_MS
      w.style.transition = easing ? `transform ${ZOOM_INSET_EASE_MS}ms ease-out` : "none"
      w.style.transformOrigin = "0 0"
      w.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`
      placeTrashRef.current?.()
    }

    const commit = () => {
      commitTimer = null
      // Mid-ease to (or from) the 1× inset size: commit once it has landed.
      const easeLeft = ZOOM_INSET_EASE_MS - (performance.now() - insetFlippedAt)
      if (easeLeft > 0) {
        commitTimer = window.setTimeout(commit, easeLeft)
        return
      }
      if (raf !== null) cancelAnimationFrame(raf)
      raf = null
      const done = live
      live = null
      aimsAtInset = false
      if (!done) return
      pinchAnchorRef.current = done.anchor
      setZoomAnimate(false)
      // The canvas keeps its transition off through the flush: back at 1×, the
      // bottom inset returns in one step, matching the transform already shown.
      // Synchronous, layout effects included (the scroll is set there), so the
      // transform comes off in the same frame as the new layout lands.
      flushSync(() => {
        setZoom(done.zoom)
        setZoomGesture(false)
      })
      const w = wrapper()
      if (w) {
        w.style.transition = "none"
        w.style.transform = ""
        w.style.transformOrigin = ""
      }
      // Apply the new layout before the transitions come back, or the inset
      // and the transform would ease out instead of landing at once.
      void el.offsetWidth
      el.style.transition = ""
      if (w) w.style.transition = savedTransition
      // The flush placed the trash with the transform still on.
      placeTrashRef.current?.()
      pinchAnchorRef.current = null
    }

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      cancelZoomAnim()
      const w = wrapper()
      if (!w) return
      if (!live) {
        // Capture the content point under the cursor, once per gesture, so
        // both the transform and the committed layout keep it fixed (stable;
        // no group-centre feedback loop). The fractions are measured against
        // the product wrapper itself (not scrollWidth): while the content is
        // narrower than the container it is auto-margin centred, and
        // container-based fractions would shift the product sideways the
        // moment it starts overflowing.
        const rect = el.getBoundingClientRect()
        const content = w.getBoundingClientRect()
        live = {
          zoom: zoomRef.current,
          anchor: {
            fracX: content.width ? (e.clientX - content.left) / content.width : 0.5,
            fracY: content.height ? (e.clientY - content.top) / content.height : 0.5,
            offsetX: e.clientX - rect.left,
            offsetY: e.clientY - rect.top,
          },
        }
        savedTransition = w.style.transition
        w.style.transition = "none"
        // The zoom-1 bottom inset goes now, in one step (no eased bottom), so
        // the scaled product isn't cut off at the bottom until the zoom lands.
        el.style.transition = "none"
        flushSync(() => setZoomGesture(true))
      }
      const next = live.zoom * Math.exp(-e.deltaY * 0.01)
      live.zoom = Math.min(MAX_ZOOM, Math.max(1, Math.round(next * 100) / 100))
      // At most one transform per frame, however fast the wheel fires.
      if (raf === null) raf = requestAnimationFrame(applyLiveTransform)
      if (commitTimer !== null) window.clearTimeout(commitTimer)
      commitTimer = window.setTimeout(commit, ZOOM_COMMIT_DELAY_MS)
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => {
      el.removeEventListener("wheel", onWheel)
      if (raf !== null) cancelAnimationFrame(raf)
      if (commitTimer !== null) window.clearTimeout(commitTimer)
    }
  }, [])
  // isDlgMobile mirrors the dlg CSS breakpoint for the few places open-state
  // logic must differ (declared up here so the effects below can depend on it).
  const isDlgMobile = useDlgMobile()
  // Mobile page lock: the designer is app-like below the dlg breakpoint — the
  // page itself must never scroll, rubber-band or browser-zoom (Safari ignores
  // the viewport meta's zoom lock for accessibility, so the iOS gesture events
  // and multi-touch moves are blocked here too; the canvas has its own pinch).
  useEffect(() => {
    if (!isDlgMobile) return
    const body = document.body
    const prevOverflow = body.style.overflow
    const prevOverscroll = body.style.overscrollBehavior
    body.style.overflow = "hidden"
    body.style.overscrollBehavior = "none"
    // Marks the app-like mobile designer for globals.css, which turns text
    // selection off inside it. A class rather than a blanket media query, so
    // the /handoff documents stay selectable on a phone.
    body.classList.add("designer-mobile")
    const preventGesture = (e: Event) => e.preventDefault()
    const preventMultiTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault()
    }
    document.addEventListener("gesturestart", preventGesture)
    document.addEventListener("gesturechange", preventGesture)
    document.addEventListener("touchmove", preventMultiTouchMove, { passive: false })
    return () => {
      body.style.overflow = prevOverflow
      body.style.overscrollBehavior = prevOverscroll
      body.classList.remove("designer-mobile")
      document.removeEventListener("gesturestart", preventGesture)
      document.removeEventListener("gesturechange", preventGesture)
      document.removeEventListener("touchmove", preventMultiTouchMove)
    }
  }, [isDlgMobile])
  // Mobile pinch-zoom + pan — implemented as a CSS transform on the product
  // wrapper (translate3d + scale), the same model as the dock-change proto:
  //   * zoom is a GPU transform, so no per-frame layout of the product and its
  //     placed elements (the desktop path resizes the wrapper's height, which
  //     reflows everything and feels heavy/stepped on a phone),
  //   * two fingers pinch AND pan at once — pan follows the midpoint delta, so
  //     the gesture never fights a centering pass,
  //   * one finger pans once zoomed in,
  //   * releasing below 1x springs back to fit.
  // Desktop keeps its own layout-based zoom (`zoom` state) untouched; on mobile
  // that stays at 1 so all zoom-aware math keeps its zoom-1 baseline.
  useEffect(() => {
    const el = canvasScrollRef.current
    if (!el || !isDlgMobile) return
    const dist = (t: TouchList) =>
      Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    const center = (t: TouchList) => ({
      x: (t[0].clientX + t[1].clientX) / 2,
      y: (t[0].clientY + t[1].clientY) / 2,
    })
    // How far the scaled product may be panned: half of the size it gains.
    const panLimits = (z: number) => {
      const node = el.firstElementChild as HTMLElement | null
      if (!node || z <= 1) return { x: 0, y: 0 }
      return {
        x: Math.max(0, (node.offsetWidth * z - node.offsetWidth) / 2),
        y: Math.max(0, (node.offsetHeight * z - node.offsetHeight) / 2),
      }
    }
    const clampPan = (pan: { x: number; y: number }, z: number) => {
      if (z <= 1) return { x: 0, y: 0 }
      const lim = panLimits(z)
      return {
        x: Math.max(-lim.x, Math.min(lim.x, pan.x)),
        y: Math.max(-lim.y, Math.min(lim.y, pan.y)),
      }
    }

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        // A second finger landed — abandon any element manipulation so the
        // object doesn't fly while zooming.
        dragStateRef.current = null
        resizeStateRef.current = null
        rotateStateRef.current = null
        setResizingElId(null)
        setResizeHoopGuide(null)
        const z = mobileZoomRef.current
        gestureRef.current = {
          mode: "pinch",
          startDist: dist(e.touches),
          startZoom: z,
          startPan: z <= 1 ? { x: 0, y: 0 } : mobilePanRef.current,
          startCenter: center(e.touches),
          startTouch: { x: 0, y: 0 },
        }
        return
      }
      if (e.touches.length === 1 && mobileZoomRef.current > 1) {
        gestureRef.current = {
          mode: "pan",
          startDist: 0,
          startZoom: mobileZoomRef.current,
          startPan: mobilePanRef.current,
          startCenter: { x: 0, y: 0 },
          startTouch: { x: e.touches[0].clientX, y: e.touches[0].clientY },
        }
      }
    }

    const onTouchMove = (e: TouchEvent) => {
      const g = gestureRef.current
      if (g.mode === "pinch") {
        if (e.touches.length !== 2 || !g.startDist) return
        e.preventDefault()
        const nextZoom = Math.max(
          1,
          Math.min(MAX_ZOOM, g.startZoom * (dist(e.touches) / g.startDist))
        )
        const c = center(e.touches)
        // Pinch and pan together: the midpoint's travel moves the product.
        const nextPan = clampPan(
          {
            x: g.startPan.x + (c.x - g.startCenter.x),
            y: g.startPan.y + (c.y - g.startCenter.y),
          },
          nextZoom
        )
        setMobileZoom(nextZoom)
        setMobilePan(nextPan)
        return
      }
      if (g.mode === "pan") {
        // An element drag claimed this touch — leave the canvas alone.
        if (dragStateRef.current || resizeStateRef.current || rotateStateRef.current) {
          gestureRef.current.mode = "idle"
          return
        }
        if (e.touches.length !== 1 || g.startZoom <= 1) return
        e.preventDefault()
        setMobilePan(
          clampPan(
            {
              x: g.startPan.x + (e.touches[0].clientX - g.startTouch.x),
              y: g.startPan.y + (e.touches[0].clientY - g.startTouch.y),
            },
            g.startZoom
          )
        )
      }
    }

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        // Fingers still down (e.g. 2 → 1): re-arm as a pan from here so the
        // motion continues without a jump.
        if (e.touches.length === 1 && mobileZoomRef.current > 1) {
          gestureRef.current = {
            mode: "pan",
            startDist: 0,
            startZoom: mobileZoomRef.current,
            startPan: mobilePanRef.current,
            startCenter: { x: 0, y: 0 },
            startTouch: { x: e.touches[0].clientX, y: e.touches[0].clientY },
          }
        }
        return
      }
      gestureRef.current.mode = "idle"
      // Pinched back out — spring to fit.
      if (mobileZoomRef.current <= 1.02) {
        setMobileZoom(1)
        setMobilePan({ x: 0, y: 0 })
      } else {
        setMobilePan(p => clampPan(p, mobileZoomRef.current))
      }
    }

    el.addEventListener("touchstart", onTouchStart, { passive: true })
    el.addEventListener("touchmove", onTouchMove, { passive: false })
    el.addEventListener("touchend", onTouchEnd, { passive: true })
    el.addEventListener("touchcancel", onTouchEnd, { passive: true })
    return () => {
      el.removeEventListener("touchstart", onTouchStart)
      el.removeEventListener("touchmove", onTouchMove)
      el.removeEventListener("touchend", onTouchEnd)
      el.removeEventListener("touchcancel", onTouchEnd)
    }
  }, [isDlgMobile])
  // The zoom +/- buttons jump between four fixed stops — create-omat's
  // ZoomControl: 0%, 10%, 50% and 100% of the zoom range as the control reads
  // it (1× → 2.4× → 8× → 15×). We ease the
  // zoom value ourselves with rAF (each frame is instant, no CSS height
  // transition) so it animates smoothly AND the group-centering effect re-centres
  // every frame — a CSS height transition would clamp the scroll mid-animation
  // and drift off the objects / print area.
  const animateZoomTo = (target: number) => {
    cancelZoomAnim()
    setZoomAnimate(false)
    const start = zoomRef.current
    if (Math.abs(target - start) < 0.001) return
    const duration = 260
    const startTime = performance.now()
    const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)
    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration)
      const v = start + (target - start) * easeOutCubic(t)
      setZoom(Math.round(v * 100) / 100)
      if (t < 1) {
        zoomRafRef.current = requestAnimationFrame(tick)
      } else {
        zoomRafRef.current = null
        setZoom(target)
      }
    }
    zoomRafRef.current = requestAnimationFrame(tick)
  }
  const stepZoomStop = (dir: 1 | -1) => {
    const cur = zoomRef.current
    const target =
      dir === 1
        ? (ZOOM_STOPS.find(s => s > cur + 0.001) ?? ZOOM_STOPS[ZOOM_STOPS.length - 1])
        : ([...ZOOM_STOPS].reverse().find(s => s < cur - 0.001) ?? ZOOM_STOPS[0])
    animateZoomTo(target)
  }
  const [viewDropdownOpen, setViewDropdownOpen] = useState(false)
  // Which inactive view dot is hovered — drives the preview popover above the
  // switcher. lastPreviewViewRef keeps the last one rendered during fade-out.
  const [hoveredPreviewViewId, setHoveredPreviewViewId] = useState<string | null>(null)
  const lastPreviewViewRef = useRef<string | null>(null)
  // First-run "Add this to:" flow — the first time (per session) the user adds
  // something on a multi-view product, they pick the target side in the view
  // dropdown. Text asks before adding (it places immediately); graphics/uploads
  // ask only after the user has picked an image in their panel.
  const [firstAddDone, setFirstAddDone] = useState(false)
  const [viewPickerForAdd, setViewPickerForAdd] = useState(false)
  const [runPendingAdd, setRunPendingAdd] = useState(false)
  const pendingAddIntentRef = useRef<"text" | "uploads" | "graphics" | null>(null)
  // An image picked from the graphics/uploads panel that is waiting for the
  // user to choose the target view in the first-run flow.
  const pendingGraphicRef = useRef<{
    src: string
    opts?: { centerX?: number; centerY?: number; widthPct?: number }
  } | null>(null)
  // Dropdown version: close the view dropdown when clicking outside (cancels a
  // pending add).
  useEffect(() => {
    if (!viewDropdownOpen) return
    const onDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("[data-view-dropdown]")) {
        setViewDropdownOpen(false)
        setViewPickerForAdd(false)
        pendingAddIntentRef.current = null
        pendingGraphicRef.current = null
      }
    }
    document.addEventListener("mousedown", onDown)
    return () => document.removeEventListener("mousedown", onDown)
  }, [viewDropdownOpen])
  // On zoom, keep the design centered: anchor on the centre of the combined
  // bounding box of all objects in the print area (treat them as one group).
  // Falls back to the product centre when there's no design. Runs in a layout
  // effect so the scroll is set before paint — using useEffect would paint the
  // zoomed product at the old scroll first, then correct it (visible shake).
  useLayoutEffect(() => {
    const el = canvasScrollRef.current
    if (!el) return
    // Predict the zoomed content size rather than reading scrollWidth/Height:
    // during the +/- height transition those are still mid-animation, which
    // would leave the scroll off-centre. Mirrors the inner div's height calc
    // (`calc(60*zoom% + 100*zoom px)`) and aspect-ratio derived width.
    const cw = el.clientWidth
    const ch = el.clientHeight
    const aspect = currentView ? currentView.canvas.width / currentView.canvas.height : 1
    const innerH = 0.6 * zoom * ch + 100 * zoom
    const innerW = innerH * aspect
    const scrollW = Math.max(innerW, cw)
    const scrollH = Math.max(innerH, ch)

    // During a pinch, the cursor's content point is the only thing that drives
    // the scroll — the group-centre logic (which reads object rects that move
    // with the scroll we set, a feedback loop) is ruled out entirely.
    const anchor = pinchAnchorRef.current
    let targetLeft: number
    let targetTop: number
    if (anchor) {
      // fracX/fracY are fractions of the product wrapper (content), so map
      // them onto the predicted content size — not scrollW/scrollH, which are
      // clamped to the container while the content is still smaller than it.
      targetLeft = anchor.fracX * innerW - anchor.offsetX
      targetTop = anchor.fracY * innerH - anchor.offsetY
    } else {
      let fx = 0.5
      let fy = 0.5
      const pa = printAreaBoxRef.current
      if (pa && printAreaOverlay) {
        const rects: DOMRect[] = []
        for (const t of visibleTextElements) {
          const n = textElementRefs.current[t.id]
          if (n) rects.push(n.getBoundingClientRect())
        }
        for (const g of visibleGraphicElements) {
          const n = graphicElementRefs.current[g.id]
          if (n) rects.push(n.getBoundingClientRect())
        }
        if (rects.length) {
          const paRect = pa.getBoundingClientRect()
          const minX = Math.min(...rects.map(r => r.left))
          const maxX = Math.max(...rects.map(r => r.right))
          const minY = Math.min(...rects.map(r => r.top))
          const maxY = Math.max(...rects.map(r => r.bottom))
          // group centre as a fraction of the print area, then of the content
          const gcx = paRect.width ? ((minX + maxX) / 2 - paRect.left) / paRect.width : 0.5
          const gcy = paRect.height ? ((minY + maxY) / 2 - paRect.top) / paRect.height : 0.5
          fx = (printAreaOverlay.left + gcx * printAreaOverlay.width) / 100
          fy = (printAreaOverlay.top + gcy * printAreaOverlay.height) / 100
        }
      }
      targetLeft = fx * scrollW - cw / 2
      targetTop = fy * scrollH - ch / 2
    }
    el.scrollTo({
      left: Math.max(0, Math.min(scrollW - cw, targetLeft)),
      top: Math.max(0, Math.min(scrollH - ch, targetTop)),
      // Only the +/- buttons animate; a pinch must land instantly each tick.
      behavior: zoomAnimate && !anchor ? "smooth" : "auto",
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, recenterTick])
  const [activeViewId, setActiveViewId] = useState("1")
  // Reset the mobile zoom when the shown image changes (view / colour /
  // product) — staying zoomed into a spot that no longer exists is disorienting.
  useEffect(() => {
    setMobileZoom(1)
    setMobilePan({ x: 0, y: 0 })
  }, [activeViewId, activeColorIndex, productId])

  const [productsDrawerOpen, setProductsDrawerOpen] = useState(false)
  const [activePanel, setActivePanel] = useState<DesignerPanel | null>(null)
  const [welcomeOpen, setWelcomeOpen] = useState(true)
  // Deep link from the landing page: ?product=<id> loads that product and skips
  // the welcome popup so the user lands straight in the editor.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("product")
    if (!id) return
    const tile = allTiles.find(t => t.id === id)
    if (!tile) return
    setSelectedProduct({
      id: tile.id,
      src: tile.image,
      name: tile.name,
      appearanceId: tile.appearanceId,
    })
    setWelcomeOpen(false)
  }, [])
  const [detailsOpen, setDetailsOpen] = useState(false)
  // The rail title is one line, faded out at its end when it does not fit.
  // Measured rather than always-on, so a short name is not faded for nothing.
  const titleRef = useRef<HTMLHeadingElement | null>(null)
  // How far the name runs past the rail, in px. 0 = it fits (no fade, no
  // hover slide); > 0 drives both.
  const [titleOverflowPx, setTitleOverflowPx] = useState(0)
  const titleOverflows = titleOverflowPx > 0
  // Mobile (<1080px) shell state — color drawer, more menu and the Finish size
  // sheet. All mobile-only; desktop never opens these.
  const [mobileColorDrawerOpen, setMobileColorDrawerOpen] = useState(false)
  const [mobileMoreMenuOpen, setMobileMoreMenuOpen] = useState(false)
  const [mobileSizeSheetOpen, setMobileSizeSheetOpen] = useState(false)
  const [sizePopoverOpen, setSizePopoverOpen] = useState(false)
  // The icon-only add-to-basket button opened the size popover, so it keeps its "Add to basket" label until that closes — hover
  // or not.
  const [ctaHoldsLabel, setCtaHoldsLabel] = useState(false)
  useEffect(() => {
    if (!sizePopoverOpen) setCtaHoldsLabel(false)
  }, [sizePopoverOpen])
  // Desktop add-to-basket flow — H1 companion size-guide panel, H4 inline price breakdown, H3 tier-table dialog.
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false)
  const [priceBreakdownOpen, setPriceBreakdownOpen] = useState(false)
  // Breakdown opened from the chevron beside the rail's price figure. Separate
  // from priceBreakdownOpen, which is the companion panel beside the open size
  // sheet — these two are different surfaces for the same content.
  const [priceDetailsOpen, setPriceDetailsOpen] = useState(false)
  // Controlled rather than left to hover: with the breakdown open the tooltip
  // only names what is already on screen, and it opens on top of it.
  const [priceDetailsTipOpen, setPriceDetailsTipOpen] = useState(false)
  const [tiersDialogOpen, setTiersDialogOpen] = useState(false)
  // The two companion panels occupy the same slot beside the sheet, so opening
  // one closes the other.
  const toggleSizeGuide = () => {
    if (sizeGuideOpen) return setSizeGuideOpen(false)
    setPriceBreakdownOpen(false)
    setSizeGuideOpen(true)
  }
  const togglePriceBreakdown = () => {
    if (priceBreakdownOpen) return setPriceBreakdownOpen(false)
    setSizeGuideOpen(false)
    setPriceBreakdownOpen(true)
  }
  // With the size sheet open, push the design away the same way the view
  // dropdown does — but leave the right column sharp, since the sheet, its
  // companion panels and the price rail all live there and stay in use.
  const dimForSizeSheet = sizePopoverOpen
  const sizePopoverScrollRef = useRef<HTMLDivElement | null>(null)
  // Whether the size list is scrolled to its end (or is too short to scroll) —
  // exactly when the CSS bottom shadow is hidden, so the sticky footer shows its
  // top border instead. An IntersectionObserver on a sentinel after the last row
  // answers this without measuring heights (scrollHeight/clientHeight only mean
  // anything once Floating UI has sized the sheet, and racing that was flaky).
  //
  // Wired through CALLBACK refs, not an effect: Radix mounts the portal content
  // in a later commit than the one where `open` flips, so an effect keyed to
  // `open` runs while both refs are still null — it would bail and never retry.
  const sizeListEndNode = useRef<HTMLDivElement | null>(null)
  const sizeListObserver = useRef<IntersectionObserver | null>(null)
  const [sizeListAtEnd, setSizeListAtEnd] = useState(false)
  const wireSizeListObserver = useCallback(() => {
    sizeListObserver.current?.disconnect()
    sizeListObserver.current = null
    const root = sizePopoverScrollRef.current
    const target = sizeListEndNode.current
    if (!root || !target) {
      setSizeListAtEnd(false)
      return
    }
    const io = new IntersectionObserver(
      entries => setSizeListAtEnd(entries[0].isIntersecting),
      { root }
    )
    io.observe(target)
    sizeListObserver.current = io
  }, [])
  const setSizeListRoot = useCallback(
    (node: HTMLDivElement | null) => {
      sizePopoverScrollRef.current = node
      wireSizeListObserver()
    },
    [wireSizeListObserver]
  )
  const setSizeListEnd = useCallback(
    (node: HTMLDivElement | null) => {
      sizeListEndNode.current = node
      wireSizeListObserver()
    },
    [wireSizeListObserver]
  )
  const [basketItems, setBasketItems] = useState<BasketItem[]>([])
  const [basketOpen, setBasketOpen] = useState(false)
  const [addingToBasket, setAddingToBasket] = useState(false)
  const ADD_TO_BASKET_DELAY = 2000
  const [flashSize, setFlashSize] = useState(false)

  // Staged intro reveal: skeleton (0.5s) → left/right fade in (0.3s), middle
  // shows the loader animation (1.5s) → middle fades in → overlays unmount.
  //
  // DEV ONLY: the intro replays on every hot reload (Fast Refresh remounts and
  // re-runs the mount effect), which is noise while tweaking styles. So in dev we
  // remember, per browser-tab session, that it already played and start at "done".
  // Production always plays it. To see it again in dev: open a new tab or run
  // `sessionStorage.clear()`.
  const INTRO_SESSION_KEY = "b2b:intro-played"
  const introAlreadyPlayed = () =>
    process.env.NODE_ENV === "development" &&
    typeof window !== "undefined" &&
    sessionStorage.getItem(INTRO_SESSION_KEY) === "1"
  const [loadPhase, setLoadPhase] = useState<"skeleton" | "columns" | "ready" | "done">(() =>
    introAlreadyPlayed() ? "done" : "skeleton"
  )
  useEffect(() => {
    if (loadPhase === "done") return // already played this session (dev hot reload)
    const timers = [
      // Left/right skeleton reveals its content at 0.5s; the middle loader
      // animation runs from the start for 1.85s, then the canvas fades in.
      setTimeout(() => setLoadPhase("columns"), 500),
      setTimeout(() => setLoadPhase("ready"), 2000),
      setTimeout(() => {
        setLoadPhase("done")
        try {
          sessionStorage.setItem(INTRO_SESSION_KEY, "1")
        } catch {}
      }, 2550),
    ]
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Text elements placed inside a specific print area. Positions are % of that print area.
  type TextElement = {
    id: string
    printAreaId: string
    content: string
    x: number
    y: number
    // Stacking order shared across texts AND graphics — higher renders on top.
    z: number
    color: string
    fontSize: number
    fontFamily: string
    // Rotation in degrees around the text box centre (default 0).
    rotation?: number
    textAlign?: "left" | "center" | "right"
    bold?: boolean
    italic?: boolean
    underline?: boolean
    // False/undefined until the user explicitly picks a colour — while default we
    // show a rainbow swatch in the editor bar (matches create-omat).
    colorSet?: boolean
    // Text on a path, modelled on CE.SDK's `text/path` + `text/pathOffset`
    // (see lib/text-path.ts): the baseline as an SVG path string, null/absent
    // for ordinary straight layout, and a start offset in [-1, 1].
    textPath?: string | null
  }
  // Matches create-omat's DEFAULT_FONT ("lobster Two" in its Constants.ts);
  // spelled as the Google Fonts family, which is what lib/fonts.ts loads by.
  const DEFAULT_FONT_FAMILY = "Lobster Two"
  // What a new text arrives with. Entering the editor compares against it, so
  // an untouched placeholder can be selected whole and typed straight over.
  const DEFAULT_TEXT_CONTENT = "Text"
  const [textElements, setTextElements] = useState<TextElement[]>([])
  const [editingTextId, setEditingTextId] = useState<string | null>(null)
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null)
  const [textColorPanelOpen, setTextColorPanelOpen] = useState(false)
  const [fontPanelOpen, setFontPanelOpen] = useState(false)
  const [curvePanelOpen, setCurvePanelOpen] = useState(false)
  // Mobile: null = editor bar only; a panel name = the sheet is open on it.
  const [mobileSheetPanel, setMobileSheetPanel] = useState<MobileEditorBarPanel | null>(null)
  useEffect(() => {
    setMobileSheetPanel(null)
  }, [selectedTextId])
  // A selected image's Shape or Effects panel: the left drawer on desktop,
  // the "Edit image" sheet on that tab on mobile.
  const [imagePanel, setImagePanel] = useState<ImagePanel | null>(null)
  // Selection range while a CURVED text is being edited. The textarea still
  // owns the real caret and selection; this mirrors its selectionStart/End so
  // both can be re-drawn on the path (the native ones are laid out flat and
  // cannot follow the curve, so they are hidden and re-drawn: a collapsed
  // range draws a caret, a spread one draws a band of per-glyph quads).
  const [curveSel, setCurveSel] = useState({ start: 0, end: 0 })
  /**
   * Write the range, keeping the previous object when it has not actually
   * changed so React can bail out of the render entirely.
   *
   * The sources are all high-frequency — a selection drag reports on every
   * pointer move, onSelect on every caret event — and most of those reports
   * land on the boundary the last one did. Handing back a fresh object each
   * time re-rendered the whole designer for a range that had not moved.
   */
  const applyCurveSel = useCallback((start: number, end: number) => {
    setCurveSel(prev => (prev.start === start && prev.end === end ? prev : { start, end }))
  }, [])
  // Where a curved-text selection drag started (grapheme index), so pointermove
  // can spread the range in either direction from it. Null = not dragging.
  const curveDragAnchorRef = useRef<number | null>(null)
  // Alignment guides while dragging: the position (in print-area %) of the
  // vertical/horizontal line currently snapped to, or null. 50 is the area's
  // centre; anything else is another element's centre.
  const [snapGuides, setSnapGuides] = useState<{ h: number | null; v: number | null }>({
    h: null,
    v: null,
  })
  const selectedText = textElements.find(t => t.id === selectedTextId) ?? null
  const { loadFont } = useFonts()
  // Which style variants the selected text's font actually offers (bold/italic
  // buttons are disabled when the font lacks the variant).
  const [fontCaps, setFontCaps] = useState({ canBold: true, canItalic: true })

  // Graphic elements placed inside a print area. Position and size are % of that print area.
  type GraphicElement = {
    id: string
    printAreaId: string
    src: string
    x: number
    y: number
    width: number
    height: number
    // Rotation in degrees around the box centre (default 0), as on text.
    rotation?: number
    // Stacking order shared across texts AND graphics — higher renders on top.
    z: number
    // Came from the AI panel: capped at AI_MAX_PRINT_AREA_FRACTION of the print
    // area on resize release, since the generated resolution can't carry more.
    isAi?: boolean
    // Uploaded raster image: its pixel width, which sets how large it may be
    // printed (lib/print-quality), and height — both shown when it hits that
    // maximum. Absent for vectors and non-uploads.
    pixelWidth?: number
    pixelHeight?: number
    // The shape it's cut to (lib/shapes), from the Shape panel; none = the
    // whole image.
    shape?: string
    // The effect on it (lib/effects) and its slider values, from the Effects
    // panel; drawn by lib/effect-render into effectSrcs.
    effect?: AppliedEffect
    // Its colour swaps (lib/image-colors), from the Image Colors panel: each
    // replaces one of the image's artwork colours; drawn by lib/recolor-render.
    recolors?: Recolor[]
    // Mirrored on either axis (lib/flip), from the editor bar's Flip menu.
    flipX?: boolean
    flipY?: boolean
  }
  const [graphicElements, setGraphicElements] = useState<GraphicElement[]>([])
  const [selectedGraphicId, setSelectedGraphicId] = useState<string | null>(null)
  // Deselecting the image closes its Shape / Effects panel, and so does opening
  // an add panel, which slides in where the drawer is.
  useEffect(() => {
    if (!selectedGraphicId) setImagePanel(null)
  }, [selectedGraphicId])
  useEffect(() => {
    if (activePanel) setImagePanel(null)
  }, [activePanel])
  const selectedGraphic = graphicElements.find(g => g.id === selectedGraphicId) ?? null

  // Each image with an effect, drawn with it (lib/effect-render), keyed by
  // effectRenderKey so a stale render never shows for newer values. Until its
  // render lands, an image keeps showing the last one it had.
  const [effectSrcs, setEffectSrcs] = useState<Record<string, { key: string; src: string }>>({})
  useEffect(() => {
    let cancelled = false
    graphicElements.forEach(g => {
      if (!g.effect && !g.recolors?.length) return
      // Colour swaps first, the effect over the recoloured image.
      const effect = g.effect
      const key = `${recolorKey(g.recolors)}|${effect ? effectRenderKey(g.src, effect) : g.src}`
      if (effectSrcs[g.id]?.key === key) return
      renderRecolor(g.src, g.recolors)
        .then(recolored => (effect ? renderEffect(recolored, effect) : recolored))
        .then(src => {
          if (!cancelled) setEffectSrcs(prev => ({ ...prev, [g.id]: { key, src } }))
        })
    })
    return () => {
      cancelled = true
    }
  }, [graphicElements, effectSrcs])
  // What the canvas shows for an image: its recolour / effect render once
  // there is one.
  type Rendered = { id: string; src: string; effect?: AppliedEffect; recolors?: Recolor[] }
  const graphicDisplaySrc = (g: Rendered) =>
    g.effect || g.recolors?.length ? (effectSrcs[g.id]?.src ?? g.src) : g.src
  // The same for the view thumbnails, which take whole elements.
  const withDisplaySrc = <G extends Rendered>(g: G) => ({
    ...g,
    src: graphicDisplaySrc(g),
  })

  // Each image's artwork colours (lib/image-colors), read once per source —
  // what the Image Colors panel offers to change. An image that could not be
  // read has none.
  const [artworkColors, setArtworkColors] = useState<Record<string, string[]>>({})
  const artworkColorsRequested = useRef(new Set<string>())
  useEffect(() => {
    graphicElements.forEach(g => {
      if (artworkColorsRequested.current.has(g.src)) return
      artworkColorsRequested.current.add(g.src)
      extractArtworkColors(g.src).then(colors =>
        setArtworkColors(prev => ({ ...prev, [g.src]: colors }))
      )
    })
  }, [graphicElements])
  const selectedGraphicArtwork = selectedGraphic ? (artworkColors[selectedGraphic.src] ?? []) : []
  const selectedGraphicColors = currentColors(selectedGraphicArtwork, selectedGraphic?.recolors)
  // Id of the AI graphic that was just snapped back to its maximum size — drives
  // the notice above the object.
  const [aiSizeCappedId, setAiSizeCappedId] = useState<string | null>(null)
  // Id of the object whose resize just ran into its own smallest stitchable
  // size (hardMinScale) — drives the "Min. size for embroidery" notice under
  // it. There's no maximum: the hoop guide shows the hoop-frame size instead.
  const [embroideryMaxSizeId, setEmbroideryMaxSizeId] = useState<string | null>(null)
  const graphicElementRefs = useRef<Record<string, HTMLElement>>({})
  // Monotonic stacking counter shared across texts and graphics. Every new or
  // freshly-selected element gets the next value so it renders on top.
  const zCounterRef = useRef(0)
  const nextZ = () => (zCounterRef.current += 1)
  // Bring an element to the front (on click/select). Bumps only the target's z,
  // so relative order of everything else is preserved.
  const bringTextToFront = (id: string) =>
    setTextElements(prev => prev.map(t => (t.id === id ? { ...t, z: nextZ() } : t)))
  const bringGraphicToFront = (id: string) =>
    setGraphicElements(prev => prev.map(g => (g.id === id ? { ...g, z: nextZ() } : g)))
  // True while actively dragging/resizing an element — the on-canvas embroidery
  // preview drops to the live, flat element during manipulation, then returns.
  const [isManipulating, setIsManipulating] = useState(false)
  // Id of the element currently being MOVED (not resized/rotated) — its
  // selection frame and handles hide for the duration of the drag, like the
  // imgly gizmo in create-omat.
  const [draggingElId, setDraggingElId] = useState<string | null>(null)
  // Element being resized by a corner handle. Like the imgly gizmo in
  // create-omat, its handles hide while the size changes, leaving the frame and
  // the width/height labels (ResizeSizeLabels).
  const [resizingElId, setResizingElId] = useState<string | null>(null)
  // The corner held in the current resize. Its handle stays on under the
  // pointer while the other three hide (resizeHandleCorners).
  // A design found too thin or too complex (thinLineShown, issueGraphicId)
  // gets no handles at all — resize, rotate or move: none of them solves it,
  // its solutions do. It still moves by dragging the design itself.
  const [resizeCorner, setResizeCorner] = useState<"nw" | "ne" | "sw" | "se" | null>(null)
  const handlesHiddenForIssue = (id: string) => thinLineShown && id === issueGraphicId
  const resizeHandleCorners = (id: string) =>
    handlesHiddenForIssue(id)
      ? []
      : (["nw", "ne", "sw", "se"] as const).filter(c => resizingElId !== id || c === resizeCorner)
  // On-canvas embroidery: once nothing is selected, the stitched render replaces
  // the flat design — after the "Creating preview" loader if it had to be
  // re-rendered, at once if it didn't. No opacity fade.
  const [embroideryShown, setEmbroideryShown] = useState(false)
  const [embroideryLoading, setEmbroideryLoading] = useState(false)
  // "Simplify with AI" on a graphic (simplifyWithAI): running until `after` is
  // in, then up for review, showing `after` unless `showBefore`.
  // `issue`: what it answers — thin lines are thickened ("Fix with AI",
  // thickenLines), a too complex design simplified (simplifyImage).
  const [simplifyRun, setSimplifyRun] = useState<{
    graphicId: string
    issue: EmbroideryDesignIssue
    after: string | null
    showBefore: boolean
  } | null>(null)
  const simplifying = simplifyRun !== null && simplifyRun.after === null
  const simplifyReview = simplifyRun?.after ? simplifyRun : null
  // A design that differs from the one last shown stitched gets the "Creating
  // preview" loader for at least EMBROIDERY_MIN_LOADER_MS before its preview is
  // revealed, even if the render landed sooner (it can render in the background
  // before the first deselect, and is quick enough to otherwise flash by
  // unseen). `sig` ties the hold to one design; `done` marks it served.
  const [embroideryHold, setEmbroideryHold] = useState<{
    sig: string
    until: number
    done: boolean
  } | null>(null)
  // Signature of the design the stitched preview was last revealed for — an
  // unchanged design skips the loader and shows its preview at once.
  const lastShownEmbroiderySigRef = useRef<string | null>(null)
  // The check behind "Creating preview" runs only once asked for: when a
  // design is let go (deselected, or its editing ended), when an AI result is
  // accepted, or when add to basket is tried with a design not checked yet.
  // Switching to embroidery, or adding a design, doesn't start it by itself.
  // Armed until the result is on show (lastShownEmbroiderySigRef).
  const [checkArmed, setCheckArmed] = useState(false)
  // Add to basket with a design not checked yet: the canvas edge flashes
  // orange — as for a refused basket — while the design is let go and checked.
  const [canvasFlash, setCanvasFlash] = useState(0)
  // Source image fed to the embroidery renderer. Only updated when the design's
  // *appearance* (not its position) changes, so moving never regenerates it.
  const [embroiderySrc, setEmbroiderySrc] = useState<string | null>(null)
  // DTF: pixels of embroiderySrc per on-screen pixel (at zoom 1), so the
  // patch's offset comes out at its on-screen size; and how far the patch
  // reaches past the design, as a share of its width/height, for the overlay
  // to widen by (DtfPatchPreview).
  const [embroiderySrcScale, setEmbroiderySrcScale] = useState(1)
  // The print area's width at zoom 1 when that source was made, in px — kept
  // with it, so DTF's px-per-mm only changes when the source does.
  const [embroiderySrcBaseW, setEmbroiderySrcBaseW] = useState(0)
  const [dtfPad, setDtfPad] = useState<DtfPatchPad>({ x: 0, y: 0 })
  const lastEmbroiderySigRef = useRef<string | null>(null)
  // DTF: the zoom step its render was made for (see dtfZoomStep).
  const lastDtfZoomStepRef = useRef(1)
  // Mirrors embroiderySrc so we can detect when a re-flatten produced an
  // identical stitched source (e.g. changing alignment on single-line text): the
  // EmbroideryPreview effect won't re-run, so onRendered won't fire and we must
  // clear the render-stale spinner ourselves instead of spinning forever.
  const lastEmbroiderySrcRef = useRef<string | null>(null)
  // True between a drag/resize release and the next flatten completing — keeps
  // the flat element visible (no spinner) until the position settles, so the
  // stitched render appears at the final spot with no jump.
  const [embroiderySettling, setEmbroiderySettling] = useState(false)
  // True while a new stitched render is being computed (appearance changed) —
  // shows the spinner until the render is ready.
  const [embroideryRenderStale, setEmbroideryRenderStale] = useState(false)

  // Print technique (only relevant for embroidery-suitable products). The
  // ?dtf=true version starts on embroidery and rides on it for its preview
  // flow (see the `dtf` prop).
  const [printTechnique, setPrintTechnique] = useState<"standard" | "embroidery">(
    dtf || startOnEmbroidery ? "embroidery" : "standard"
  )
  const [printTechniqueOpen, setPrintTechniqueOpen] = useState(false)
  const [printTechniqueMenuOpen, setPrintTechniqueMenuOpen] = useState(false)
  // Some products (stickers, posters, mugs, …) can't be embroidered. For those
  // the technique is forced to standard print — without overwriting the user's
  // saved preference, so it returns when they switch back to a textile product.
  const embroiderySupported = !!productData?.embroidery
  const effectivePrintTechnique = embroiderySupported ? printTechnique : "standard"
  // Embroidery stitches thread colours only. Switching to it rewrites the
  // design's colours for good, as create-omat does (requestPrintTechnique
  // below). The thread match is still applied where it's stitched and shown in
  // the colour panels, which covers anything that reaches embroidery without
  // that switch — a product change carrying the design over, say. Not the DTF
  // version: it rides on the embroidery flow but prints in full colour.
  const threadColorsOnly = effectivePrintTechnique === "embroidery" && !dtf
  // A new text arrives in the embroidery font and is measured in it, so have
  // it loaded before the first Add text.
  useEffect(() => {
    if (threadColorsOnly) loadFont(EMBROIDERY_DEFAULT_FONT)
  }, [threadColorsOnly])
  // create-omat's PrintTechniqueSelector: a switch that would change the
  // design waits here for the user's Confirm, with what it would change.
  const [pendingTechnique, setPendingTechnique] = useState<{
    technique: "standard" | "embroidery"
    conflicts: EmbroideryConflicts
  } | null>(null)
  // Every user switch of technique goes through here. Embroidery checks the
  // design first (lib/embroidery-restrictions); one it can take as-is — and
  // any switch to standard print — goes straight through.
  const requestPrintTechnique = (technique: "standard" | "embroidery") => {
    if (technique === effectivePrintTechnique) return
    if (technique === "embroidery" && !dtf) {
      const conflicts = findEmbroideryConflicts({
        texts: textElements,
        graphics: graphicElements,
        artworkColors,
      })
      if (!conflicts.isEmpty) {
        setPendingTechnique({ technique, conflicts })
        return
      }
    }
    setPrintTechnique(technique)
  }
  // Confirm: switch, and make the design stitchable — one-way.
  const confirmPendingTechnique = () => {
    if (!pendingTechnique) return
    loadFont(EMBROIDERY_DEFAULT_FONT)
    setTextElements(prev => prev.map(restrictText))
    setGraphicElements(prev => prev.map(g => restrictGraphic(g, artworkColors[g.src] ?? [])))
    setPrintTechnique(pendingTechnique.technique)
    setPendingTechnique(null)
  }
  const techniqueAlert = pendingTechnique ? (
    <TechniqueRestrictionsAlert
      conflicts={pendingTechnique.conflicts}
      techniqueName={pendingTechnique.technique === "embroidery" ? "Embroidery" : "Standard print"}
      onCancel={() => setPendingTechnique(null)}
      onConfirm={confirmPendingTechnique}
    />
  ) : undefined
  // The selected image's colours as the panels show them: in embroidery, as
  // they will be stitched.
  const selectedGraphicShownColors = threadColorsOnly
    ? currentColors(
        selectedGraphicArtwork,
        recolorsOnThreads(selectedGraphicArtwork, selectedGraphic?.recolors)
      )
    : selectedGraphicColors
  // The selected text's colour, likewise.
  const selectedTextShownColor =
    selectedText && threadColorsOnly && !isThreadColor(selectedText.color)
      ? nearestThreadColor(selectedText.color)
      : (selectedText?.color ?? "#000000")
  const [previewLoading, setPreviewLoading] = useState(false)
  // Flattened design (text + graphics combined) for the print-technique close-up,
  // and its embroidery-rendered counterpart.
  const [designDataUrl, setDesignDataUrl] = useState<string | null>(null)
  const [embroideryRenderedUrl, setEmbroideryRenderedUrl] = useState<string | null>(null)
  // Design's content bounding box as fractions (0-1) of the print area — used to
  // size/position the design accurately on the model image.
  const [designBbox, setDesignBbox] = useState<{
    x: number
    y: number
    w: number
    h: number
  } | null>(null)

  const [printAreaPxSize, setPrintAreaPxSize] = useState({ width: 0, height: 0 })
  const printAreaBoxRef = useRef<HTMLDivElement>(null)
  const textElementRefs = useRef<Record<string, HTMLElement>>({})
  const dragStateRef = useRef<{
    kind: "text" | "graphic"
    id: string
    startX: number
    startY: number
    elX: number
    elY: number
    moved: boolean
  } | null>(null)
  // Drag-to-pan the zoomed canvas. Only starts on empty canvas area (an object
  // or resize handle sets its own state first, since mousedown bubbles up).
  // True while hovering any of the editing text box's border strips — thickens
  // ALL four borders together (not just the hovered side).
  const [textBorderHover, setTextBorderHover] = useState(false)
  // Swallows the click that fires right after a drag / resize, so the
  // outside-click handler doesn't deselect the object the user just manipulated.
  const suppressClickRef = useRef(false)
  // Set when a press landed on a design's transparent pixels with nothing
  // under them: the click that follows counts as a click on the empty canvas.
  const passThroughClickRef = useRef(false)
  const suppressNextClick = () => {
    suppressClickRef.current = true
    setTimeout(() => {
      suppressClickRef.current = false
    }, 0)
  }
  // Double-click (mouse or trackpad) zooms in one level, toward the clicked
  // point (via the same cursor-anchor the wheel/pinch uses). Ignored on objects
  // so double-clicking text still enters edit mode.
  const handleCanvasDoubleClick = (e: React.MouseEvent) => {
    if (
      (e.target as HTMLElement).closest(
        "[data-text-element],[data-graphic-element],[data-selection-gizmo]"
      )
    )
      return
    const el = canvasScrollRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const offsetX = e.clientX - rect.left
    const offsetY = e.clientY - rect.top
    pinchAnchorRef.current = {
      fracX: el.scrollWidth ? (el.scrollLeft + offsetX) / el.scrollWidth : 0.5,
      fracY: el.scrollHeight ? (el.scrollTop + offsetY) / el.scrollHeight : 0.5,
      offsetX,
      offsetY,
    }
    if (pinchEndTimerRef.current) window.clearTimeout(pinchEndTimerRef.current)
    pinchEndTimerRef.current = window.setTimeout(() => {
      pinchAnchorRef.current = null
    }, 300)
    // Animation off (like pinch/wheel): the size changes instantly so the
    // cursor-anchored scroll lands exactly — animating the height would make
    // the view jump while the canvas is still growing.
    setZoomAnimate(false)
    cancelZoomAnim()
    setZoom(z => Math.min(MAX_ZOOM, Math.round((z + 1) * 100) / 100))
  }
  // Clear the border-hover state whenever editing ends, so borders don't stay
  // thick on the next edit.
  useEffect(() => {
    if (!editingTextId) setTextBorderHover(false)
  }, [editingTextId])
  const resizeStateRef = useRef<{
    kind: "text" | "graphic"
    id: string
    initialFontSize: number
    initialDist: number
    // Unit vector from the pinned corner towards where the drag started — the
    // line the resize is measured along.
    dirX: number
    dirY: number
    corner: "nw" | "ne" | "sw" | "se"
    initialWidthPct: number
    initialHeightPct: number
    // Rotation-aware anchoring, all in screen px. The visual (rotated) corner
    // opposite the dragged one stays pinned; the box scales about it.
    theta: number
    w0: number
    h0: number
    anchorOffX: number
    anchorOffY: number
    anchorScreenX: number
    anchorScreenY: number
    // Where the model's x/y sits relative to the box at drag start, screen px:
    // zero for straight text and graphics; a curved text renders shifted by its
    // path anchor, which scales with the font size (both the circle's radius
    // and the open curves' length are linear in it), so the move handler
    // subtracts pathAnchorX0 * sizeScale.
    pathAnchorX0: number
    pathAnchorY0: number
    paLeft: number
    paTop: number
    paWidth: number
    paHeight: number
    // Embroidery flow: the size scale (relative to the drag start) at which the
    // object fills the hoop frame. The resize snaps to it and draws it as the
    // green hoop guide. null outside embroidery or without a hoop frame.
    hoopScale: number | null
    // A design's own minimum, held during the drag: the size scale where it
    // reaches its smallest stitchable size (designMinMm). null for designs
    // without one. There's no maximum — growing past the hoop frame is
    // allowed, and the guide and the too-large warning say so.
    hardMinScale: number | null
    // Whether the drag is currently pushing against hardMinScale — the bounce
    // plays each time it starts to.
    atMin: boolean
    // Embroidery flow: the smallest size scale allowed — where the object's
    // shorter side reaches EMBROIDERY_MIN_SIDE_MM. 0 outside embroidery.
    minScale: number
    // Size scale of the latest move frame, so release knows where it ended.
    lastSizeScale: number
  } | null>(null)
  // Whether the object fit the hoop frame when its guided resize was
  // released. Holds the frame/badge colour until the next deselect measures the
  // design again — otherwise they'd fall back to the pre-resize measurement.
  const [resizeFitAfterRelease, setResizeFitAfterRelease] = useState<boolean | null>(null)
  // The design-issue warning's "See solutions" popover. While open, the
  // designer blurs around it like the add-to-basket size sheet.
  const [thinLineHelpOpen, setThinLineHelpOpen] = useState(false)
  const closeThinLineHelp = useCallback(() => setThinLineHelpOpen(false), [])
  // Whether its sharp layer is on screen, closing fade included — the
  // originals stay concealed for that long (see ThinLineHelpPopover).
  const [thinLineHelpPresent, setThinLineHelpPresent] = useState(false)
  // The mocked thin-line warning (when it shows: see the effects by
  // embroiderySizeStatus). It replaces the green "good size" badge the moment
  // it arrives.
  const [thinLineWarning, setThinLineWarning] = useState(false)
  // The green hoop guide during an embroidery resize: the object's largest
  // size inside the hoop frame, pinned to the corner opposite the dragged one.
  // `ratio` is that size relative to the object's current size, and says
  // whether it fits. Lone objects only — see hoopScale.
  const [resizeHoopGuide, setResizeHoopGuide] = useState<{
    id: string
    corner: "nw" | "ne" | "sw" | "se"
    ratio: number
  } | null>(null)
  // Drag-to-rotate an element via the handle below its box. Angles are measured
  // from the box centre; rotation is stored in degrees on the element.
  const rotateStateRef = useRef<{
    kind: "text" | "graphic"
    id: string
    cx: number
    cy: number
    startAngle: number
    startRotation: number
  } | null>(null)
  const startRotate = (
    e: React.PointerEvent,
    el: { id: string; rotation?: number },
    kind: "text" | "graphic" = "text"
  ) => {
    e.preventDefault()
    e.stopPropagation()
    const node = (kind === "graphic" ? graphicElementRefs : textElementRefs).current[el.id]
    if (!node) return
    const rect = node.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const startAngle = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI
    rotateStateRef.current = { kind, id: el.id, cx, cy, startAngle, startRotation: el.rotation ?? 0 }
  }

  // Embroidery flow: new elements are sized to fill the product's hoop frame
  // rather than the usual default size. null outside embroidery or without a
  // hoop frame limit (caps), which keeps the defaults.
  const newElementHoopFrame =
    effectivePrintTechnique === "embroidery" ? embroideryHoopFrame : null

  const addTextElement = () => {
    if (!currentPrintAreaId) return
    const id = uid("text")
    const content = DEFAULT_TEXT_CONTENT
    // Embroidery: create-omat's useAddText — the embroidery default font.
    const fontFamily = threadColorsOnly ? EMBROIDERY_DEFAULT_FONT : DEFAULT_FONT_FAMILY
    let fontSize = 32
    let x = 25
    let y = 40
    if (
      printAreaPxSize.width > 0 &&
      printAreaPxSize.height > 0 &&
      typeof document !== "undefined"
    ) {
      const canvas = document.createElement("canvas")
      const ctx = canvas.getContext("2d")
      if (ctx) {
        // Embroidery measures in the font the text renders in, so it reaches
        // the hoop frame's edge exactly; the default sizing keeps Inter.
        ctx.font =
          newElementHoopFrame !== null
            ? `100px "${fontFamily}", "Inter", sans-serif`
            : '100px "Inter", sans-serif'
        const widthAt100 = ctx.measureText(content).width
        if (widthAt100 > 0) {
          // Polo front: place new elements on the left chest (smaller) instead
          // of centred in the large front print area.
          const leftChest = productId === "2116" && currentPrintAreaId === "6322"
          const targetWidthPx = printAreaPxSize.width * (leftChest ? 0.26 : 0.5)
          // Embroidery flow: the text fills the hoop frame instead — as wide
          // as the frame, or as tall when that is the tighter side (a line is
          // fontSize tall).
          let computedFontSize =
            newElementHoopFrame !== null
              ? Math.min(
                  ((printAreaPxSize.width * newElementHoopFrame) / widthAt100) * 100,
                  printAreaPxSize.height * newElementHoopFrame
                )
              : (targetWidthPx / widthAt100) * 100
          // Then by its ink, as the too-large check and the resize limit measure
          // it: the glyphs are shorter than the line, so a text held back by
          // its height grows on until the glyphs themselves meet the frame.
          // With objects already there, it fills the room the frame has left
          // beside them instead (hoopFreeSlot), so the group still fits.
          const slot = newElementHoopFrame !== null ? hoopFreeSlot() : null
          const inkOf = (size: number) =>
            textInkPx({ content, fontFamily, fontSize: size })
          if (newElementHoopFrame !== null) {
            const ink = inkOf(computedFontSize)
            const targetW = slot
              ? (slot.w / 100) * printAreaPxSize.width
              : printAreaPxSize.width * newElementHoopFrame
            const targetH = slot
              ? (slot.h / 100) * printAreaPxSize.height
              : printAreaPxSize.height * newElementHoopFrame
            if (ink && ink.r > ink.l && ink.b > ink.t) {
              computedFontSize *= Math.min(targetW / (ink.r - ink.l), targetH / (ink.b - ink.t))
            }
          }
          // Floor at MIN_TEXT_FONT_SIZE (not 14): on narrow areas (e.g. a hoodie
          // arm) the 50%-width font can be < 14px, and a hard 14px floor would
          // make the text wider than the print area and overflow it.
          fontSize = Math.max(
            MIN_TEXT_FONT_SIZE,
            Math.floor(Math.min(computedFontSize, printAreaPxSize.height))
          )
          const actualWidthPx = (widthAt100 / 100) * fontSize
          const elWidthPct = (actualWidthPx / printAreaPxSize.width) * 100
          const elHeightPct = (fontSize / printAreaPxSize.height) * 100
          const slotInk = slot ? inkOf(fontSize) : null
          if (slot && slotInk) {
            // Its glyphs centred in the room beside the group.
            x = slot.cx - ((slotInk.l + slotInk.r) / 2 / printAreaPxSize.width) * 100
            y = slot.cy - ((slotInk.t + slotInk.b) / 2 / printAreaPxSize.height) * 100
          } else if (leftChest) {
            x = Math.max(0, Math.min(100 - elWidthPct, 76 - elWidthPct / 2))
            y = Math.max(0, Math.min(100 - elHeightPct, 15 - elHeightPct / 2))
          } else {
            x = (100 - elWidthPct) / 2
            y = (100 - elHeightPct) / 2
          }
        }
      }
    }
    const productColor = appearances[activeColorIndex]?.color
    // Embroidery takes thread black / thread white instead of pure black / white,
    // as create-omat's useAddText does.
    const dark = isDarkProductColor(productColor)
    const color = threadColorsOnly
      ? dark
        ? EMBROIDERY_TEXT_LIGHT
        : EMBROIDERY_TEXT_DARK
      : dark
        ? "#FFFFFF"
        : "#000000"
    setTextElements(prev => [
      ...prev,
      {
        id,
        printAreaId: currentPrintAreaId,
        content,
        x,
        y,
        z: nextZ(),
        color,
        // Stored at zoom-1 scale; rendered as fontSize * zoom.
        fontSize: fontSize / zoom,
        fontFamily,
      },
    ])
    // Defer to next tick so the document click handler (firing in the same
    // event's bubble phase) doesn't clear the selection we're about to set.
    // Embroidery too: no check yet — it runs once the text is let go.
    setTimeout(() => {
      setSelectedTextId(id)
      // Desktop drops straight into typing. Mobile does not: a new text is
      // selected, which is what raises the editor bar over it — the same thing
      // tapping an existing text does, and the bar's Write pill is how you get
      // to the keyboard from there. Going straight to the caret would hide the
      // bar behind the keyboard the instant the text appeared.
      if (!isDlgMobile) setEditingTextId(id)
    }, 0)
  }

  // Where a point falls in a text's characters — the caret index to place when
  // editing is entered by pointer, so the cursor lands where the shopper
  // pointed instead of the whole run being selected.
  const caretIndexAtPoint = (
    el: TextElement,
    clientX: number,
    clientY: number
  ): number | null => {
    const node = textElementRefs.current[el.id]
    if (!node) return null
    const fs = el.fontSize * zoom

    // Curved: map the point into the path's user units through the rendered
    // svg's screen CTM (which absorbs zoom and rotation), then take the nearest
    // caret boundary along the baseline — the same method the drag-select uses.
    if (el.textPath) {
      const layout = curvedLayout(el.content, el.textPath, fs, el.fontFamily)
      const svg = node.querySelector("svg[data-curved-text]") as SVGSVGElement | null
      const ctm = svg?.getScreenCTM()
      if (!layout || !ctm) return null
      const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
      const widths = textBoundaryWidths(el.content, fs, el.fontFamily)
      let best = 0
      let bestD = Infinity
      for (let i = 0; i < widths.length; i++) {
        const bp = pointAtLength(
          el.textPath,
          (layout.runStartPx + widths[i]) / layout.scale
        )
        if (!bp) continue
        const d = (bp.x - p.x) ** 2 + (bp.y - p.y) ** 2
        if (d < bestD) {
          bestD = d
          best = i
        }
      }
      return best
    }

    // Flat: undo the element's rotation about its centre, pick the line by the
    // vertical offset (leading-none, so a line is exactly one font size), then
    // the nearest boundary within it.
    const rect = node.getBoundingClientRect()
    const rad = ((el.rotation ?? 0) * Math.PI) / 180
    const dx = clientX - (rect.left + rect.width / 2)
    const dy = clientY - (rect.top + rect.height / 2)
    const cos = Math.cos(-rad)
    const sin = Math.sin(-rad)
    const vs = canvasScaleRef.current || 1
    const localX = (dx * cos - dy * sin) / vs + node.offsetWidth / 2
    const localY = (dx * sin + dy * cos) / vs + node.offsetHeight / 2

    const lines = el.content.split("\n")
    const lineIdx = Math.max(0, Math.min(lines.length - 1, Math.floor(localY / fs)))
    let base = 0
    for (let i = 0; i < lineIdx; i++) base += lines[i].length + 1
    const widths = textBoundaryWidths(lines[lineIdx], fs, el.fontFamily)
    let best = 0
    let bestD = Infinity
    for (let i = 0; i < widths.length; i++) {
      const d = Math.abs(widths[i] - localX)
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    return base + best
  }

  // Caret index to apply when the editing textarea mounts; null = end of text.
  const pendingCaretRef = useRef<number | null>(null)
  /** Enter editing with the caret at a point, rather than selecting everything. */
  const beginTextEditAt = (el: TextElement, clientX: number, clientY: number) => {
    pendingCaretRef.current = caretIndexAtPoint(el, clientX, clientY)
    setEditingTextId(el.id)
  }

  const updateSelectedText = (patch: Partial<TextElement>) => {
    if (!selectedTextId) return
    setTextElements(prev =>
      prev.map(t => (t.id === selectedTextId ? { ...t, ...patch } : t))
    )
  }

  /**
   * Where a text's glyphs land under a given baseline, as an offset from the
   * element's stored x/y plus the size of that box — all in layout px.
   * A curved element is offset from its own box by anchorDX/anchorDY (what
   * pins the path while the box tracks the glyphs); a straight one is not.
   */
  const textGlyphBox = (el: TextElement, path: string | null) => {
    const fs = el.fontSize * zoom
    if (path) {
      const l = curvedLayout(el.content, path, fs, el.fontFamily)
      if (l) return { dx: l.anchorDX, dy: l.anchorDY, w: l.width, h: l.height }
    }
    const b = measureTextBox(el.content, fs, el.fontFamily)
    return { dx: 0, dy: 0, w: b.width, h: b.height }
  }

  /**
   * Switch the selected text to a curve — or off one — keeping the GLYPHS where
   * they are.
   *
   * The presets are anchored to their own paths, and those differ enormously:
   * the circle behind the four arch positions is sized from the font, while
   * Wave and Elevate are sized to the run. Writing the new path alone would
   * leave the stored x/y meaning something quite different and throw the text
   * across the canvas — so the anchor is rebased on the glyph box's centre,
   * which is the part the shopper is actually looking at.
   */
  const changeTextCurve = (id: TextCurveId | null) => {
    const el = selectedText
    if (!el) return
    const nextPath = id ? textCurve(id).path : null
    const patch: Partial<TextElement> = { textPath: nextPath }
    // Curved text is always centre-aligned; un-curving leaves alignment be.
    if (id) patch.textAlign = "center"

    const paRect = printAreaBoxRef.current?.getBoundingClientRect()
    if (paRect && paRect.width > 0 && paRect.height > 0) {
      const vs = canvasScaleRef.current
      const from = textGlyphBox(el, el.textPath ?? null)
      const to = textGlyphBox(el, nextPath)
      const dxPx = (from.dx + from.w / 2 - (to.dx + to.w / 2)) * vs
      const dyPx = (from.dy + from.h / 2 - (to.dy + to.h / 2)) * vs
      patch.x = el.x + (dxPx / paRect.width) * 100
      patch.y = el.y + (dyPx / paRect.height) * 100
    }
    updateSelectedText(patch)

    // A different curve can also be a different SIZE, so re-run the print-area
    // fit once the new geometry has actually laid out.
    const id2 = el.id
    requestAnimationFrame(() =>
      requestAnimationFrame(() => fitElementAfterRelease("text", id2))
    )
  }

  // When the selected text's font changes, detect which variants it supports and
  // drop any bold/italic the new font can't render (so we never faux-render or
  // strand an un-toggleable style).
  const selectedFontFamily = selectedText?.fontFamily
  useEffect(() => {
    if (!selectedFontFamily) return
    let active = true
    const apply = () => {
      if (!active) return
      const v = getFontVariants(selectedFontFamily)
      setFontCaps({ canBold: v.bold, canItalic: v.italic })
      setTextElements(prev =>
        prev.map(t => {
          if (t.fontFamily !== selectedFontFamily) return t
          if ((t.bold && !v.bold) || (t.italic && !v.italic)) {
            return { ...t, bold: t.bold && v.bold, italic: t.italic && v.italic }
          }
          return t
        })
      )
    }
    apply()
    loadFont(selectedFontFamily).then(() => {
      // The face just changed under every text measurement taken so far; drop
      // them before apply() re-renders, so the curve is laid out in the font
      // that is now actually drawing it.
      invalidateTextMetrics()
      apply()
    })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFontFamily])

  const duplicateSelectedText = () => {
    if (!selectedTextId) return
    const src = textElements.find(t => t.id === selectedTextId)
    if (!src) return
    const newId = uid("text")
    const newEl: TextElement = {
      ...src,
      id: newId,
      x: Math.min(100, src.x + 5),
      y: Math.min(100, src.y + 5),
      z: nextZ(),
    }
    setTextElements(prev => [...prev, newEl])
    setSelectedTextId(newId)
  }

  const deleteSelectedText = () => {
    if (!selectedTextId) return
    setTextElements(prev => prev.filter(t => t.id !== selectedTextId))
    setSelectedTextId(null)
    setTextColorPanelOpen(false)
    setFontPanelOpen(false)
    setCurvePanelOpen(false)
  }

  // Trash button above the selected object — same behaviour as create-omat's
  // TrashCanPlugin: centred on the object's screen bounding box, hidden while a
  // drag/resize/rotate is in progress (it reappears, repositioned, on release),
  // and flipped below the object when it is rotated upside down so it never
  // sits under the rotate handle's arc.
  // `x` is the button's centre. The state mounts it in place; from then on it
  // follows its object every frame, written straight to the element — like
  // create-omat's, which moves with every camera change — so it stays put over
  // the design through any zoom, pan or easing without re-rendering.
  const [trashPos, setTrashPos] = useState<{ x: number; top: number } | null>(null)
  const trashButtonRef = useRef<HTMLButtonElement>(null)
  // Also while "Creating preview" runs, when nothing can be selected: placed
  // over the whole design exactly as over a selected object — over the one
  // object of a lone design, over the box round all of them otherwise — and
  // deleting all of it. And while Simplify with AI runs: over the graphic
  // being simplified, deleting just that — which ends the run (its graphic
  // gone, simplifyRun is dropped and the result never offered).
  const designTrash = (embroideryLoading && !!designBbox && !simplifyRun) || simplifying
  useLayoutEffect(() => {
    const id = selectedTextId ?? selectedGraphicId
    const selectedNode = id
      ? (selectedTextId ? textElementRefs : graphicElementRefs).current[id]
      : null
    // The design's objects on screen (refs can outlive their nodes, and other
    // views' objects aren't laid out).
    const simplifyNode = simplifying
      ? graphicElementRefs.current[simplifyRun.graphicId]
      : undefined
    const designNodes =
      !selectedNode && simplifyNode
        ? [
            {
              n: simplifyNode,
              rotation: graphicElements.find(g => g.id === simplifyRun?.graphicId)?.rotation,
            },
          ].filter(({ n }) => n.isConnected && n.getClientRects().length > 0)
        : !selectedNode && designTrash
        ? [
            ...Object.entries(textElementRefs.current).map(([elId, n]) => ({
              n,
              rotation: textElements.find(t => t.id === elId)?.rotation,
            })),
            ...Object.entries(graphicElementRefs.current).map(([elId, n]) => ({
              n,
              rotation: graphicElements.find(g => g.id === elId)?.rotation,
            })),
          ].filter(({ n }) => n.isConnected && n.getClientRects().length > 0)
        : []
    const nodes = selectedNode ? [selectedNode] : designNodes.map(d => d.n)
    if (nodes.length === 0 || isManipulating) {
      setTrashPos(null)
      return
    }
    // The union of the objects' on-screen boxes — for one, its own box.
    const nodeRect = () => {
      const rects = nodes.map(n => n.getBoundingClientRect())
      const left = Math.min(...rects.map(r => r.left))
      const top = Math.min(...rects.map(r => r.top))
      const right = Math.max(...rects.map(r => r.right))
      const bottom = Math.max(...rects.map(r => r.bottom))
      return { left, top, bottom, width: right - left }
    }
    const rotation =
      (selectedNode
        ? selectedTextId
          ? textElements.find(t => t.id === selectedTextId)?.rotation
          : graphicElements.find(g => g.id === selectedGraphicId)?.rotation
        : designNodes.length === 1
          ? designNodes[0].rotation
          : 0) ?? 0
    // Rotation is stored -180..180, so this matches the plugin's
    // |deg| in (90, 270) upside-down window.
    const upsideDown = Math.abs(rotation) > 90 && Math.abs(rotation) < 270
    const measure = () => {
      // getBoundingClientRect is the rotated on-screen box — the same thing the
      // plugin reads via getScreenSpaceBoundingBoxXYWH. The button sits inside
      // the canvas section (absolute), so the rect is taken relative to it;
      // both rects are read against the same viewport, so the phone keyboard's
      // visual-viewport shift cancels out.
      const section = canvasSectionRef.current
      if (!section || nodes.some(n => !n.isConnected)) return null
      const rect = nodeRect()
      const sec = section.getBoundingClientRect()
      return {
        x: rect.left + rect.width / 2 - sec.left,
        top:
          (upsideDown
            ? rect.bottom + TRASH_OFFSET
            : rect.top - TRASH_OFFSET - TRASH_BUTTON_SIZE) - sec.top,
      }
    }
    const place = () => {
      const pos = measure()
      const button = trashButtonRef.current
      if (!pos || !button) return
      const transform = trashTransform(pos)
      if (button.style.transform !== transform) button.style.transform = transform
    }
    const start = measure()
    if (start) setTrashPos(start)
    place()

    // Every frame covers all that moves the object without a render: easings,
    // the canvas scrolling, the phone keyboard shifting the viewport. The
    // desktop pinch calls it too, right after its own move, so the two are
    // never a frame apart.
    placeTrashRef.current = place
    let raf = requestAnimationFrame(function follow() {
      place()
      raf = requestAnimationFrame(follow)
    })
    return () => {
      cancelAnimationFrame(raf)
      placeTrashRef.current = null
    }
  }, [
    selectedTextId,
    selectedGraphicId,
    isManipulating,
    textElements,
    graphicElements,
    editingTextId,
    zoom,
    mobileZoom,
    mobilePan,
    designTrash,
    simplifyRun?.graphicId,
  ])

  // Adds a graphic into the current print area, centred and sized to ~40% of the
  // print-area width while preserving the image's aspect ratio.
  const placeGraphicElement = (
    src: string,
    opts?: { centerX?: number; centerY?: number; widthPct?: number }
  ) => {
    if (!currentPrintAreaId) return
    const printAreaId = currentPrintAreaId
    const id = uid("graphic")
    // Polo front: default new elements to the left chest unless an explicit
    // placement is passed.
    const placement =
      opts ??
      (productId === "2116" && currentPrintAreaId === "6322"
        ? { centerX: 76, centerY: 15, widthPct: 26 }
        : undefined)
    const clampPos = (v: number, size: number) => Math.max(0, Math.min(100 - size, v))
    const place = (
      defaultWidth: number,
      defaultHeight: number,
      ink?: InkRect | null,
      pixelWidth?: number | null,
      pixelHeight?: number
    ) => {
      // Embroidery flow: fill the hoop frame instead of the default size — by
      // the image's ink (opaque area), as the too-large check and the resize
      // limit measure it, so it lands at the maximum, transparent margins
      // left out; by its box if the ink is unknown.
      // With objects already there, it fills the room the frame has left
      // beside them instead (hoopFreeSlot), so the group still fits.
      const f = newElementHoopFrame !== null && ink ? ink : { l: 0, t: 0, r: 1, b: 1 }
      const inkW = defaultWidth * (f.r - f.l)
      const inkH = defaultHeight * (f.b - f.t)
      const slot = hoopFreeSlot()
      let hoopFill =
        slot && inkW > 0 && inkH > 0
          ? Math.min(slot.w / inkW, slot.h / inkH)
          : embroideryHoopFillScale(inkW / 100, inkH / 100, newElementHoopFrame)
      // The margins still have to fit in the print area.
      hoopFill = Math.min(hoopFill, 100 / defaultWidth, 100 / defaultHeight)
      const rawWidth = defaultWidth * hoopFill
      const rawHeight = defaultHeight * hoopFill
      // AI artwork lands at (or below) its print-quality cap rather than the
      // usual default size, so it never appears already too large.
      const fraction = (rawWidth / 100) * (rawHeight / 100)
      const aiFit =
        isAiImage(src) && fraction > AI_MAX_PRINT_AREA_FRACTION
          ? Math.sqrt(AI_MAX_PRINT_AREA_FRACTION / fraction)
          : 1
      // Uploads in print land at (or below) the size their pixels print sharp
      // at, so the resize never starts already past its maximum.
      const boundary = productData?.printAreas.find(pa => pa.id === printAreaId)?.boundary
      const maxWidthPct =
        pixelWidth && boundary && effectivePrintTechnique !== "embroidery"
          ? (printMaxWidthMm(pixelWidth) / boundary.width) * 100
          : Infinity
      const fit = Math.min(aiFit, maxWidthPct / rawWidth)
      const width = rawWidth * fit
      const height = rawHeight * fit
      // Centred by the ink, not the box: off-centre margins would otherwise
      // push the visible design off the middle.
      const inkOffX = ((f.l + f.r) / 2 - 0.5) * width
      const inkOffY = ((f.t + f.b) / 2 - 0.5) * height
      const centerX = slot?.cx ?? placement?.centerX ?? 50
      const centerY = slot?.cy ?? placement?.centerY ?? 50
      const x = clampPos(centerX - width / 2 - inkOffX, width)
      const y = clampPos(centerY - height / 2 - inkOffY, height)
      setGraphicElements(prev => [
        ...prev,
        {
          id,
          printAreaId,
          src,
          x,
          y,
          width,
          height,
          z: nextZ(),
          isAi: isAiImage(src),
          pixelWidth: pixelWidth ?? undefined,
          pixelHeight: pixelWidth ? pixelHeight : undefined,
        },
      ])
      setActivePanel(null)
      // Selected, as in standard print — in embroidery too: the check behind
      // "Creating preview" runs once it's let go.
      // Defer so the same click's document handler doesn't clear the new selection.
      setTimeout(() => {
        setSelectedGraphicId(id)
        setSelectedTextId(null)
      }, 0)
    }
    const targetWidthPct = placement?.widthPct ?? 40
    if (typeof window !== "undefined") {
      const img = new window.Image()
      img.onload = () => {
        const aspect =
          img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1
        let width = targetWidthPct
        let height = targetWidthPct
        if (printAreaPxSize.width > 0 && printAreaPxSize.height > 0) {
          const widthPx = (targetWidthPct / 100) * printAreaPxSize.width
          const heightPx = widthPx / aspect
          height = (heightPx / printAreaPxSize.height) * 100
          // Shrink to fit if the natural aspect would overflow the print area.
          if (height > 80) {
            const s = 80 / height
            width *= s
            height = 80
          }
        }
        // Embroidery sizes by the ink, so it waits for that (cached per src).
        // Both wait for an upload's pixel width, which caps its size in print.
        if (newElementHoopFrame !== null)
          Promise.all([graphicInkFractions(src), uploadPixelWidth(src)]).then(([ink, px]) =>
            place(width, height, ink, px, img.naturalHeight)
          )
        else
          uploadPixelWidth(src).then(px => place(width, height, null, px, img.naturalHeight))
      }
      img.onerror = () => place(targetWidthPct, targetWidthPct)
      img.src = src
    } else {
      place(targetWidthPct, targetWidthPct)
    }
  }

  // Panel-facing entry: the first time in the session (on a multi-view product)
  // the picked image waits in pendingGraphicRef while the user chooses the
  // target view; afterwards images place directly.
  const addGraphicElement = (
    src: string,
    opts?: { centerX?: number; centerY?: number; widthPct?: number }
  ) => {
    // First-run "Where do you want to place?" picker — intentionally disabled:
    // we let the user discover view switching (the placement dropdown) on their
    // own instead of forcing the picker open before the first graphic is added.
    // To bring it back, uncomment the block below.
    // if (!firstAddDone && productData && productData.views.length > 1) {
    //   pendingGraphicRef.current = { src, opts }
    //   setActivePanel(null)
    //   setViewPickerForAdd(true)
    //   setViewDropdownOpen(true)
    //   return
    // }
    placeGraphicElement(src, opts)
  }

  // ── Drag an image from the graphics / uploads / AI panel onto the canvas ──
  // create-omat shows a dashed overlay while a card is over the editor and adds
  // the element on drop. Here the drop point also decides where the element
  // lands: the cursor is mapped into print-area percentages, which is what
  // placeGraphicElement already takes for the polo left-chest default.
  const [dropActive, setDropActive] = useState(false)
  // dragenter/dragleave fire for every descendant, so nesting is counted rather
  // than treating the first leave as "gone".
  const canvasDragDepth = useRef(0)

  const handleCanvasDragEnter = (e: React.DragEvent) => {
    if (!hasImageDrag(e)) return
    e.preventDefault()
    canvasDragDepth.current += 1
    setDropActive(true)
  }

  const handleCanvasDragOver = (e: React.DragEvent) => {
    if (!hasImageDrag(e)) return
    // Without preventDefault the browser refuses the drop entirely.
    e.preventDefault()
    e.dataTransfer.dropEffect = "copy"
  }

  const handleCanvasDragLeave = (e: React.DragEvent) => {
    if (!hasImageDrag(e)) return
    canvasDragDepth.current -= 1
    if (canvasDragDepth.current <= 0) {
      canvasDragDepth.current = 0
      setDropActive(false)
    }
  }

  const handleCanvasDrop = (e: React.DragEvent) => {
    canvasDragDepth.current = 0
    setDropActive(false)
    const payload = readImageDrag(e)
    if (!payload) return
    e.preventDefault()
    const pa = printAreaBoxRef.current?.getBoundingClientRect()
    // Drop outside the print area (on the sleeve, the canvas background) still
    // places the image — clamped to the nearest point inside, like a normal add.
    const pct = (v: number) => Math.max(0, Math.min(100, v))
    const opts =
      pa && pa.width > 0 && pa.height > 0
        ? {
            centerX: pct(((e.clientX - pa.left) / pa.width) * 100),
            centerY: pct(((e.clientY - pa.top) / pa.height) * 100),
          }
        : undefined
    addGraphicElement(payload.src, opts)
  }

  const deleteSelectedGraphic = () => {
    if (!selectedGraphicId) return
    setGraphicElements(prev => prev.filter(g => g.id !== selectedGraphicId))
    setSelectedGraphicId(null)
  }

  // The trash button over "Creating preview": the whole design on this view.
  const deleteVisibleDesign = () => {
    if (!currentPrintAreaId) return
    setTextElements(prev => prev.filter(t => t.printAreaId !== currentPrintAreaId))
    setGraphicElements(prev => prev.filter(g => g.printAreaId !== currentPrintAreaId))
    setSelectedTextId(null)
    setSelectedGraphicId(null)
  }

  // The Shape panels' pick: cut the selected image to the shape (null takes the
  // cut away). As create-omat's custom-shapes source does, a shape of other
  // proportions reshapes the box to them — here about its centre — and "No
  // Shape" leaves the box as it is.
  const applyShapeToSelectedGraphic = (shape: ShapeDef | null) => {
    const id = selectedGraphicId
    if (!id) return
    const node = graphicElementRefs.current[id]
    setGraphicElements(prev =>
      prev.map(g => {
        if (g.id !== id) return g
        if (!shape) return { ...g, shape: undefined }
        const scale = node
          ? shapeBoxScale(shape, node.offsetWidth, node.offsetHeight)
          : { width: 1, height: 1 }
        const width = g.width * scale.width
        const height = g.height * scale.height
        return {
          ...g,
          shape: shape.id,
          width,
          height,
          x: g.x + (g.width - width) / 2,
          y: g.y + (g.height - height) / 2,
        }
      })
    )
  }

  // The Image Colors panel: swap one of the selected image's artwork colours,
  // or take every swap off again (create-omat's changeDesignColor and
  // changeDesignToOriginalColors).
  const changeSelectedGraphicColor = (from: string, to: string) => {
    const id = selectedGraphicId
    if (!id) return
    setGraphicElements(prev =>
      prev.map(g => (g.id === id ? { ...g, recolors: withRecolor(g.recolors, from, to) } : g))
    )
  }
  const resetSelectedGraphicColors = () => {
    const id = selectedGraphicId
    if (!id) return
    setGraphicElements(prev => prev.map(g => (g.id === id ? { ...g, recolors: [] } : g)))
  }

  // The Effects panels' pick: the effect at its default slider values (null
  // takes it off). Picking the image's current effect again keeps its values.
  const applyEffectToSelectedGraphic = (effect: EffectDef | null) => {
    const id = selectedGraphicId
    if (!id) return
    setGraphicElements(prev =>
      prev.map(g => {
        if (g.id !== id) return g
        if (!effect) return { ...g, effect: undefined }
        if (g.effect?.id === effect.id) return g
        return { ...g, effect: { id: effect.id, values: defaultEffectValues(effect) } }
      })
    )
  }

  // One of the effect's sliders moved.
  const changeSelectedGraphicEffectValue = (key: string, value: number) => {
    const id = selectedGraphicId
    if (!id) return
    setGraphicElements(prev =>
      prev.map(g =>
        g.id === id && g.effect
          ? { ...g, effect: { ...g.effect, values: { ...g.effect.values, [key]: value } } }
          : g
      )
    )
  }

  // The editor bar's Shape / Effects: on desktop it toggles that drawer (an
  // open add panel gives way, the drawer taking the left edge); on mobile it
  // opens the "Edit image" sheet on that tab.
  const toggleImagePanel = (panel: ImagePanel) => {
    const next = isDlgMobile || imagePanel !== panel ? panel : null
    if (next && !isDlgMobile) setActivePanel(null)
    setImagePanel(next)
  }

  const flipSelectedGraphic = (axis: FlipAxis) => {
    const id = selectedGraphicId
    if (!id) return
    setGraphicElements(prev => prev.map(g => (g.id === id ? toggleFlip(g, axis) : g)))
  }

  const duplicateSelectedGraphic = () => {
    if (!selectedGraphicId) return
    const src = graphicElements.find(g => g.id === selectedGraphicId)
    if (!src) return
    const newId = uid("graphic")
    setGraphicElements(prev => [
      ...prev,
      {
        ...src,
        id: newId,
        x: Math.max(0, Math.min(100 - src.width, src.x + 5)),
        y: Math.max(0, Math.min(100 - src.height, src.y + 5)),
        z: nextZ(),
      },
    ])
    setSelectedGraphicId(newId)
  }

  // The pointerup handler is bound once at mount, so it reads the live elements
  // through this mirror rather than a stale closure.
  const graphicElementsRef = useRef<GraphicElement[]>([])
  useEffect(() => {
    graphicElementsRef.current = graphicElements
  }, [graphicElements])
  const textElementsRef = useRef<TextElement[]>([])
  useEffect(() => {
    textElementsRef.current = textElements
  }, [textElements])

  // Port of create-omat's print-area restriction (PrintAreaRestriction.ts →
  // fitBlockToRect, hard boundary): once an edit completes, anything whose
  // rotated screen bbox exceeds the print area is scaled down to fit, then the
  // bbox is clamped fully back inside. create-omat runs this on every history
  // update; here it runs on drag/resize/rotate release. Returns the corrected
  // model geometry, or null when the element already sits fully inside.
  const computePrintAreaFit = (kind: "text" | "graphic", id: string) => {
    const node = (kind === "graphic" ? graphicElementRefs : textElementRefs).current[id]
    const pa = printAreaBoxRef.current
    if (!node || !pa) return null
    const paRect = pa.getBoundingClientRect()
    if (paRect.width <= 0 || paRect.height <= 0) return null
    // The rotated on-screen bbox — the same thing create-omat measures via
    // getGlobalBoundingBox*.
    const rect = node.getBoundingClientRect()
    // Step 1 — scale down if the bbox exceeds the print area.
    const s = Math.min(1, paRect.width / rect.width, paRect.height / rect.height)
    // Post-scale bbox, scaled about the element centre.
    const bw = rect.width * s
    const bh = rect.height * s
    const cx = rect.left + rect.width / 2 - paRect.left
    const cy = rect.top + rect.height / 2 - paRect.top
    // Step 2 — clamp the bbox inside the area.
    const bx = Math.max(0, Math.min(paRect.width - bw, cx - bw / 2))
    const by = Math.max(0, Math.min(paRect.height - bh, cy - bh / 2))
    if (s === 1 && Math.abs(bx - (cx - bw / 2)) < 0.5 && Math.abs(by - (cy - bh / 2)) < 0.5) {
      return null
    }
    // Move the model by the SAME delta the box needs, rather than deriving the
    // model position from the box. The two are not interchangeable: curved text
    // is offset from its own box by anchorDX/anchorDY (which is what pins the
    // path while the box tracks the glyphs), so reading a position off the box
    // would drop it by that much and leave the element outside the area it was
    // meant to be pulled into. A delta is immune to any such constant offset,
    // and stays exact for rotated elements, whose box is wider than they are.
    const el =
      kind === "graphic"
        ? graphicElementsRef.current.find(g => g.id === id)
        : textElementsRef.current.find(t => t.id === id)
    if (!el) return null
    return {
      s,
      xPct: el.x + ((bx - (cx - bw / 2)) / paRect.width) * 100,
      yPct: el.y + ((by - (cy - bh / 2)) / paRect.height) * 100,
      // What was measured, so a repeat pass can tell whether the DOM has caught
      // up with the correction the previous one wrote — see fitElementAfterRelease.
      measured: { w: rect.width, h: rect.height, x: rect.left, y: rect.top },
    }
  }

  // Clip an element's CONTENT to the print area, so whatever hangs outside the
  // frame is invisible (create-omat masks designs to the print-area page the
  // same way). Only the content is clipped — the selection chrome (handles,
  // notice) stays unclipped. The polygon is the print-area rect expressed in
  // the element's local space; content sits inside the rotated element div, so
  // for rotated elements the corners are rotated by -θ about the element's
  // centre (centre needs the element's layout size, read from its node — on
  // the very first paint the node isn't there yet and the unrotated rect is a
  // fine stand-in).
  const contentClipPath = (
    kind: "text" | "graphic",
    el: {
      id: string
      x: number
      y: number
      rotation?: number
      textPath?: string | null
      content?: string
      fontSize?: number
      fontFamily?: string
    }
  ): string | undefined => {
    const pa = printAreaBoxRef.current
    if (!pa) return undefined
    const paW = pa.offsetWidth
    const paH = pa.offsetHeight
    if (paW <= 0 || paH <= 0) return undefined
    let ex = (el.x / 100) * paW
    let ey = (el.y / 100) * paH
    // A curved text's box renders shifted from its stored x/y by the path
    // anchor (curvedLayout's anchorDX/DY — what pins the path while the box
    // tracks the glyphs). The clip polygon lives in the BOX's space, so it has
    // to shift with it: computed from x/y alone it cuts a window offset by the
    // anchor — visibly slicing the guide, and on the bottom arch (anchor ≈ the
    // circle's whole height) missing the glyphs entirely.
    if (kind === "text" && el.textPath && el.content != null && el.fontSize && el.fontFamily) {
      const l = curvedLayout(el.content, el.textPath, el.fontSize * zoom, el.fontFamily)
      if (l) {
        ex += l.anchorDX
        ey += l.anchorDY
      }
    }
    let corners: [number, number][] = [
      [-ex, -ey],
      [paW - ex, -ey],
      [paW - ex, paH - ey],
      [-ex, paH - ey],
    ]
    const rotation = el.rotation ?? 0
    if (rotation) {
      const node = (kind === "graphic" ? graphicElementRefs : textElementRefs).current[el.id]
      if (node) {
        const cx = node.offsetWidth / 2
        const cy = node.offsetHeight / 2
        const th = (-rotation * Math.PI) / 180
        const cos = Math.cos(th)
        const sin = Math.sin(th)
        corners = corners.map(([px, py]) => {
          const dx = px - cx
          const dy = py - cy
          return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos]
        })
      }
    }
    return `polygon(${corners.map(([px, py]) => `${px.toFixed(1)}px ${py.toFixed(1)}px`).join(", ")})`
  }

  // Drag/rotate release (and text resize release): fit back into the area.
  // create-omat's fitBlockToRect scales the block, AWAITS A FRAME, re-reads the
  // visual bbox and only then repositions — because the size a block actually
  // ends up is not the size the scale predicted. The same is true here: the
  // font size is rounded and floored at MIN_TEXT_FONT_SIZE, a curved text's box
  // is not a linear function of it, and glyph metrics do not scale perfectly.
  // Positioning from the predicted box is what left an over-sized text hanging
  // outside after it had supposedly been pushed back in.
  //
  // So this re-measures and goes again until nothing moves (computePrintAreaFit
  // returns null once the element is inside), capped so a pathological case
  // cannot loop.
  const FIT_PASSES = 6
  type FitMeasure = { w: number; h: number; x: number; y: number }
  const fitElementAfterRelease = (
    kind: "text" | "graphic",
    id: string,
    pass = 0,
    // The box the previous pass acted on.
    last?: FitMeasure
  ) => {
    const fit = computePrintAreaFit(kind, id)
    if (!fit) return
    // A pass may run before the browser has laid out what the last one wrote —
    // React's commit and the frame boundary are not ordered against each other.
    // Applying the scale again then multiplies it: a run needing 0.13 got
    // 0.13² and came back a fifth of the size it should be. An unchanged box
    // means the correction has not landed yet, so wait another frame rather
    // than correct a second time for the same overflow.
    const stale =
      !!last &&
      Math.abs(fit.measured.w - last.w) < 0.5 &&
      Math.abs(fit.measured.h - last.h) < 0.5 &&
      Math.abs(fit.measured.x - last.x) < 0.5 &&
      Math.abs(fit.measured.y - last.y) < 0.5
    if (pass < FIT_PASSES) {
      requestAnimationFrame(() =>
        fitElementAfterRelease(kind, id, pass + 1, stale ? last : fit.measured)
      )
    }
    if (stale) return
    if (kind === "graphic") {
      setGraphicElements(prev =>
        prev.map(g =>
          g.id === id
            ? { ...g, x: fit.xPct, y: fit.yPct, width: g.width * fit.s, height: g.height * fit.s }
            : g
        )
      )
    } else {
      setTextElements(prev =>
        prev.map(t =>
          t.id === id
            ? {
                ...t,
                x: fit.xPct,
                y: fit.yPct,
                fontSize: Math.max(MIN_TEXT_FONT_SIZE, t.fontSize * fit.s),
              }
            : t
        )
      )
    }
  }

  // Graphic resize release: print-area fit first, then the AI print-quality cap
  // on the fitted geometry, committed as one update so neither acts on stale
  // values from the other.
  // Writes a corner resize at `sizeScale` (relative to the drag start): scaled
  // uniformly about the pinned (rotated) anchor corner, preserving aspect
  // ratio. Text drives off font size; graphics scale directly.
  const applyResizeScale = (rs: NonNullable<typeof resizeStateRef.current>, sizeScale: number) => {
    const newWidthPct = rs.initialWidthPct * sizeScale
    const newHeightPct = rs.initialHeightPct * sizeScale
    // New centre in screen px: keep the rotated anchor corner fixed while
    // its offset from the centre scales with the box.
    const cos = Math.cos(rs.theta)
    const sin = Math.sin(rs.theta)
    const offX = rs.anchorOffX * sizeScale
    const offY = rs.anchorOffY * sizeScale
    const centerX = rs.anchorScreenX - (offX * cos - offY * sin)
    const centerY = rs.anchorScreenY - (offX * sin + offY * cos)
    // Unrotated top-left px → print-area %. CSS positions the unrotated box
    // via left/top and then rotates it about its centre.
    const topLeftX = centerX - (rs.w0 * sizeScale) / 2
    const topLeftY = centerY - (rs.h0 * sizeScale) / 2
    // Model position = box corner minus the path anchor (zero for
    // straight text and graphics), which scales with the font.
    const newX = ((topLeftX - rs.pathAnchorX0 * sizeScale - rs.paLeft) / rs.paWidth) * 100
    const newY = ((topLeftY - rs.pathAnchorY0 * sizeScale - rs.paTop) / rs.paHeight) * 100
    if (rs.kind === "graphic") {
      setGraphicElements(prev =>
        prev.map(g =>
          g.id === rs.id
            ? { ...g, width: newWidthPct, height: newHeightPct, x: newX, y: newY }
            : g
        )
      )
    } else {
      const fontSize = rs.initialFontSize * sizeScale
      setTextElements(prev =>
        prev.map(t => (t.id === rs.id ? { ...t, fontSize, x: newX, y: newY } : t))
      )
    }
  }

  const settleGraphicResize = (id: string) => {
    const el = graphicElementsRef.current.find(g => g.id === id)
    if (!el) return
    const fit = computePrintAreaFit("graphic", id)
    let { x, y, width, height } = el
    if (fit) {
      x = fit.xPct
      y = fit.yPct
      width *= fit.s
      height *= fit.s
    }
    // Both dimensions are % of the print area, so their product is the fraction
    // of it the object covers.
    const fraction = (width / 100) * (height / 100)
    let capped = false
    if (el.isAi && fraction > AI_MAX_PRINT_AREA_FRACTION) {
      const scale = Math.sqrt(AI_MAX_PRINT_AREA_FRACTION / fraction)
      // Shrink about the centre so the object stays where it was released.
      x += (width - width * scale) / 2
      y += (height - height * scale) / 2
      width *= scale
      height *= scale
      capped = true
    }
    if (!fit && !capped) return
    setGraphicElements(prev =>
      prev.map(g => (g.id === id ? { ...g, x, y, width, height } : g))
    )
    if (capped) setAiSizeCappedId(id)
  }

  // The max-size notice is transient — it explains the snap-back, then leaves.
  useEffect(() => {
    if (!aiSizeCappedId) return
    const timer = setTimeout(() => setAiSizeCappedId(null), 3000)
    return () => clearTimeout(timer)
  }, [aiSizeCappedId])
  // The embroidery one lasts through the resize or move, then
  // EMBROIDERY_MAX_SIZE_LINGER_MS past its release.
  useEffect(() => {
    if (
      !embroideryMaxSizeId ||
      resizingElId === embroideryMaxSizeId ||
      draggingElId === embroideryMaxSizeId
    ) {
      return
    }
    const timer = setTimeout(() => setEmbroideryMaxSizeId(null), EMBROIDERY_MAX_SIZE_LINGER_MS)
    return () => clearTimeout(timer)
  }, [embroideryMaxSizeId, resizingElId, draggingElId])
  // The frames stay blue with the notice until it has fully popped out
  // (EmbroideryMaxSizeBadge's 150ms exit), then ease to their status colour.
  const [embroideryMaxSizeTone, setEmbroideryMaxSizeTone] = useState(false)
  useEffect(() => {
    if (embroideryMaxSizeId) {
      setEmbroideryMaxSizeTone(true)
      return
    }
    const timer = setTimeout(() => setEmbroideryMaxSizeTone(false), EMBROIDERY_MAX_SIZE_EXIT_MS)
    return () => clearTimeout(timer)
  }, [embroideryMaxSizeId])

  // Backspace / Delete removes the selected text — only when not actively typing
  // and not inside any input/contenteditable element.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((!selectedTextId && !selectedGraphicId) || editingTextId) return
      if (e.key !== "Backspace" && e.key !== "Delete") return
      const target = e.target as HTMLElement | null
      if (target) {
        const tag = target.tagName
        if (tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable) return
      }
      e.preventDefault()
      if (selectedGraphicId) deleteSelectedGraphic()
      else deleteSelectedText()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [selectedTextId, selectedGraphicId, editingTextId])

  // Deselect text on clicks anywhere outside the text element / editor bar / color panel.
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      // Read once and cleared, so it only ever covers its own click.
      const passedThrough = passThroughClickRef.current
      passThroughClickRef.current = false
      // A drag / resize / pan just ended — ignore the click it produced.
      if (suppressClickRef.current) return
      if (selectionLockedRef.current) return
      const target = e.target as HTMLElement | null
      if (!target) return
      // The click swapped out what it landed on (the mobile image colours
      // strip opening its picker): with the node gone, there is no telling
      // where it was, so it is not read as a tap outside.
      if (!target.isConnected) return
      if (passedThrough) {
        // Falls through to the deselect below.
      } else if (
        target.closest("[data-text-element]") ||
        target.closest("[data-graphic-element]") ||
        target.closest("[data-editor-bar]") ||
        target.closest("[data-text-color-panel]") ||
        target.closest("[data-font-panel]") ||
        target.closest("[data-shape-panel]") ||
        target.closest("[data-effects-panel]") ||
        target.closest("[data-image-colors-panel]") ||
        target.closest("[data-text-path-panel]") ||
        // Any bottom sheet. The mobile edit sheet is portalled to <body>, so
        // without this every tap on one of its tabs read as a click outside
        // the selection: the text got deselected and the sheet closed under
        // the finger the moment you tried to switch panel.
        target.closest("[data-vaul-drawer]") ||
        // Same reason as the sheet: the mobile editor bar floats over the
        // canvas, so a tap on it must not read as a tap away from the text.
        target.closest("[data-mobile-editor-bar]") ||
        // The print technique switcher beside the dock's Done, and its menu
        // (portalled): it shows only while something is selected.
        target.closest("[data-mobile-technique-switcher]") ||
        // The phone's selection handles, drawn outside the canvas (gizmoBox).
        target.closest("[data-selection-gizmo]") ||
        // The thin-line warning (its "See solutions" included) and the popover
        // it opens (portalled to <body>, its backdrop included): reading it,
        // or closing it, leaves the selection as it was.
        target.closest("[data-thin-line-help]") ||
        target.closest("[data-thin-line-help-layer]")
      ) {
        return
      }
      setSelectedTextId(null)
      setSelectedGraphicId(null)
      // We suppress blur on canvas press (to distinguish tap vs drag), so exit
      // editing here on a genuine outside tap.
      setEditingTextId(null)
      setTextColorPanelOpen(false)
      setFontPanelOpen(false)
      setCurvePanelOpen(false)
    }
    document.addEventListener("click", onDocClick)
    return () => document.removeEventListener("click", onDocClick)
  }, [])

  // Product switch: carry placed designs over instead of wiping them — the
  // create-omat behaviour (SceneContext keeps the engine scene and reparents
  // print-area children into the new product's areas). Matching is by VIEW id,
  // which Spreadshirt keeps stable across product types (1=Front, 2=Back…);
  // elements on views the new product lacks are dropped, like create-omat
  // destroying the orphaned print-area block with its children. The print
  // technique is intentionally NOT reset either — standard print is the
  // default, and the user's technique choice persists across products.
  const carrySourceViewsRef = useRef<({ productId: string } & CarrySource) | null>(null)
  useEffect(() => {
    const prev = carrySourceViewsRef.current
    carrySourceViewsRef.current = productData
      ? {
          productId: productData.id,
          views: productData.views,
          printAreas: productData.printAreas,
        }
      : null
    // Selection/edit state never survives the switch (ids may be dropped).
    setEditingTextId(null)
    setSelectedGraphicId(null)
    setSelectedTextId(null)
    setPrintTechniqueOpen(false)
    if (!productData) {
      setTextElements([])
      setGraphicElements([])
      return
    }
    // First load, or a re-derive of the same product (e.g. catalogue refresh):
    // nothing to remap.
    if (!prev || prev.productId === productData.id) return
    const carryMap = buildCarryMap(prev, productData)
    setGraphicElements(els =>
      els.flatMap(el => {
        const target = carryMap.get(el.printAreaId)
        if (!target) return []
        return [{ ...el, printAreaId: target.printAreaId, ...carryBox(el, target) }]
      })
    )
    setTextElements(els =>
      els.flatMap(el => {
        const target = carryMap.get(el.printAreaId)
        if (!target) return []
        return [{ ...el, printAreaId: target.printAreaId, ...carryTextPoint(el, target) }]
      })
    )
  }, [productData])

  // Kept across a refresh, until the user removes it (lib/canvas-persist), as
  // create-omat's localStorage autosave: what's on the print areas, the product
  // and its colour, the view (front, back…), and the print technique. A ?product= deep link starts
  // fresh instead. The elements land once the saved product is the one
  // loaded, after the carry above, so a switch from the default can't remap
  // them; saving starts only after that, so the empty first render can't wipe
  // what was kept.
  const canvasSnapshot = csMode ? "canvas-cs" : "canvas"
  type SavedCanvas = {
    product: { id: string; appearanceId?: string }
    technique: "standard" | "embroidery"
    viewId?: string
    texts: TextElement[]
    graphics: GraphicElement[]
  }
  const [pendingCanvas, setPendingCanvas] = useState<SavedCanvas | null>(null)
  // The saved view, for the colour/view reset below to take instead of the
  // product's default; it may run in the same commit, after this one.
  const restoredViewRef = useRef<string | null>(null)
  const [canvasRestored, setCanvasRestored] = useState(false)
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("product")) {
      setCanvasRestored(true)
      return
    }
    loadSnapshot<SavedCanvas>(canvasSnapshot).then(async saved => {
      if (!saved) return setCanvasRestored(true)
      const graphics = await Promise.all(
        saved.graphics.map(async g => {
          const src = await fromSavedSrc(g.src)
          return src ? { ...g, src } : null
        })
      )
      const restored = { ...saved, graphics: graphics.filter(g => g !== null) }
      setSelectedProduct({ ...restored.product, src: "", name: "", appearanceId: restored.product.appearanceId ?? "" })
      setPrintTechnique(restored.technique)
      if (restored.texts.length || restored.graphics.length) setWelcomeOpen(false)
      setPendingCanvas(restored)
    })
  }, [])
  useEffect(() => {
    if (!pendingCanvas || productData?.id !== pendingCanvas.product.id) return
    setTextElements(pendingCanvas.texts)
    setGraphicElements(pendingCanvas.graphics)
    const view = pendingCanvas.viewId
    if (view && productData.views.some(v => v.id === view)) {
      restoredViewRef.current = view
      setActiveViewId(view)
      // Only for this restore: a later product switch takes its default view.
      setTimeout(() => (restoredViewRef.current = null))
    }
    zCounterRef.current = Math.max(
      zCounterRef.current,
      ...pendingCanvas.texts.map(t => t.z),
      ...pendingCanvas.graphics.map(g => g.z)
    )
    setPendingCanvas(null)
    setCanvasRestored(true)
  }, [productData, pendingCanvas])
  useEffect(() => {
    if (!canvasRestored || !productData) return
    const timer = setTimeout(async () => {
      const graphics = await Promise.all(
        graphicElements.map(async g => ({ ...g, src: await toSavedSrc(g.src) }))
      )
      const saved: SavedCanvas = {
        product: { id: productData.id, appearanceId: productData.appearances[activeColorIndex]?.id },
        technique: printTechnique,
        viewId: activeViewId,
        texts: textElements,
        graphics,
      }
      saveSnapshot(canvasSnapshot, saved, graphics.map(g => g.src))
    }, CANVAS_SAVE_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [
    canvasRestored,
    productData,
    activeColorIndex,
    activeViewId,
    printTechnique,
    textElements,
    graphicElements,
  ])

  // Document-level mousemove/up so dragging and resizing keep working when cursor leaves the element.
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const rot = rotateStateRef.current
      if (rot) {
        setIsManipulating(true)
        const angle = (Math.atan2(e.clientY - rot.cy, e.clientX - rot.cx) * 180) / Math.PI
        let next = rot.startRotation + (angle - rot.startAngle)
        // Snap to 0/90/180/270 (and normalise to -180..180) for easy alignment.
        // A wide window makes vertical/horizontal lock in sharply.
        next = ((next % 360) + 360) % 360
        for (const snap of [0, 90, 180, 270, 360]) {
          if (Math.abs(next - snap) <= ROTATE_SNAP_DEG) next = snap % 360
        }
        if (next > 180) next -= 360
        const rotation = Math.round(next)
        if (rot.kind === "graphic") {
          setGraphicElements(prev =>
            prev.map(g => (g.id === rot.id ? { ...g, rotation } : g))
          )
        } else {
          setTextElements(prev => prev.map(t => (t.id === rot.id ? { ...t, rotation } : t)))
        }
        return
      }
      const rs = resizeStateRef.current
      if (rs) {
        setIsManipulating(true)
        setResizingElId(rs.id)
        if (rs.initialDist > 0) {
          // How far the pointer has come along the line from the pinned corner
          // through the grabbed one — not its straight distance, which grows
          // again once the pointer passes the pinned corner and would enlarge
          // the object back up. Projected, past that corner it only shrinks
          // (to the minimum), as create-omat's (imgly's) corner handles do.
          const newDist = Math.max(
            0,
            (e.clientX - rs.anchorScreenX) * rs.dirX + (e.clientY - rs.anchorScreenY) * rs.dirY
          )
          // Embroidery: within HOOP_SNAP_PX of the hoop-frame size, the
          // dragged corner snaps onto it.
          const snapsToHoop =
            rs.hoopScale !== null &&
            Math.abs(newDist - rs.initialDist * rs.hoopScale) <= HOOP_SNAP_PX
          const rawScale = snapsToHoop ? rs.hoopScale! : newDist / rs.initialDist
          // Text drives off font size; graphics scale directly. Embroidery's
          // minimum size (minScale) is not enforced here: like create-omat's
          // minimum text size, the drag may go below it and release lifts the
          // object back up.
          const unclampedScale =
            rs.kind === "graphic"
              ? Math.max(
                  (rs.minScale > 0 ? MIN_GRAPHIC_WIDTH_PCT_EMBROIDERY : MIN_GRAPHIC_WIDTH_PCT) /
                    rs.initialWidthPct,
                  rawScale
                )
              : Math.max(MIN_TEXT_FONT_SIZE, rs.initialFontSize * rawScale) /
                rs.initialFontSize
          // No maximum: growing past the hoop frame is allowed, and the hoop
          // guide and the too-large warning say what that means. A design's own
          // minimum (hardMinScale) does hold during the drag — below it its
          // lines would be too thin to stitch.
          let sizeScale = unclampedScale
          if (rs.hardMinScale !== null) {
            sizeScale = Math.max(sizeScale, rs.hardMinScale)
            const atMin = unclampedScale <= rs.hardMinScale
            // Running into it, the object gives a little — past it and back —
            // so the stop reads as a wall, not a glitch.
            if (atMin && !rs.atMin) {
              ;(rs.kind === "graphic" ? graphicElementRefs : textElementRefs).current[
                rs.id
              ]?.animate(
                [{ scale: "1" }, { scale: String(EMBROIDERY_MIN_BOUNCE_SCALE) }, { scale: "1" }],
                { duration: EMBROIDERY_MIN_BOUNCE_MS, easing: "ease-out" }
              )
            }
            rs.atMin = atMin
            // The notice shows while the drag pushes past the minimum, and goes
            // the moment it comes back within.
            setEmbroideryMaxSizeId(atMin ? rs.id : null)
          }
          rs.lastSizeScale = sizeScale
          setResizeHoopGuide(
            rs.hoopScale !== null
              ? { id: rs.id, corner: rs.corner, ratio: rs.hoopScale / sizeScale }
              : null
          )
          applyResizeScale(rs, sizeScale)
        }
        return
      }
      const ds = dragStateRef.current
      if (!ds) return
      const pa = printAreaBoxRef.current
      if (!pa) return
      const paRect = pa.getBoundingClientRect()
      const dx = e.clientX - ds.startX
      const dy = e.clientY - ds.startY
      // Touch slop: finger-down jitters a few px, which would nudge the element
      // on what the user meant as a tap. Ignore touch movement under 8px, then
      // re-base the drag start so the element doesn't jump when the drag takes.
      // Mouse keeps the existing feel (moves from the first pixel).
      if ((e as PointerEvent).pointerType === "touch" && !ds.moved) {
        if (Math.hypot(dx, dy) < 8) return
        ds.startX = e.clientX
        ds.startY = e.clientY
        ds.moved = true
        setIsManipulating(true)
        setDraggingElId(ds.id)
        return
      }
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        ds.moved = true
        setIsManipulating(true)
        setDraggingElId(ds.id)
      }
      const newXPct = ds.elX + (dx / paRect.width) * 100
      const newYPct = ds.elY + (dy / paRect.height) * 100
      const SNAP_THRESHOLD_PX = 8
      const draggedNode = (
        ds.kind === "graphic" ? graphicElementRefs : textElementRefs
      ).current[ds.id]
      // offsetWidth/Height are layout px (transforms don't affect them) while
      // paRect is screen px — scale the former by the canvas' visual scale so
      // the ratio is correct while the mobile pinch-zoom transform is applied.
      const vs = canvasScaleRef.current
      const unrotWPct = draggedNode ? ((draggedNode.offsetWidth * vs) / paRect.width) * 100 : 0
      const unrotHPct = draggedNode ? ((draggedNode.offsetHeight * vs) / paRect.height) * 100 : 0
      // No clamp while dragging — like create-omat, the element follows the
      // pointer freely (even outside the print area) and the release handler
      // fits it back inside (fitElementAfterRelease).

      // Visual centre, not model centre: a curved text's box renders shifted
      // from its stored x/y by the path anchor, so snapping on the model would
      // light a guide while the glyphs sit an anchor's width away from it.
      let anchorXpct = 0
      let anchorYpct = 0
      if (ds.kind === "text") {
        const tEl = textElementsRef.current.find(t => t.id === ds.id)
        if (tEl?.textPath) {
          const l = curvedLayout(
            tEl.content,
            tEl.textPath,
            tEl.fontSize * zoomRef.current,
            tEl.fontFamily
          )
          if (l) {
            anchorXpct = ((l.anchorDX * vs) / paRect.width) * 100
            anchorYpct = ((l.anchorDY * vs) / paRect.height) * 100
          }
        }
      }
      let centerXpct = newXPct + anchorXpct + unrotWPct / 2
      let centerYpct = newYPct + anchorYpct + unrotHPct / 2

      // Alignment targets: the print-area centre plus every other element's
      // visual centre, measured off its rendered box — which makes rotation and
      // curve anchors free, since a bounding rect's centre is the true centre
      // for both. Nearest target inside the threshold wins its axis, and the
      // guide line is drawn through it.
      const targetsX: number[] = [50]
      const targetsY: number[] = [50]
      for (const [otherId, node] of [
        ...Object.entries(textElementRefs.current),
        ...Object.entries(graphicElementRefs.current),
      ]) {
        if (otherId === ds.id || !node) continue
        const r = node.getBoundingClientRect()
        if (!r.width && !r.height) continue
        targetsX.push(((r.left + r.width / 2 - paRect.left) / paRect.width) * 100)
        targetsY.push(((r.top + r.height / 2 - paRect.top) / paRect.height) * 100)
      }
      const snapVThresholdPct = (SNAP_THRESHOLD_PX / paRect.width) * 100
      const snapHThresholdPct = (SNAP_THRESHOLD_PX / paRect.height) * 100
      const nearest = (value: number, targets: number[], limit: number) => {
        let best: number | null = null
        let bestD = limit
        for (const t of targets) {
          const d = Math.abs(value - t)
          if (d < bestD) {
            bestD = d
            best = t
          }
        }
        return best
      }
      const snapV = nearest(centerXpct, targetsX, snapVThresholdPct)
      const snapH = nearest(centerYpct, targetsY, snapHThresholdPct)
      setSnapGuides(prev =>
        prev.h === snapH && prev.v === snapV ? prev : { h: snapH, v: snapV }
      )
      if (snapV !== null) centerXpct = snapV
      if (snapH !== null) centerYpct = snapH
      const snappedX = centerXpct - anchorXpct - unrotWPct / 2
      const snappedY = centerYpct - anchorYpct - unrotHPct / 2
      if (ds.kind === "graphic") {
        setGraphicElements(prev =>
          prev.map(g => (g.id === ds.id ? { ...g, x: snappedX, y: snappedY } : g))
        )
      } else {
        setTextElements(prev =>
          prev.map(t => (t.id === ds.id ? { ...t, x: snappedX, y: snappedY } : t))
        )
      }
    }
    const onUp = () => {
      setIsManipulating(false)
      setDraggingElId(null)
      setResizingElId(null)
      setResizeHoopGuide(null)
      if (rotateStateRef.current) {
        const rot = rotateStateRef.current
        rotateStateRef.current = null
        // Rotation changes the footprint — the rotated bbox may now poke out.
        fitElementAfterRelease(rot.kind, rot.id)
        setEmbroiderySettling(true)
        suppressNextClick() // don't let the release click deselect the object
        return
      }
      if (resizeStateRef.current) {
        const rs = resizeStateRef.current
        resizeStateRef.current = null
        // Embroidery: released below the minimum stitchable size, the object
        // jumps back up to it, about the same pinned corner.
        const liftedToMin = rs.lastSizeScale < rs.minScale
        if (liftedToMin) {
          rs.lastSizeScale = rs.minScale
          applyResizeScale(rs, rs.minScale)
        }
        // Keep the live fit verdict past release (see resizeFitAfterRelease).
        if (rs.hoopScale !== null) {
          const fits = rs.hoopScale / rs.lastSizeScale >= 1 - HOOP_RESIZE_FIT_TOLERANCE
          setResizeFitAfterRelease(fits)
        }
        // Release is the moment the element fits back into the print area (and
        // an over-sized AI graphic snaps back to its print-quality cap). Both
        // measure the rendered object, so after a lift to the minimum they wait
        // two frames for it to be laid out at that size.
        const settle = () => {
          if (rs.kind === "graphic") settleGraphicResize(rs.id)
          else fitElementAfterRelease("text", rs.id)
        }
        if (liftedToMin) requestAnimationFrame(() => requestAnimationFrame(settle))
        else settle()
        // Resize changed the design — wait for the flatten before revealing.
        setEmbroiderySettling(true)
        suppressNextClick() // don't let the release click deselect the object
        return
      }
      const ds = dragStateRef.current
      if (!ds) return
      // A move happened — wait for the flatten to settle the position so the
      // stitched render reappears at the final spot without jumping.
      if (ds.moved) {
        // Dragging is unclamped, so the release is what brings an element that
        // left the print area back inside — same as create-omat.
        fitElementAfterRelease(ds.kind, ds.id)
        setEmbroiderySettling(true)
        suppressNextClick() // don't let the release click deselect the object
      }
      // Always select on mouseup so a drag keeps the element as the active
      // selection, and bring the clicked element to the front.
      if (ds.kind === "graphic") {
        setSelectedGraphicId(ds.id)
        setSelectedTextId(null)
        bringGraphicToFront(ds.id)
      } else {
        setSelectedTextId(ds.id)
        setSelectedGraphicId(null)
        bringTextToFront(ds.id)
      }
      setSnapGuides({ h: null, v: null })
      dragStateRef.current = null
    }
    document.addEventListener("pointermove", onMove)
    document.addEventListener("pointerup", onUp)
    document.addEventListener("pointercancel", onUp)
    return () => {
      document.removeEventListener("pointermove", onMove)
      document.removeEventListener("pointerup", onUp)
      document.removeEventListener("pointercancel", onUp)
    }
  }, [])

  const startTextDrag = (e: React.PointerEvent, el: TextElement) => {
    // Free to grab while "Creating preview" runs — the check carries on in the
    // background (a move isn't a change); not while Simplify with AI runs.
    if (simplifying) return
    if (editingTextId === el.id) return
    e.preventDefault()
    dragStateRef.current = {
      kind: "text",
      id: el.id,
      startX: e.clientX,
      startY: e.clientY,
      elX: el.x,
      elY: el.y,
      moved: false,
    }
  }
  // Move a text while it's being edited — grabbing its border. No editing guard,
  // and preventDefault keeps the textarea focused so editing continues.
  const startTextMove = (e: React.PointerEvent, el: TextElement) => {
    if (simplifying) return
    e.preventDefault()
    e.stopPropagation()
    dragStateRef.current = {
      kind: "text",
      id: el.id,
      startX: e.clientX,
      startY: e.clientY,
      elX: el.x,
      elY: el.y,
      moved: false,
    }
  }
  const startGraphicDrag = (e: React.PointerEvent, el: GraphicElement) => {
    if (simplifying) return
    e.preventDefault()
    dragStateRef.current = {
      kind: "graphic",
      id: el.id,
      startX: e.clientX,
      startY: e.clientY,
      elX: el.x,
      elY: el.y,
      moved: false,
    }
  }

  // create-omat (img.ly) picks by pixel: a press on a design's transparent
  // part goes to whatever lies under it. The top design or text whose visible
  // pixels (text: box) are under the pointer, or null on empty canvas.
  const canvasElementAt = (clientX: number, clientY: number) => {
    const stack = [
      ...visibleGraphicElements.map(el => ({ kind: "graphic" as const, el })),
      ...visibleTextElements.map(el => ({ kind: "text" as const, el })),
    ].sort((a, b) => b.el.z - a.el.z)
    return (
      stack.find(item => {
        if (item.kind === "graphic") {
          const node = graphicElementRefs.current[item.el.id]
          return !!node && isOpaqueAt(node, item.el, clientX, clientY)
        }
        const node = textElementRefs.current[item.el.id]
        return !!node && isInBoxAt(node, item.el.rotation ?? 0, clientX, clientY)
      }) ?? null
    )
  }
  // Selected or not: a press on the top design's empty pixels reaches the one
  // under it. Its handles (own targets) are never passed through.
  const graphicPassesThrough = (e: React.PointerEvent, el: GraphicElement) =>
    e.target === e.currentTarget &&
    !isOpaqueAt(e.currentTarget as HTMLElement, el, e.clientX, e.clientY)
  const handleGraphicPointerDown = (e: React.PointerEvent, el: GraphicElement) => {
    if (!graphicPassesThrough(e, el)) {
      startGraphicDrag(e, el)
      return
    }
    const below = canvasElementAt(e.clientX, e.clientY)
    if (below?.kind === "graphic") startGraphicDrag(e, below.el)
    else if (below?.kind === "text") startTextDrag(e, below.el)
    else passThroughClickRef.current = true
  }
  // The cursor shows what a press would do: move, or nothing on bare canvas.
  const handleGraphicPointerMove = (e: React.PointerEvent, el: GraphicElement) => {
    if (e.buttons) return
    const node = e.currentTarget as HTMLElement
    const empty = graphicPassesThrough(e, el) && !canvasElementAt(e.clientX, e.clientY)
    node.style.cursor = empty ? "default" : ""
  }
  // The green hoop guide inside the object being resized (embroidery flow):
  // drawn in the object's own box, so it rotates with it, and sized relative to
  // it — it grows as the object shrinks and meets the frame when they match.
  // An arrow runs from the dragged corner to the guide's matching corner,
  // pointing the way to the hoop-frame size; it goes once the two meet.
  // The object under the hoop guide is blurred so the guide's arrow stays
  // readable over it.
  // Guide and blur only show while the object is larger than the hoop-frame
  // size (guide smaller than it): an object at or under the maximum — snapped
  // onto it included — needs no guide. resizeHoopGuide itself stays live
  // either way — it drives the frame's green/orange verdict (resizeFitsHoop).
  // Only while a corner handle is held — a design measured too large at rest
  // (e.g. just switched to embroidery) shows the warning alone, as everywhere.
  // Not while a design issue's warning is up (thin lines, too complex): the
  // size was judged first and passed, and the design can't be resized then.
  const activeHoopGuide = () => resizeHoopGuide
  const hoopGuideShown = (id: string) => {
    if (thinLineWarning) return false
    const guide = activeHoopGuide()
    return guide?.id === id && guide.ratio < 1 - HOOP_RESIZE_FIT_TOLERANCE
  }
  const hoopGuideBlurs = hoopGuideShown

  // A box (x, y, w, h) — fractions of whatever it's drawn in — scaled by
  // `scale` about the corner opposite `corner`: the striped guide at that
  // size, and an arrow from the box's dragged corner to the guide's matching
  // one. Percent coordinates keep both on the corners at any size; the
  // arrowhead marker is in stroke units, so it never skews. The arrow only
  // shows while the box is too large — never once it fits the frame.
  const hoopGuideShapes = (
    key: string,
    corner: "nw" | "ne" | "sw" | "se",
    box: DesignBbox,
    scale: number,
    layerClass: string,
    layerStyle?: CSSProperties
  ) => {
    const dx = corner.endsWith("e") ? 1 : 0
    const dy = corner.startsWith("s") ? 1 : 0
    // Dragged corner D and the pinned anchor A; the guide's matching corner
    // sits `scale` of the way from A to D.
    const d = { x: box.x + dx * box.w, y: box.y + dy * box.h }
    const a = { x: box.x + (1 - dx) * box.w, y: box.y + (1 - dy) * box.h }
    const g = { x: a.x + scale * (d.x - a.x), y: a.y + scale * (d.y - a.y) }
    // Only while the object is too large (guide smaller than it): it points the
    // way down to the hoop-frame size. An object that already fits needs no
    // direction, so no arrow.
    const showArrow = scale < 1 - HOOP_ARROW_MIN_RATIO_GAP
    const pct = (v: number) => `${v * 100}%`
    return (
      <>
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute ${layerClass} hoop-guide-stripes border border-[#16A34A]`}
          style={{
            ...layerStyle,
            left: pct(Math.min(a.x, g.x)),
            top: pct(Math.min(a.y, g.y)),
            width: pct(Math.abs(g.x - a.x)),
            height: pct(Math.abs(g.y - a.y)),
          }}
        />
        {showArrow && (
          <svg
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 ${layerClass} h-full w-full overflow-visible`}
            style={layerStyle}
          >
            <defs>
              <marker
                id={`hoop-arrow-${key}`}
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M0 0 L10 5 L0 10 z" fill="#15803D" />
              </marker>
            </defs>
            <line
              x1={pct(d.x)}
              y1={pct(d.y)}
              x2={pct(g.x)}
              y2={pct(g.y)}
              stroke="#15803D"
              strokeWidth={2}
              strokeLinecap="round"
              markerEnd={`url(#hoop-arrow-${key})`}
            />
          </svg>
        )}
      </>
    )
  }

  // A lone object's guide, inside its own box (so it rotates with it).
  const renderHoopGuide = (id: string) => {
    const guide = activeHoopGuide()
    if (!guide || !hoopGuideShown(id)) return null
    return hoopGuideShapes(
      id,
      guide.corner,
      { x: 0, y: 0, w: 1, h: 1 },
      guide.ratio,
      "z-20"
    )
  }

  // "Min. size for embroidery" under an object whose resize hit its own
  // minimum, in the rotate/move handles' spot (hidden during the resize; z-40
  // over them once they're back). Mounted for every embroidery object so it
  // can pop in and out. (Print has no size stop: an upload past its sharp size
  // gets the orange "too large" message in the bottom row's place instead.)
  const renderEmbroideryMaxSizeNotice = (id: string) => (
    // pt-5 rather than mt-5, and scaled from the top, as the rotate/move
    // handles: a phone's pinch zoom is undone (--inv-zoom) for the gap and
    // the message alike, so both keep their size on screen.
    <div className="pointer-events-none absolute top-full left-1/2 z-40 origin-top -translate-x-1/2 scale-[var(--inv-zoom,1)] pt-5">
      <EmbroideryMaxSizeBadge show={embroideryMaxSizeId === id} label="Min. size for embroidery" />
    </div>
  )

  const startResize = (
    e: React.PointerEvent,
    el: { id: string; x: number; y: number; fontSize?: number },
    corner: "nw" | "ne" | "sw" | "se",
    kind: "text" | "graphic" = "text"
  ) => {
    e.preventDefault()
    e.stopPropagation()
    const node = (kind === "graphic" ? graphicElementRefs : textElementRefs).current[el.id]
    const pa = printAreaBoxRef.current
    if (!node || !pa) return
    const rect = node.getBoundingClientRect()
    const paRect = pa.getBoundingClientRect()
    // Unrotated on-screen box size. offsetWidth/offsetHeight ignore the CSS
    // rotate transform, so they give the true (axis-aligned) element size;
    // getBoundingClientRect() would return the inflated rotated bbox.
    // Scaled to screen px — see the drag handler's note on canvasScaleRef.
    const w0 = node.offsetWidth * canvasScaleRef.current
    const h0 = node.offsetHeight * canvasScaleRef.current
    // getBoundingClientRect's centre equals the true centre for a rotate about
    // the box centre, so use it to recover the rotated anchor corner.
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const rotation =
      (kind === "graphic"
        ? graphicElements.find(g => g.id === el.id)?.rotation
        : textElements.find(t => t.id === el.id)?.rotation) ?? 0
    const theta = (rotation * Math.PI) / 180
    const cos = Math.cos(theta)
    const sin = Math.sin(theta)
    // Vector centre → anchor corner (the corner opposite the dragged one),
    // in unrotated screen px.
    const anchorOffX = corner.endsWith("e") ? -w0 / 2 : w0 / 2
    const anchorOffY = corner.startsWith("s") ? -h0 / 2 : h0 / 2
    // Same corner, rotated into screen space and pinned there during the drag.
    const anchorScreenX = cx + (anchorOffX * cos - anchorOffY * sin)
    const anchorScreenY = cy + (anchorOffX * sin + anchorOffY * cos)
    const initialDist = Math.hypot(e.clientX - anchorScreenX, e.clientY - anchorScreenY)
    // A graphic's own size, not its laid-out box: offsetWidth/offsetHeight are
    // whole pixels, and starting from them would nudge the aspect ratio on
    // every resize — enough to tip a design sized exactly to the hoop frame
    // over it.
    const modelGraphic =
      kind === "graphic" ? graphicElementsRef.current.find(g => g.id === el.id) : undefined
    const initialWidthPct = modelGraphic?.width ?? (w0 / paRect.width) * 100
    const initialHeightPct = modelGraphic?.height ?? (h0 / paRect.height) * 100
    // Curved text: the box is offset from the stored x/y by the path anchor.
    // Without capturing it, the first move frame writes the box's own corner
    // back as the model position and the element jumps by the anchor.
    let pathAnchorX0 = 0
    let pathAnchorY0 = 0
    if (kind === "text") {
      const full = textElementsRef.current.find(t => t.id === el.id)
      if (full?.textPath) {
        const l = curvedLayout(
          full.content,
          full.textPath,
          full.fontSize * zoom,
          full.fontFamily
        )
        if (l) {
          pathAnchorX0 = l.anchorDX * canvasScaleRef.current
          pathAnchorY0 = l.anchorDY * canvasScaleRef.current
        }
      }
    }
    const lone = visibleTextElements.length + visibleGraphicElements.length === 1
    // The size scale at which this object fills the hoop frame — where its
    // guide sits and its resize snaps. Measured by its ink, as the too-large
    // check is (designBbox), so a graphic's transparent margins don't count;
    // its box if that's unknown. The ink scales with the object about the pinned corner, so the
    // ratio holds.
    const fillScale = (() => {
      if (newElementHoopFrame === null) return null
      const baseW = printAreaPxSize.width / zoom
      const baseH = printAreaPxSize.height / zoom
      const t = kind === "text" ? textElementsRef.current.find(x => x.id === el.id) : undefined
      const g = kind === "graphic" ? graphicElementsRef.current.find(x => x.id === el.id) : undefined
      const ink =
        baseW > 1 && baseH > 1
          ? t
            ? textInkRect(t, baseW, baseH)
            : g
              ? graphicInkRect(g, baseW, baseH)
              : null
          : null
      return ink
        ? embroideryHoopFillScale((ink.r - ink.l) / baseW, (ink.b - ink.t) / baseH, newElementHoopFrame)
        : embroideryHoopFillScale(initialWidthPct / 100, initialHeightPct / 100, newElementHoopFrame)
    })()
    // Print: an upload's sharp size as a scale of its size now — where the
    // green guide sits and the resize snaps, as the hoop frame in embroidery.
    // None when it still prints sharp filling the print area: it can't get
    // past that, so there's nothing to show.
    const printSharpScale = (() => {
      const pixelWidth = modelGraphic?.pixelWidth
      const boundary = productData?.printAreas.find(pa => pa.id === currentPrintAreaId)?.boundary
      if (!pixelWidth || !boundary || effectivePrintTechnique === "embroidery") return null
      if (initialWidthPct <= 0 || initialHeightPct <= 0) return null
      const sharp = printMaxWidthMm(pixelWidth) / ((initialWidthPct / 100) * boundary.width)
      return sharp < Math.min(100 / initialWidthPct, 100 / initialHeightPct) ? sharp : null
    })()
    // The design's own minimum, by its longer side. One already under it
    // can't shrink any further, but may grow.
    const hardMinScale = (() => {
      const minMm = kind === "graphic" ? designMinMm(modelGraphic?.src) : null
      const boundary = productData?.printAreas.find(pa => pa.id === currentPrintAreaId)?.boundary
      if (minMm === null || !boundary || newElementHoopFrame === null) return null
      const longerMm = Math.max(
        (initialWidthPct / 100) * boundary.width,
        (initialHeightPct / 100) * boundary.height
      )
      return longerMm > 0 ? Math.min(1, minMm / longerMm) : null
    })()
    setResizeCorner(corner)
    resizeStateRef.current = {
      kind,
      id: el.id,
      initialFontSize: el.fontSize ?? 0,
      initialDist,
      dirX: initialDist > 0 ? (e.clientX - anchorScreenX) / initialDist : 0,
      dirY: initialDist > 0 ? (e.clientY - anchorScreenY) / initialDist : 0,
      corner,
      initialWidthPct,
      initialHeightPct,
      theta,
      w0,
      h0,
      anchorOffX,
      anchorOffY,
      anchorScreenX,
      anchorScreenY,
      pathAnchorX0,
      pathAnchorY0,
      paLeft: paRect.left,
      paTop: paRect.top,
      paWidth: paRect.width,
      paHeight: paRect.height,
      // ?resize=guide only, and only once the too-large badge has been shown
      // this session — until then the user hasn't met the hoop frame, so
      // neither the guide nor the snap appears.
      // It measures the object's box, as it always has.
      // Lone objects only: with several, the group's frame turns orange or
      // green (liveGroupBox).
      // Without ?resize=guide, every lone object gets it, by its ink: there's
      // no maximum, so the guide shows the hoop-frame size whenever the object
      // grows past it, and the resize snaps onto that size on the way.
      hoopScale:
        printSharpScale !== null
          ? printSharpScale
          : embroideryResizeGuide && embroiderySizeWarned && lone && fillScale !== null
            ? embroideryHoopFillScale(initialWidthPct / 100, initialHeightPct / 100, newElementHoopFrame)
            : !embroideryResizeGuide && lone && fillScale !== null
              ? fillScale
              : null,
      // A group grows freely too; whether it fits is left to its frame and
      // warning (groupTooLarge).
      hardMinScale,
      atMin: false,
      minScale: (() => {
        const boundary = productData?.printAreas.find(pa => pa.id === currentPrintAreaId)?.boundary
        if (effectivePrintTechnique !== "embroidery" || dtf || !boundary) return 0
        return embroideryMinSizeScale(
          (initialWidthPct / 100) * boundary.width,
          (initialHeightPct / 100) * boundary.height
        )
      })(),
      lastSizeScale: 1,
    }
  }
  const [hasMounted, setHasMounted] = useState(false)
  useEffect(() => {
    setHasMounted(true)
  }, [])
  const creatomatRef = useRef<HTMLDivElement>(null)
  const [creatomatContainer, setCreatomatContainer] = useState<HTMLElement | null>(null)
  // The gray canvas area — mobile sheets portal into it so their overlay and
  // panel stay within those bounds (it is `relative` + `overflow-hidden`).
  const canvasSectionRef = useRef<HTMLDivElement>(null)
  const [canvasSectionEl, setCanvasSectionEl] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    setCreatomatContainer(creatomatRef.current)
    setCanvasSectionEl(canvasSectionRef.current)
  }, [])

  // Phone: the selection frame, its corner handles and the rotate/move buttons
  // are drawn outside the pinch transform, like the trash — inside it they were
  // scaled up and back down (--inv-zoom), so they went blurry and changed size
  // while the zoom eased. This is the selected object's unrotated box on
  // screen, in the canvas section's coordinates, followed every frame (pinch,
  // pan, the snap back to fit, drags) and only set when it moves.
  const [gizmoBox, setGizmoBox] = useState<{
    cx: number
    cy: number
    w: number
    h: number
    rot: number
  } | null>(null)
  // Also the graphic up for Simplify review (not selected then): its
  // Before/After and Cancel/Accept are drawn on this box too.
  const reviewGraphicId = simplifyReview?.graphicId ?? null
  const selectedRotationRef = useRef(0)
  selectedRotationRef.current =
    (selectedTextId
      ? textElements.find(t => t.id === selectedTextId)?.rotation
      : graphicElements.find(g => g.id === (selectedGraphicId ?? reviewGraphicId))?.rotation) ??
    0
  useLayoutEffect(() => {
    const id = selectedTextId ?? selectedGraphicId ?? reviewGraphicId
    if (!isDlgMobile || !id) {
      setGizmoBox(null)
      return
    }
    let raf = 0
    let last = ""
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const node = (selectedTextId ? textElementRefs : graphicElementRefs).current[id]
      const section = canvasSectionRef.current
      if (!node?.isConnected || !section) {
        if (last) setGizmoBox(null)
        last = ""
        return
      }
      const r = node.getBoundingClientRect()
      const s = section.getBoundingClientRect()
      const z = canvasScaleRef.current || 1
      const next = {
        cx: r.left + r.width / 2 - s.left,
        cy: r.top + r.height / 2 - s.top,
        w: node.offsetWidth * z,
        h: node.offsetHeight * z,
        rot: selectedRotationRef.current,
      }
      const key = Object.values(next).map(v => v.toFixed(2)).join()
      if (key === last) return
      last = key
      setGizmoBox(next)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [isDlgMobile, selectedTextId, selectedGraphicId, reviewGraphicId])

  // Collapse the desktop dock (left column) labels into tooltips when the
  // creatomat container gets narrow.
  const [isDockCompact, setIsDockCompact] = useState(false)
  useEffect(() => {
    const el = creatomatRef.current
    if (!el) return
    const ro = new ResizeObserver(entries => {
      const height = entries[0]?.contentRect.height ?? 0
      setIsDockCompact(height < 521)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Pressing the browser back button after entering a panel/drawer from the
  // onboarding popup reverts to the popup. We push a history entry when the
  // user picks an action; popstate restores state.
  const openFromOnboarding = (action: () => void) => {
    setWelcomeOpen(false)
    setTimeout(() => {
      action()
      window.history.pushState({ from: "onboarding" }, "")
    }, 280)
  }
  useEffect(() => {
    const onPop = () => {
      setActivePanel(null)
      setProductsDrawerOpen(false)
      setWelcomeOpen(true)
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])

  useEffect(() => {
    if (!productData) return
    // Prefer the colour previewed in the products drawer; fall back to default.
    const wanted = selectedProduct?.appearanceId
    let idx = wanted ? productData.appearances.findIndex(a => a.id === wanted) : -1
    if (idx < 0) idx = productData.appearances.findIndex(a => a.id === productData.defaultAppearanceId)
    setActiveColorIndex(idx >= 0 ? idx : 0)
    // A view brought back from before a refresh wins over the default, once.
    const restoredView = restoredViewRef.current
    restoredViewRef.current = null
    setActiveViewId(
      restoredView && productData.views.some(v => v.id === restoredView)
        ? restoredView
        : productData.defaultViewId
    )
  }, [productData, selectedProduct?.appearanceId])

  const appearances = productData?.appearances ?? []
  const sizes = useMemo(
    () => (productData?.sizes ?? []).map(s => s.name),
    [productData]
  )
  // Published body measurements for the size guide — from the catalogue when it
  // carries them, otherwise fetched live from the same public endpoint the
  // catalogue generator uses (see lib/size-guide.ts).
  const catalogSizeGuide = useMemo(
    () => (productData ? sizeGuideFor(products, productData.id) : []),
    [products, productData]
  )
  const [liveSizeGuide, setLiveSizeGuide] = useState<SizeEntry[]>([])
  useEffect(() => {
    if (!productData || catalogSizeGuide.length > 0) return
    let active = true
    fetchSizeGuide(productData.id).then(g => {
      if (active) setLiveSizeGuide(g)
    })
    return () => {
      active = false
    }
  }, [productData, catalogSizeGuide])
  const productSizeGuide = catalogSizeGuide.length > 0 ? catalogSizeGuide : liveSizeGuide
  const sizeGuideColumns = useMemo(
    () => sizeMeasureColumns(productSizeGuide),
    [productSizeGuide]
  )
  const BASE_PRICE = productData?.price ?? 0

  const outOfStockMap = useMemo(
    () =>
      productData
        ? buildOutOfStockMap(productData.id, productData.appearances, productData.sizes)
        : {},
    [productData]
  )
  // A colour with every one of its sizes sold out cannot be ordered at all: its
  // swatch is struck through and not selectable, and hovering it shows the
  // garment large with the reason.
  //
  // This used to be limited to the hypotheses page. It matters most on the
  // one-size products (caps, mugs), where "the single size is gone" IS "this
  // colour is gone" — there is no size list for the strike to appear in, so
  // without it on the swatch the shopper has nowhere to read it at all.
  const isColorSoldOut = (index: number) => {
    const id = appearances[index]?.id
    if (!id || sizes.length === 0) return false
    return (outOfStockMap[id] ?? []).length >= sizes.length
  }

  // Hover card for a sold-out swatch: the garment large, with the reason. Same
  // markup for both swatch layouts, so they cannot drift.
  const soldOutColorCard = (img: { src: string; alt: string; color?: string }) => (
    <HoverCardContent
      side="top"
      sideOffset={8}
      className="flex w-[220px] flex-col items-center gap-2 rounded-2xl border-0 bg-white p-4 shadow-lg"
    >
      <img
        src={img.src || "/placeholder.svg"}
        alt={img.alt}
        className="h-[150px] w-full object-contain"
      />
      <span className="text-sm font-medium text-black">{img.alt}</span>
      <span className="text-sm text-[var(--sprd-neutral-700)]">Currently out of stock</span>
    </HoverCardContent>
  )

  const togglePanel = (panel: DesignerPanel) =>
    setActivePanel(p => (p === panel ? null : panel))

  // Run an add tool (text adds directly; graphics/uploads open their panel).
  const runAddIntent = (intent: "text" | "uploads" | "graphics") => {
    if (intent === "text") addTextElement()
    else setActivePanel(intent)
  }
  // Entry point for the add tools. Text places immediately, so its first run
  // (on a product with more than one view) asks for the target side up front.
  // Graphics/uploads open their panel right away — their view picker triggers
  // in addGraphicElement, once the user has actually picked an image.
  const startAdd = (intent: "text" | "uploads" | "graphics") => {
    // First-run "Where do you want to place?" picker — intentionally disabled:
    // we let the user discover view switching (the placement dropdown) on their
    // own instead of forcing the picker open before the first text is added.
    // To bring it back, uncomment the block below.
    // if (intent === "text" && !firstAddDone && productData && productData.views.length > 1) {
    //   pendingAddIntentRef.current = intent
    //   setViewPickerForAdd(true)
    //   setViewDropdownOpen(true)
    //   return
    // }
    runAddIntent(intent)
  }
  // After the user picks a view in the first-run flow, run the pending add once
  // the new view is applied.
  useEffect(() => {
    if (!runPendingAdd) return
    setRunPendingAdd(false)
    const intent = pendingAddIntentRef.current
    pendingAddIntentRef.current = null
    if (intent) runAddIntent(intent)
    const graphic = pendingGraphicRef.current
    pendingGraphicRef.current = null
    if (graphic) placeGraphicElement(graphic.src, graphic.opts)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runPendingAdd])
  const productImages = appearances.map(a => ({
    src: a.image,
    alt: a.name,
    color: a.color,
  }))

  // Active view determines the canvas image and the print-area overlay.
  const currentAppearance = appearances[activeColorIndex]
  // Model/mood images for the SELECTED colour only — shown in the CS-mode
  // Preview tab as a slider. Empty when this colour has no model images (no
  // fallback to other colours).
  const previewModelImages = useMemo(() => {
    const apId = currentAppearance?.id
    const raw = products.find(p => String(p.id) === String(productId))
    const ap = raw?.appearances.find(a => a.id === apId) as
      | { modelImages?: { image: string }[] }
      | undefined
    if (!raw || !apId || !ap?.modelImages?.length) return []
    return modelImagesFor(raw, apId)
  }, [products, productId, currentAppearance?.id])
  const currentViewImage =
    currentAppearance?.views.find(v => v.id === activeViewId)?.image ??
    currentAppearance?.image ??
    ""
  // Model image in the selected colour; fall back to the product's default shot
  // when the chosen colour has no dedicated model photo.
  const currentModelImage = currentAppearance?.modelImage ?? productData?.modelImageFront ?? null
  const currentView = productData?.views.find(v => v.id === activeViewId)
  // Index of the active view + a helper to jump to a view by index. Used by the
  // dot-based view switcher (prev/next chevrons + one dot per view). Switching
  // here counts as the user discovering view switching (skips the first-run picker).
  const activeViewIndex = productData ? productData.views.findIndex(v => v.id === activeViewId) : -1
  const goToViewIndex = (index: number) => {
    const view = productData?.views[index]
    if (!view) return
    setActiveViewId(view.id)
    setFirstAddDone(true)
  }
  // Preview popover data for the hovered dot. Keep rendering the last-hovered
  // view while the popover fades out (so the content doesn't vanish mid-fade).
  if (hoveredPreviewViewId) lastPreviewViewRef.current = hoveredPreviewViewId
  const previewViewId = hoveredPreviewViewId ?? lastPreviewViewRef.current
  const previewView = productData?.views.find(v => v.id === previewViewId)
  const previewThumb = previewView
    ? currentAppearance?.views.find(v => v.id === previewView.id)?.image
    : undefined
  const previewPaId = previewView?.viewMaps[0]?.printAreaId
  const previewOverlay =
    previewView && productData ? getPrintAreaOverlay(productData, previewView.id) : null
  const previewTexts = textElements.filter(t => t.printAreaId === previewPaId)
  const previewGraphics = graphicElements.filter(g => g.printAreaId === previewPaId)
  const canvasAspect = currentView
    ? `${currentView.canvas.width} / ${currentView.canvas.height}`
    : "1 / 1"
  const printAreaOverlay = productData ? getPrintAreaOverlay(productData, activeViewId) : null
  // Some views (close-ups, cap underside, ...) have no print area, so nothing
  // can be placed on them — the add tools are disabled while such a view is active.
  const canDesignOnCurrentView = printAreaOverlay != null
  const currentPrintAreaId = currentView?.viewMaps[0]?.printAreaId ?? null
  // DTF: pixels of the patch renderer's source per millimetre on the garment,
  // so the patch's margin and bridging are real sizes (DtfPatchPreview). The
  // source has embroiderySrcScale pixels per print-area pixel at zoom 1, and
  // the print area — embroiderySrcBaseW of those pixels — spans its
  // boundary's width in millimetres.
  const dtfBoundaryMm = productData?.printAreas.find(pa => pa.id === currentPrintAreaId)?.boundary
  const dtfPxPerMm =
    dtfBoundaryMm && dtfBoundaryMm.width > 0 && embroiderySrcBaseW > 0
      ? (embroiderySrcScale * embroiderySrcBaseW) / dtfBoundaryMm.width
      : embroiderySrcScale
  const visibleTextElements = currentPrintAreaId
    ? textElements.filter(t => t.printAreaId === currentPrintAreaId)
    : []
  const visibleGraphicElements = currentPrintAreaId
    ? graphicElements.filter(g => g.printAreaId === currentPrintAreaId)
    : []

  // ── Keyboard copy / cut / paste (⌘/Ctrl + C / X / V) ─────────────────────
  // The clipboard holds a detached snapshot of the object, so it survives a view
  // switch: paste always drops the copy into the print area of the view that is
  // active at paste time — copy on the front, switch to the back, paste there.
  type ClipboardEntry =
    | { kind: "text"; el: TextElement }
    | { kind: "graphic"; el: GraphicElement }
  const clipboardRef = useRef<ClipboardEntry | null>(null)
  // Pastes per print area since the copy was taken, so repeated pastes cascade
  // instead of landing on top of each other. The source area starts at 1 so the
  // first paste there is already offset from the original.
  const pasteCountRef = useRef<Record<string, number>>({})

  const copySelectedToClipboard = () => {
    let printAreaId: string
    if (selectedGraphicId) {
      const src = graphicElements.find(g => g.id === selectedGraphicId)
      if (!src) return false
      clipboardRef.current = { kind: "graphic", el: { ...src } }
      printAreaId = src.printAreaId
    } else if (selectedTextId) {
      const src = textElements.find(t => t.id === selectedTextId)
      if (!src) return false
      clipboardRef.current = { kind: "text", el: { ...src } }
      printAreaId = src.printAreaId
    } else {
      return false
    }
    pasteCountRef.current = { [printAreaId]: 1 }
    return true
  }

  const pasteFromClipboard = () => {
    const entry = clipboardRef.current
    if (!entry || !currentPrintAreaId) return
    const printAreaId = currentPrintAreaId
    // First paste into a *different* print area keeps the original coordinates —
    // the copy shows up on the back exactly where it sat on the front.
    const step = PASTE_OFFSET_PCT * (pasteCountRef.current[printAreaId] ?? 0)
    pasteCountRef.current[printAreaId] = (pasteCountRef.current[printAreaId] ?? 0) + 1
    if (entry.kind === "graphic") {
      const src = entry.el
      const id = uid("graphic")
      setGraphicElements(prev => [
        ...prev,
        {
          ...src,
          id,
          printAreaId,
          x: Math.max(0, Math.min(100 - src.width, src.x + step)),
          y: Math.max(0, Math.min(100 - src.height, src.y + step)),
          z: nextZ(),
        },
      ])
      setSelectedTextId(null)
      setSelectedGraphicId(id)
    } else {
      const src = entry.el
      const id = uid("text")
      setTextElements(prev => [
        ...prev,
        {
          ...src,
          id,
          printAreaId,
          x: Math.min(100, src.x + step),
          y: Math.min(100, src.y + step),
          z: nextZ(),
        },
      ])
      setSelectedGraphicId(null)
      setSelectedTextId(id)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return
      const key = e.key.toLowerCase()
      if (key !== "c" && key !== "x" && key !== "v") return
      // While a text object is being edited (or any input has focus) the
      // browser's own clipboard handling owns these shortcuts.
      if (editingTextId || isTypingTarget(e.target)) return
      if (key === "v") {
        if (!clipboardRef.current || !currentPrintAreaId) return
        e.preventDefault()
        pasteFromClipboard()
        return
      }
      if (!selectedTextId && !selectedGraphicId) return
      if (!copySelectedToClipboard()) return
      e.preventDefault()
      if (key === "x") {
        if (selectedGraphicId) deleteSelectedGraphic()
        else deleteSelectedText()
      }
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedTextId,
    selectedGraphicId,
    editingTextId,
    textElements,
    graphicElements,
    currentPrintAreaId,
  ])

  // Per-view object summary for the customer-service modal (Print / Layers tabs).
  // Objects (text + graphics) are grouped by each view's print area, top layer first.
  const csViews = useMemo(() => {
    if (!productData) return []
    return productData.views.map(v => {
      const pa = v.viewMaps[0]?.printAreaId
      const objects = [
        ...textElements
          .filter(t => t.printAreaId === pa)
          .map(t => ({
            id: t.id,
            kind: "text" as const,
            label: t.content.trim() || "Text",
            z: t.z,
            color: t.color,
            fontFamily: t.fontFamily,
            bold: !!t.bold,
            italic: !!t.italic,
            underline: !!t.underline,
          })),
        ...graphicElements
          .filter(g => g.printAreaId === pa)
          .map(g => ({ id: g.id, kind: "graphic" as const, label: "Graphic", z: g.z, src: g.src })),
      ].sort((a, b) => b.z - a.z)
      return { id: v.id, name: v.name, objects }
    })
  }, [productData, textElements, graphicElements])

  // CS-modal editing session: snapshot layer state when the modal opens so edits
  // (delete / reorder) only persist on Save and fully revert on Cancel/dismiss.
  // Edits still preview live on the canvas while the modal is open.
  type LayerSnapshot = { text: TextElement[]; graphic: GraphicElement[] }
  const csBaselineRef = useRef<LayerSnapshot | null>(null)
  const beginCsSession = () => {
    csBaselineRef.current = { text: textElements, graphic: graphicElements }
  }
  const commitCsSession = () => {
    csBaselineRef.current = null
  }
  const revertCsSession = () => {
    const base = csBaselineRef.current
    if (base) {
      setTextElements(base.text)
      setGraphicElements(base.graphic)
    }
    csBaselineRef.current = null
  }

  // Reorder layers from the CS modal: reassign the print area's existing z "slots"
  // to the new top->bottom order (top gets the highest z). Only the objects in
  // that print area are permuted, so canvas stacking (zIndex: el.z) follows.
  const reorderLayers = (viewId: string, orderedTopFirstIds: string[]) => {
    const view = productData?.views.find(v => v.id === viewId)
    const pa = view?.viewMaps[0]?.printAreaId
    if (!pa) return
    const slots = [
      ...textElements.filter(t => t.printAreaId === pa).map(t => t.z),
      ...graphicElements.filter(g => g.printAreaId === pa).map(g => g.z),
    ].sort((a, b) => a - b)
    const zById: Record<string, number> = {}
    ;[...orderedTopFirstIds].reverse().forEach((id, i) => {
      if (i < slots.length) zById[id] = slots[i]
    })
    setTextElements(prev => prev.map(t => (zById[t.id] !== undefined ? { ...t, z: zById[t.id] } : t)))
    setGraphicElements(prev =>
      prev.map(g => (zById[g.id] !== undefined ? { ...g, z: zById[g.id] } : g))
    )
  }

  // Delete a layer from the CS modal. Layer ids are unique across text +
  // graphics, so filter both arrays by id and clear any stale selection.
  const deleteLayer = (_viewId: string, layerId: string) => {
    setTextElements(prev => prev.filter(t => t.id !== layerId))
    setGraphicElements(prev => prev.filter(g => g.id !== layerId))
    setSelectedTextId(prev => (prev === layerId ? null : prev))
    setSelectedGraphicId(prev => (prev === layerId ? null : prev))
  }

  // Pending upload from the hero "Upload your logo" button: a data URL stashed in
  // sessionStorage. Once the print area is ready, open the uploads panel and hand
  // it to the panel so it's processed exactly like a normal upload (appears in the
  // panel + auto-placed with correct aspect). Also skip the welcome popup.
  const [pendingPanelUpload, setPendingPanelUpload] = useState<{
    dataUrl: string
    name: string
  } | null>(null)
  const pendingUploadPlacedRef = useRef(false)
  useEffect(() => {
    if (pendingUploadPlacedRef.current) return
    // Wait until the print area is measured so the graphic places with the right
    // aspect ratio (otherwise it falls back to a square -> stretched).
    if (!currentPrintAreaId || printAreaPxSize.width <= 0) return
    let dataUrl: string | null = null
    try {
      dataUrl = sessionStorage.getItem("pendingUpload")
    } catch {}
    if (!dataUrl) return
    pendingUploadPlacedRef.current = true
    try {
      sessionStorage.removeItem("pendingUpload")
    } catch {}
    setWelcomeOpen(false)
    // Place it on the canvas directly (no view picker — this runs on load)...
    placeGraphicElement(dataUrl)
    // ...and register it in the upload panel list so it can be re-added later.
    setPendingPanelUpload({ dataUrl, name: "your-logo" })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPrintAreaId, printAreaPxSize])
  // The live canvas content's on-screen square size (px) — fontSize is relative
  // to this, so the view-thumbnail previews use it to scale the design down.
  const liveCanvasContentSize =
    printAreaOverlay && printAreaPxSize.width > 0
      ? (printAreaPxSize.width * 100) / printAreaOverlay.width
      : 0
  // Signature of the current print area's design — drives re-flattening for the
  // on-canvas embroidery preview when text/graphics change.
  const designSignature = JSON.stringify({
    t: visibleTextElements.map(t => [t.x, t.y, t.z, t.content, t.fontSize, t.fontFamily, t.color, t.textAlign, t.bold, t.italic, t.underline, t.rotation]),
    g: visibleGraphicElements.map(g => [g.x, g.y, g.z, g.width, g.height, g.src, g.rotation, !!g.flipX, !!g.flipY]),
  })
  // Appearance signature, normalized to the design's top-left so a pure
  // translation (single element, or whole design) leaves it unchanged — used to
  // decide when the stitched render actually needs regenerating.
  const designEls = [...visibleTextElements, ...visibleGraphicElements]
  const isCombination = designEls.length > 1
  // A lone design being moved (not resized) is shown plainly: no hoop guide,
  // arrow, blur or warning colours until it's let go. The size warning stays
  // up, and no editor bar comes in its place.
  const movingLoneDesign = draggingElId !== null && !isCombination
  // A design too large for the hoop frame — set further down, once the live
  // group verdict is known. Size comes first: no "Creating preview", no
  // stitched render and no design check, just the warning over the design.
  const tooLargeRef = useRef(false)
  // Whether the selection may not be dropped — set with sizeBadgeStatus below.
  const selectionLockedRef = useRef(false)
  const designMinX = designEls.length ? Math.min(...designEls.map(e => e.x)) : 0
  const designMinY = designEls.length ? Math.min(...designEls.map(e => e.y)) : 0
  // The topmost element's z — the loading scan layer sits just above it.
  const designMaxZ = designEls.length ? Math.max(...designEls.map(e => e.z)) : 0
  const elementSelected = !!selectedTextId || !!selectedGraphicId
  // What the embroidery check looks at. Stacking order is left out on purpose:
  // selecting brings an element to the front, and that alone must not run a
  // new check.
  const embroiderySignature = JSON.stringify({
    t: visibleTextElements.map(t => [
      t.x - designMinX,
      t.y - designMinY,
      t.content,
      t.fontSize,
      t.fontFamily,
      t.color,
      t.textAlign,
      t.bold,
      t.italic,
      t.underline,
      t.rotation,
    ]),
    g: visibleGraphicElements.map(g => [
      g.x - designMinX,
      g.y - designMinY,
      g.width,
      g.height,
      g.src,
      g.rotation,
      !!g.flipX,
      !!g.flipY,
      recolorKey(g.recolors),
    ]),
  })
  // Decide what shows on the canvas for the embroidery technique:
  //  - selected/manipulating/editing -> flat element (no loader)
  //  - new render needed (or its minimum hold running) -> flat element + loader
  //  - settling (just released, unchanged) -> flat element until the position settles
  //  - otherwise -> the stitched render
  useEffect(() => {
    // A selected element shows as its normal, editable self; the stitched
    // preview only covers the design once nothing is selected.
    const shouldEmbroider =
      effectivePrintTechnique === "embroidery" &&
      !!designBbox &&
      !isManipulating &&
      !editingTextId &&
      !elementSelected
    if (!shouldEmbroider) {
      setEmbroideryShown(false)
      setEmbroideryLoading(false)
      // Selected or edited mid-check: the check runs on in the background —
      // its hold keeps counting (and the render keeps going) — but nothing
      // shows until the design is let go, when the loader is back for any time
      // still left, or the result shows straight away. Changing the design in
      // the meantime makes a new signature, so a new check on deselect.
      // Outside embroidery, though, an unfinished check is dropped.
      if (effectivePrintTechnique !== "embroidery" || !designBbox) {
        setEmbroideryHold(h => (h && !h.done ? null : h))
      }
      return
    }
    // Left as it is under the warning: a combination framed by the live group
    // verdict, a lone object with its hoop guide.
    if (tooLargeRef.current) {
      setEmbroideryShown(false)
      setEmbroideryLoading(false)
      setEmbroideryHold(h => (h && !h.done ? null : h))
      return
    }
    // Decided here, at the moment of reveal: this effect runs before the flatten
    // effect, so it is the one that first sees a deselect.
    if (embroiderySignature !== lastShownEmbroiderySigRef.current) {
      // Not asked for yet (just switched to embroidery, say): the design stays
      // as it is, flat, no loader — until it's let go or the basket asks.
      // The DTF version keeps its preview flow and checks whenever it can.
      if (!checkArmed && !dtf) {
        setEmbroideryShown(false)
        setEmbroideryLoading(false)
        return
      }
      if (embroideryHold?.sig !== embroiderySignature) {
        setEmbroideryHold({
          sig: embroiderySignature,
          until: Date.now() + EMBROIDERY_MIN_LOADER_MS,
          done: false,
        })
        setEmbroideryShown(false)
        setEmbroideryLoading(true)
        return
      }
      if (!embroideryHold.done) {
        setEmbroideryShown(false)
        setEmbroideryLoading(true)
        const t = setTimeout(
          () => setEmbroideryHold(h => (h ? { ...h, done: true } : h)),
          Math.max(0, embroideryHold.until - Date.now())
        )
        return () => clearTimeout(t)
      }
    }
    if (embroideryRenderStale || !embroideryRenderedUrl) {
      setEmbroideryShown(false)
      setEmbroideryLoading(true)
      return
    }
    if (embroiderySettling) {
      setEmbroideryShown(false)
      setEmbroideryLoading(false)
      return
    }
    setEmbroideryShown(true)
    setEmbroideryLoading(false)
    lastShownEmbroiderySigRef.current = embroiderySignature
    setCheckArmed(false)
  }, [
    checkArmed,
    dtf,
    printTechnique,
    embroiderySupported,
    designBbox,
    embroideryRenderedUrl,
    isManipulating,
    editingTextId,
    elementSelected,
    embroiderySettling,
    embroideryRenderStale,
    embroideryHold,
    embroiderySignature,
  ])

  // Let go — deselected, or a text's editing ended — in embroidery: the check
  // may run. (A move alone keeps the signature, so a design let go unchanged
  // after its preview isn't checked again.)
  const heldRef = useRef(elementSelected || !!editingTextId)
  useEffect(() => {
    const held = elementSelected || !!editingTextId
    if (heldRef.current && !held && effectivePrintTechnique === "embroidery") setCheckArmed(true)
    heldRef.current = held
  }, [elementSelected, editingTextId, effectivePrintTechnique])

  // How much embroidery has to shrink the design to fit the hoop frame (1 = it fits).
  const embroideryScale = designBbox
    ? embroideryHoopFitScale(designBbox.w, designBbox.h, embroideryHoopFrame)
    : 1
  // Mocked design issues, by graphic: THIN_LINE_GRAPHIC_SRCS have lines too
  // thin to stitch, COMPLEX_GRAPHIC_SRCS are too complex — which wins when
  // both are in the design, as DESIGN_TOO_COMPLEX outranks the other precheck
  // verdicts in create-omat.
  // Size comes first, for these too: a design with an issue that's too large
  // gets the size warning, hoop guide and "Fit to best size", and no check.
  // Only once it fits is it checked — and then the issue shows; while its
  // warning is up (thinLineWarning) the size isn't judged again.
  // None in the DTF version.
  const designIssue: EmbroideryDesignIssue | null = dtf
    ? null
    : visibleGraphicElements.some(g => isComplexGraphic(g.src))
    ? "too-complex"
    : visibleGraphicElements.some(g => isThinLineGraphic(g.src))
      ? "thin-line"
      : null
  const hasThinLineDesign = designIssue !== null

  // The design is wider or taller than the product's hoop frame.
  const embroideryTooLarge = embroideryScale < 1

  // While resizing with the hoop guide up, whether the object fits the hoop
  // frame right now (the guide is at least the object's size). Live, unlike
  // embroideryTooLarge, which is measured on deselect. null when no guide.
  // After release it keeps the final verdict until the design is measured again.
  // Embroidery only: in print the same guide shows an upload's sharp size
  // (printTooLarge), which has its own verdict.
  const resizeFitsHoop =
    thinLineWarning || effectivePrintTechnique !== "embroidery"
      ? null
      : resizeHoopGuide !== null
        ? resizeHoopGuide.ratio >= 1 - HOOP_RESIZE_FIT_TOLERANCE
        : resizeFitAfterRelease
  // A fresh measurement (on deselect) takes over from the resize's verdict.
  useEffect(() => {
    setResizeFitAfterRelease(null)
  }, [designBbox])

  // Set the first time the design is measured too large — no preview is made
  // for it, the warning shows straight away. From then on a design that fits
  // again earns the green "good size" badge, and resizes get the hoop guide.
  const [embroiderySizeWarned, setEmbroiderySizeWarned] = useState(false)
  // Too large warns without a preview, so it counts as soon as it's measured.
  useEffect(() => {
    if (embroideryTooLarge) setEmbroiderySizeWarned(true)
  }, [embroideryTooLarge])

  // Several objects, live: whenever the stitched preview isn't up to frame them
  // — one of them selected, moved or resized, and through "Creating preview"
  // after a deselect — the group is measured from the objects' on-screen boxes
  // and checked against the hoop frame, so moving them closer turns the frame,
  // badge and selection green and apart turns them orange, without waiting for
  // a deselect. Measured after every render, so it follows a drag, as fractions
  // of the print area like designBbox. (designBbox is taken before the stitched
  // render, so neither verdict ever waits for the render itself.)
  //
  // The same measurement frames the design at rest (warning frame with the
  // preview up), so that frame matches the selection frame exactly instead of
  // hugging the visible design: objectsBox is measured for both, and
  // liveGroupBox is it while the live verdict applies.
  const [objectsBox, setObjectsBox] = useState<DesignBbox | null>(null)
  const liveGroupWanted =
    effectivePrintTechnique === "embroidery" &&
    !embroideryShown &&
    // Always: a group isn't held within the hoop frame the way a lone object
    // is, so the moment a move takes it past the frame, the size warning
    // takes over from the check and the preview.
    isCombination
  const restFrameWanted =
    effectivePrintTechnique === "embroidery" &&
    embroideryShown &&
    (embroideryTooLarge || thinLineWarning)
  const liveGroupBox = liveGroupWanted ? objectsBox : null
  useLayoutEffect(() => {
    const pa = printAreaBoxRef.current
    const nodes = liveGroupWanted || restFrameWanted
      ? [
          ...visibleTextElements.map(t => textElementRefs.current[t.id]),
          ...visibleGraphicElements.map(g => graphicElementRefs.current[g.id]),
        ].filter(Boolean)
      : []
    if (!pa || nodes.length === 0) {
      setObjectsBox(prev => (prev ? null : prev))
      return
    }
    const p = pa.getBoundingClientRect()
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity
    for (const n of nodes) {
      const r = n.getBoundingClientRect()
      minX = Math.min(minX, r.left)
      minY = Math.min(minY, r.top)
      maxX = Math.max(maxX, r.right)
      maxY = Math.max(maxY, r.bottom)
    }
    const next = {
      x: (minX - p.left) / p.width,
      y: (minY - p.top) / p.height,
      w: (maxX - minX) / p.width,
      h: (maxY - minY) / p.height,
    }
    setObjectsBox(prev =>
      prev &&
      Math.abs(prev.x - next.x) < 1e-4 &&
      Math.abs(prev.y - next.y) < 1e-4 &&
      Math.abs(prev.w - next.w) < 1e-4 &&
      Math.abs(prev.h - next.h) < 1e-4
        ? prev
        : next
    )
  })
  // The group's visible extent, from the model — what the hoop frame is
  // checked against live. liveGroupBox (the objects' boxes) frames the group
  // on screen but counts a graphic's transparent margins and a text's line
  // space, so a group whose design fits could still read as too large; this
  // measures the way the flatten pass does, so the live verdict matches the
  // one taken on deselect (designBbox).
  const [graphicInk, setGraphicInk] = useState<Record<string, InkRect | null>>({})
  // Also wanted for a lone object in embroidery, whose resize stops at the hoop
  // frame by its ink (see startResize).
  const graphicInkWanted = liveGroupWanted || newElementHoopFrame !== null
  useEffect(() => {
    if (!graphicInkWanted) return
    for (const g of visibleGraphicElements) {
      if (g.src in graphicInk) continue
      graphicInkFractions(g.src).then(ink =>
        setGraphicInk(prev => (g.src in prev ? prev : { ...prev, [g.src]: ink }))
      )
    }
  }, [graphicInkWanted, visibleGraphicElements, graphicInk])
  // One object's ink, in px of the zoom-1 print area (baseW × baseH).
  const textInkRect = (t: TextElement, baseW: number, baseH: number): InkRect | null => {
    const ink = textInkPx(t)
    if (!ink) return null
    const x0 = (t.x / 100) * baseW
    const y0 = (t.y / 100) * baseH
    return rotatedBounds(
      { l: x0 + ink.l, t: y0 + ink.t, r: x0 + ink.r, b: y0 + ink.b },
      t.rotation ?? 0,
      x0 + ink.blockW / 2,
      y0 + ink.blockH / 2
    )
  }
  const graphicInkRect = (g: GraphicElement, baseW: number, baseH: number): InkRect => {
    const f = graphicInk[g.src] ?? { l: 0, t: 0, r: 1, b: 1 }
    const gx = (g.x / 100) * baseW
    const gy = (g.y / 100) * baseH
    const gw = (g.width / 100) * baseW
    const gh = (g.height / 100) * baseH
    return rotatedBounds(
      { l: gx + f.l * gw, t: gy + f.t * gh, r: gx + f.r * gw, b: gy + f.b * gh },
      g.rotation ?? 0,
      gx + gw / 2,
      gy + gh / 2
    )
  }
  // Switched to embroidery with a lone design past the hoop frame: it's
  // selected for the user, ready to resize. Decided on the first measurement
  // after the switch (designBbox is cleared outside embroidery, so that one
  // is fresh) — see the effects below the guide.
  const prevTechniqueRef = useRef(effectivePrintTechnique)
  const [selectOnMeasure, setSelectOnMeasure] = useState(false)
  // A lone object past the hoop frame, and the scale that brings it to the
  // hoop-frame size (`ratio`). Measured from the object as it is now — its
  // ink, unrotated — so it holds while the object shrinks towards the hoop
  // frame, and goes once it fits. "Fit to best size" scales by it; the rest
  // guide draws it.
  const loneHoopFit = (() => {
    const [el] = designEls
    if (effectivePrintTechnique !== "embroidery" || designEls.length !== 1 || !el) return null
    // Not before the design is too large — measured so (on deselect), or
    // resized past the frame since (resizeFitsHoop, which the warning follows
    // too: the design stays selected, so it isn't measured again) — and, just
    // after a switch to embroidery, selected: the guide arrives in the same
    // frame as the selection and the warning (whose effects run off that
    // measurement).
    if (!(embroideryTooLarge || resizeFitsHoop === false) || selectOnMeasure) return null
    const baseW = printAreaPxSize.width / zoom
    const baseH = printAreaPxSize.height / zoom
    if (baseW <= 1 || baseH <= 1) return null
    const text = visibleTextElements.find(t => t.id === el.id)
    const ink = text
      ? (() => {
          const px = textInkPx(text)
          return px ? { w: (px.r - px.l) / baseW, h: (px.b - px.t) / baseH } : null
        })()
      : (() => {
          const g = visibleGraphicElements.find(g => g.id === el.id)
          if (!g) return null
          const f = graphicInk[g.src] ?? { l: 0, t: 0, r: 1, b: 1 }
          return { w: ((f.r - f.l) * g.width) / 100, h: ((f.b - f.t) * g.height) / 100 }
        })()
    if (!ink) return null
    const ratio = embroideryHoopFillScale(ink.w, ink.h, newElementHoopFrame)
    return ratio < 1 ? { id: el.id, ratio } : null
  })()
  useEffect(() => {
    if (prevTechniqueRef.current !== "embroidery" && effectivePrintTechnique === "embroidery") {
      setSelectOnMeasure(true)
      // Nothing held: the design is checked straight away (unless it's too
      // large — the size warning comes first). Held, it waits to be let go.
      if (!elementSelected && !editingTextId) setCheckArmed(true)
    }
    prevTechniqueRef.current = effectivePrintTechnique
  }, [effectivePrintTechnique])
  useEffect(() => {
    if (!selectOnMeasure || !designBbox) return
    setSelectOnMeasure(false)
    const [el] = designEls
    if (!embroideryTooLarge || designEls.length !== 1 || !el) return
    const isText = visibleTextElements.some(t => t.id === el.id)
    setSelectedTextId(isText ? el.id : null)
    setSelectedGraphicId(isText ? null : el.id)
  }, [selectOnMeasure, designBbox, embroideryTooLarge])
  // "Design too large for embroidery"'s "Fit to best size": shrinks the lone
  // object about its centre to the largest size the hoop frame takes — the
  // rest guide's ratio — easing there with a slight overshoot
  // (FIT_TO_HOOP_OVERSHOOT, past the hoop size and back). Ends as a guided
  // resize released within the frame does (resizeFitAfterRelease), so the
  // green "good size" badge follows.
  const fitAnimRef = useRef(0)
  useEffect(() => () => cancelAnimationFrame(fitAnimRef.current), [])
  const fitToBestSize = () => {
    if (!loneHoopFit || fitAnimRef.current) return
    const { id, ratio } = loneHoopFit
    const graphic = visibleGraphicElements.find(g => g.id === id)
    const text = visibleTextElements.find(t => t.id === id)
    const node = textElementRefs.current[id]
    if (!graphic && !(text && node)) return
    // The box's size in % of the print area, for the centre to hold: a text's
    // is read off its node, its font size being what scales.
    const start = graphic
      ? { x: graphic.x, y: graphic.y, w: graphic.width, h: graphic.height, fontSize: 0 }
      : {
          x: text!.x,
          y: text!.y,
          w: (node!.offsetWidth / printAreaPxSize.width) * 100,
          h: (node!.offsetHeight / printAreaPxSize.height) * 100,
          fontSize: text!.fontSize,
        }
    const cx = start.x + start.w / 2
    const cy = start.y + start.h / 2
    const t0 = performance.now()
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / FIT_TO_HOOP_MS)
      const s = 1 + (ratio - 1) * fitEaseOutBack(p)
      const x = cx - (start.w * s) / 2
      const y = cy - (start.h * s) / 2
      if (graphic) {
        setGraphicElements(prev =>
          prev.map(g =>
            g.id === id ? { ...g, x, y, width: start.w * s, height: start.h * s } : g
          )
        )
      } else {
        setTextElements(prev =>
          prev.map(t =>
            t.id === id
              ? { ...t, x, y, fontSize: Math.max(MIN_TEXT_FONT_SIZE, start.fontSize * s) }
              : t
          )
        )
      }
      if (p < 1) {
        fitAnimRef.current = requestAnimationFrame(step)
        return
      }
      fitAnimRef.current = 0
      setResizeFitAfterRelease(true)
      setEmbroiderySettling(true)
    }
    fitAnimRef.current = requestAnimationFrame(step)
  }
  // "Combination of designs too large"'s "Fit to best size": first draws the
  // objects together towards the group's centre — each ink centre's offset
  // from it scaled by `q`, from 1 (as they are) down to 0 (all centred on
  // it) — as little as fits the hoop frame. If even stacked they don't fit,
  // they come all the way together and then shrink about the same centre to
  // the hoop size. The last step overshoots a little (fitEaseOutBack) — the
  // safe way, closer or smaller; a step another follows doesn't. Measured
  // as the group verdict measures (ink, rotated), so that verdict turns
  // green on its own once it's done.
  const fitGroupToBestSize = () => {
    if (!isCombination || fitAnimRef.current || embroideryHoopFrame === null) return
    const baseW = printAreaPxSize.width / zoom
    const baseH = printAreaPxSize.height / zoom
    if (baseW <= 1 || baseH <= 1) return
    const hoop = embroideryHoopFrame * 100
    // Each object: its box (% of the print area — a text's from its ink
    // measure, its font size being what scales) and its ink's centre and
    // half-extents.
    const toPct = (r: InkRect) => ({
      cx: ((r.l + r.r) / 2 / baseW) * 100,
      cy: ((r.t + r.b) / 2 / baseH) * 100,
      hw: ((r.r - r.l) / 2 / baseW) * 100,
      hh: ((r.b - r.t) / 2 / baseH) * 100,
    })
    const parts = [
      ...visibleGraphicElements.map(g => ({
        kind: "graphic" as const,
        id: g.id,
        box: { x: g.x, y: g.y, w: g.width, h: g.height },
        fontSize: 0,
        ink: toPct(graphicInkRect(g, baseW, baseH)),
      })),
      ...visibleTextElements.flatMap(t => {
        const px = textInkPx(t)
        const rect = textInkRect(t, baseW, baseH)
        if (!px || !rect) return []
        return [
          {
            kind: "text" as const,
            id: t.id,
            box: { x: t.x, y: t.y, w: (px.blockW / baseW) * 100, h: (px.blockH / baseH) * 100 },
            fontSize: t.fontSize,
            ink: toPct(rect),
          },
        ]
      }),
    ]
    if (parts.length < 2) return
    const cx =
      (Math.min(...parts.map(p => p.ink.cx - p.ink.hw)) +
        Math.max(...parts.map(p => p.ink.cx + p.ink.hw))) /
      2
    const cy =
      (Math.min(...parts.map(p => p.ink.cy - p.ink.hh)) +
        Math.max(...parts.map(p => p.ink.cy + p.ink.hh))) /
      2
    // The group's ink width and height with the offsets scaled by q.
    const extent = (q: number) => {
      const ls = parts.map(p => cx + q * (p.ink.cx - cx) - p.ink.hw)
      const rs = parts.map(p => cx + q * (p.ink.cx - cx) + p.ink.hw)
      const ts = parts.map(p => cy + q * (p.ink.cy - cy) - p.ink.hh)
      const bs = parts.map(p => cy + q * (p.ink.cy - cy) + p.ink.hh)
      return { w: Math.max(...rs) - Math.min(...ls), h: Math.max(...bs) - Math.min(...ts) }
    }
    const fits = (q: number) => {
      const e = extent(q)
      return e.w <= hoop && e.h <= hoop
    }
    // The extent grows with q, so the q's that fit run from 0 up to the one
    // sought: found by bisection.
    let q = 0
    let s = 1
    if (fits(0)) {
      let hi = 1
      for (let i = 0; i < FIT_GROUP_SEARCH_STEPS; i++) {
        const mid = (q + hi) / 2
        if (fits(mid)) q = mid
        else hi = mid
      }
    } else {
      const stacked = extent(0)
      s = Math.min(hoop / stacked.w, hoop / stacked.h)
    }
    const moves = q < 1
    const shrinks = s < 1
    if (!moves && !shrinks) return
    // Draw together by `qNow`, then scale about the centre by `kNow`.
    const apply = (qNow: number, kNow: number) => {
      const placed = new Map(
        parts.map(p => {
          const bx = p.box.x + p.box.w / 2 + (qNow - 1) * (p.ink.cx - cx)
          const by = p.box.y + p.box.h / 2 + (qNow - 1) * (p.ink.cy - cy)
          const w = p.box.w * kNow
          const h = p.box.h * kNow
          return [
            p.id,
            {
              x: cx + kNow * (bx - cx) - w / 2,
              y: cy + kNow * (by - cy) - h / 2,
              w,
              h,
              fontSize: p.fontSize * kNow,
            },
          ] as const
        })
      )
      setGraphicElements(prev =>
        prev.map(g => {
          const n = placed.get(g.id)
          return n ? { ...g, x: n.x, y: n.y, width: n.w, height: n.h } : g
        })
      )
      setTextElements(prev =>
        prev.map(t => {
          const n = placed.get(t.id)
          return n
            ? { ...t, x: n.x, y: n.y, fontSize: Math.max(MIN_TEXT_FONT_SIZE, n.fontSize) }
            : t
        })
      )
    }
    const moveMs = moves ? FIT_TO_HOOP_MS : 0
    const total = moveMs + (shrinks ? FIT_TO_HOOP_MS : 0)
    const moveEase = shrinks ? fitEaseInOut : fitEaseOutBack
    const t0 = performance.now()
    const step = (now: number) => {
      const elapsed = Math.min(total, now - t0)
      const pm = moves ? Math.min(1, elapsed / moveMs) : 1
      const ps = shrinks ? Math.max(0, (elapsed - moveMs) / FIT_TO_HOOP_MS) : 0
      // Never past 0: the objects meet, they don't cross.
      const qNow = Math.max(0, 1 + (q - 1) * moveEase(pm))
      const kNow = shrinks ? 1 + (s - 1) * fitEaseOutBack(Math.min(1, ps)) : 1
      apply(qNow, kNow)
      if (elapsed < total) {
        fitAnimRef.current = requestAnimationFrame(step)
        return
      }
      fitAnimRef.current = 0
    }
    fitAnimRef.current = requestAnimationFrame(step)
  }
  // What the too-large warning's "Fit to best size" runs, if anything.
  const fitDesignToBestSize = isCombination
    ? fitGroupToBestSize
    : loneHoopFit
      ? fitToBestSize
      : undefined
  // The ink of every object in the print area but `exceptId`, as one rect —
  // what the rest of a group spans. null when there's nothing else.
  const otherObjectsInk =(exceptId: string | null, baseW: number, baseH: number) => {
    const rects = [
      ...visibleTextElements
        .filter(t => t.id !== exceptId)
        .map(t => textInkRect(t, baseW, baseH)),
      ...visibleGraphicElements
        .filter(g => g.id !== exceptId)
        .map(g => graphicInkRect(g, baseW, baseH)),
    ].filter((r): r is InkRect => r !== null)
    if (rects.length === 0) return null
    return {
      l: Math.min(...rects.map(r => r.l)),
      t: Math.min(...rects.map(r => r.t)),
      r: Math.max(...rects.map(r => r.r)),
      b: Math.max(...rects.map(r => r.b)),
    }
  }
  // Embroidery (without ?resize=guide): the hoop frame holds the whole group,
  // not just each object. The print area at zoom 1, in px, and the frame's
  // size in it — null where there's no frame to hold to.
  const hoopGroupMetrics = () => {
    if (newElementHoopFrame === null || embroideryResizeGuide) return null
    const baseW = printAreaPxSize.width / zoom
    const baseH = printAreaPxSize.height / zoom
    if (baseW <= 1 || baseH <= 1) return null
    // Held a touch inside the frame (HOOP_GROUP_MARGIN): the check on deselect
    // measures the flattened bitmap, whose anti-aliased edges add a pixel or
    // so on each side of every object at a group's edge.
    const frame = newElementHoopFrame * (1 - HOOP_GROUP_MARGIN)
    return { baseW, baseH, hoopW: frame * baseW, hoopH: frame * baseH }
  }
  // Where a new object goes when the print area already holds some: in the
  // room the hoop frame has left beside the group — below or above it when
  // there's more room that way, else right or left — so the group still fits.
  // Centred on the group across that side, so the group's extent that way
  // stays the larger of the two. With too little room left anywhere, it sits
  // over the group's centre at half the frame, which keeps the group within
  // the frame too. In print-area %, as the ink box to fill; null when the
  // print area is empty (the new object fills the frame on its own).
  const hoopFreeSlot = (): { cx: number; cy: number; w: number; h: number } | null => {
    const m = hoopGroupMetrics()
    if (!m) return null
    const o = otherObjectsInk(null, m.baseW, m.baseH)
    if (!o) return null
    const l = (o.l / m.baseW) * 100
    const r = (o.r / m.baseW) * 100
    const t = (o.t / m.baseH) * 100
    const b = (o.b / m.baseH) * 100
    const hoop = (m.hoopW / m.baseW) * 100
    const gap = hoop * HOOP_SLOT_GAP
    const roomV = hoop - (b - t) - gap
    const roomH = hoop - (r - l) - gap
    let slot: { cx: number; cy: number; w: number; h: number }
    if (Math.max(roomV, roomH) < hoop * HOOP_SLOT_MIN) {
      slot = { cx: (l + r) / 2, cy: (t + b) / 2, w: hoop / 2, h: hoop / 2 }
    } else if (roomV >= roomH) {
      const below = b + gap + roomV <= 100
      slot = {
        cx: (l + r) / 2,
        cy: below ? b + gap + roomV / 2 : t - gap - roomV / 2,
        w: hoop,
        h: roomV,
      }
    } else {
      const right = r + gap + roomH <= 100
      slot = {
        cx: right ? r + gap + roomH / 2 : l - gap - roomH / 2,
        cy: (t + b) / 2,
        w: roomH,
        h: hoop,
      }
    }
    // Kept on the print area.
    slot.w = Math.max(0, Math.min(slot.w, 2 * slot.cx, 2 * (100 - slot.cx)))
    slot.h = Math.max(0, Math.min(slot.h, 2 * slot.cy, 2 * (100 - slot.cy)))
    return slot
  }
  const liveGroupInk = (() => {
    if (!liveGroupWanted) return null
    const baseW = printAreaPxSize.width / zoom
    const baseH = printAreaPxSize.height / zoom
    if (baseW <= 1 || baseH <= 1) return null
    const rects: InkRect[] = [
      ...visibleTextElements.map(t => textInkRect(t, baseW, baseH)).filter(r => r !== null),
      ...visibleGraphicElements.map(g => graphicInkRect(g, baseW, baseH)),
    ]
    if (rects.length === 0) return null
    const l = Math.min(...rects.map(r => r.l))
    const t = Math.min(...rects.map(r => r.t))
    return {
      w: (Math.max(...rects.map(r => r.r)) - l) / baseW,
      h: (Math.max(...rects.map(r => r.b)) - t) / baseH,
    }
  })()
  // The live group verdict — only once the size is in question: the design was
  // too large when last measured, or the group is too large now. null otherwise,
  // leaving the measured verdict (embroideryTooLarge) in charge.
  const liveGroupTooLarge = thinLineWarning
    ? null
    : liveGroupBox
    ? embroideryHoopFitScale(
        (liveGroupInk ?? liveGroupBox).w,
        (liveGroupInk ?? liveGroupBox).h,
        embroideryHoopFrame
      ) < 1
    : null
  // The group went past the hoop frame since the live verdict took over — so
  // bringing it back within shows green, even though it fitted when last
  // measured. Forgotten once the stitched preview frames the design again.
  const [groupExceeded, setGroupExceeded] = useState(false)
  useEffect(() => {
    if (liveGroupTooLarge) setGroupExceeded(true)
    else if (liveGroupTooLarge === null) setGroupExceeded(false)
  }, [liveGroupTooLarge])
  const groupTooLarge =
    liveGroupTooLarge !== null && (embroideryTooLarge || liveGroupTooLarge || groupExceeded)
      ? liveGroupTooLarge
      : null
  // Read by the preview effect, which runs after this render.
  tooLargeRef.current = embroideryTooLarge || (isCombination && liveGroupTooLarge === true)

  // Badge on the canvas: over the hoop frame, or back within it after a warning.
  // Stays up throughout — stacked under the editor bar while an element is
  // selected (the size is then the last one measured on deselect), under
  // "Creating preview" while the stitched render is made, and in the spot itself
  // once the preview is up. During a guided resize it follows the object live,
  // and with several objects the group (groupTooLarge).
  const embroiderySizeStatus: EmbroiderySizeStatus | null = thinLineWarning
    ? null
    : resizeFitsHoop !== null
      ? resizeFitsHoop
        ? "good"
        : "too-large"
      : groupTooLarge !== null
        ? groupTooLarge
          ? "too-large"
          : "good"
      : effectivePrintTechnique === "embroidery" && designBbox
      ? embroideryTooLarge
        ? // Up as soon as it's measured, and through selection after.
          embroiderySizeWarned || embroideryShown
          ? "too-large"
          : null
        : // Back within the frame: confirmed under "Creating preview", then
          // gone with it — nothing left to report once the preview is up.
          embroiderySizeWarned && embroideryLoading
          ? "good"
          : null
      : null

  // The thin-line state below (thinLineWarning, thinLineShown, …) stands for
  // whichever design issue it is (designIssue, further up). The warning
  // arrives with a stitched preview, taking the spot "Creating preview" leaves,
  // and stays through resizes.
  useEffect(() => {
    if (hasThinLineDesign && embroideryShown && designBbox && !embroideryTooLarge) {
      setThinLineWarning(true)
    }
  }, [hasThinLineDesign, embroideryShown, designBbox, embroideryTooLarge])  // The stitched render on the canvas. "Creating preview" is where the design
  // is checked; when that finds the design can't be stitched as it is — too
  // large for the hoop frame, or with a design issue (the cat's thin lines,
  // the mountain's complexity) — no stitched render is revealed: the original
  // design stays on plainly under the warning. embroideryShown still marks the
  // check as done, which is what brings the warnings up.
  const embroideryPreviewVisible = embroideryShown && !embroideryTooLarge && !hasThinLineDesign
  // The first stitched preview of the session puts a tip on the design
  // (ZoomTipLoupe: a magnifier drifting over it), held until its "Zoom
  // in" — once per session (sessionStorage; just this page view should
  // storage be blocked). Embroidery only, so not the DTF version. Skipped
  // for anyone who has zoomed in already this session — they know — and
  // closed should they zoom in some other way (pinch, wheel) while it's up.
  const [zoomHintOpen, setZoomHintOpen] = useState(false)
  const zoomHintSeenRef = useRef(false)
  // The zoom tip's "Zoom in" on a phone: the pinch zoom's transform, at
  // MOBILE_TIP_ZOOM, panned so the print area sits in the middle (within the
  // pan limits a pinch has).
  const zoomMobileToPrintArea = () => {
    const product = canvasScrollRef.current?.firstElementChild as HTMLElement | null
    if (!product || !printAreaOverlay) return
    const z = MOBILE_TIP_ZOOM
    const w = product.offsetWidth
    const h = product.offsetHeight
    const cx = (printAreaOverlay.left + printAreaOverlay.width / 2) / 100 - 0.5
    const cy = (printAreaOverlay.top + printAreaOverlay.height / 2) / 100 - 0.5
    const lim = { x: (w * z - w) / 2, y: (h * z - h) / 2 }
    setMobileZoom(z)
    setMobilePan({
      x: Math.max(-lim.x, Math.min(lim.x, -cx * w * z)),
      y: Math.max(-lim.y, Math.min(lim.y, -cy * h * z)),
    })
  }
  // A pinch on a phone counts too (mobileZoom; `zoom` stays 1 there).
  const zoomedIn = zoom > 1 + 0.001 || mobileZoom > 1 + 0.001
  const markZoomHintSeen = () => {
    zoomHintSeenRef.current = true
    try {
      sessionStorage.setItem(ZOOM_HINT_SEEN_KEY, "1")
    } catch {
      // Storage blocked: the ref keeps it to once on this page view.
    }
  }
  useEffect(() => {
    if (!zoomedIn) return
    markZoomHintSeen()
    setZoomHintOpen(false)
  }, [zoomedIn])
  useEffect(() => {
    if (!embroideryPreviewVisible || dtf || zoomHintSeenRef.current) return
    try {
      if (sessionStorage.getItem(ZOOM_HINT_SEEN_KEY)) {
        zoomHintSeenRef.current = true
        return
      }
    } catch {
      // Storage blocked: the ref alone keeps it to once.
    }
    markZoomHintSeen()
    setZoomHintOpen(true)
  }, [embroideryPreviewVisible, dtf])
  // Thin lines are only known from the check behind "Creating preview". Once
  // the design goes over the hoop frame (live during a resize too) that
  // verdict is dropped: brought back within it, the design shows as a good
  // size until its next preview finds the thin lines again.
  useEffect(() => {
    if (embroiderySizeStatus === "too-large") setThinLineWarning(false)
  }, [embroiderySizeStatus])
  // The issue changed — its graphic gone, or another taking over — so its
  // verdict goes too; the next one waits for its own preview.
  useEffect(() => {
    setThinLineWarning(false)
  }, [designIssue])
  const thinLineShown =
    thinLineWarning &&
    effectivePrintTechnique === "embroidery" &&
    hasThinLineDesign &&
    embroiderySizeStatus !== "too-large"
  // The moment the warning arrives, the graphic it's about is selected — and
  // stays so while it's up (selectionLockedRef).
  const isIssueGraphic = designIssue === "too-complex" ? isComplexGraphic : isThinLineGraphic
  // The graphic it's about (the first, if the design holds more than one).
  const issueGraphicId = visibleGraphicElements.find(g => isIssueGraphic(g.src))?.id ?? null
  // Not before the check behind "Creating preview" is done, though: selecting
  // would cut it short.
  // (designCheckPending, declared further down.)
  const issueCheckRunning = hasThinLineDesign && embroideryLoading
  // Nor while Simplify with AI runs or its result is up for review: the design
  // shows no handles then, and nothing is selected (selected again after
  // Cancel, the warning back).
  useEffect(() => {
    if (simplifyRun) {
      setSelectedTextId(null)
      setSelectedGraphicId(null)
      return
    }
    if (!thinLineShown || issueCheckRunning || !issueGraphicId) return
    setSelectedTextId(null)
    setSelectedGraphicId(issueGraphicId)
  }, [thinLineShown, issueCheckRunning, issueGraphicId, simplifyRun !== null])
  // A selected object's frame and corner handles: the gizmo blue normally, the
  // warning orange while the design is too large for embroidery (as last
  // measured on deselect, once the session's first warning has shown), and
  // during a guided resize green or orange live, by whether the object fits the
  // hoop frame at its current size — or, for several objects, by whether the
  // group does (groupTooLarge). With the thin-line warning up the design can't
  // be stitched either, so it's warning orange throughout, like too large —
  // whichever object of the design is selected.
  // While "Max. size for embroidery" shows, the frame wears its blue —
  // whatever the status — and only then eases to the status colour.
  // A lone object's green lasts as long as its "good size" badge
  // (singleRecovered), then eases back to blue with it.
  const [singleRecovered, setSingleRecovered] = useState(false)

  // Print: an upload enlarged past the size its pixels print sharp at
  // (MIN_PRINT_DPI) — no stop, it grows freely, as a design past embroidery's
  // hoop frame does, with the same details: the green guide and snap while
  // resizing (hoopScale), the orange "too large" message in the bottom row's
  // place (live mid-resize), orange frame and handles, selected and held
  // selected, no editor bar, add to basket refused with a shake. The selected
  // upload's if it's one of them, else the topmost. Its ratio is how far
  // "Fit to good size" shrinks it.
  const printTooLarge = (() => {
    if (effectivePrintTechnique === "embroidery") return null
    const boundary = productData?.printAreas.find(pa => pa.id === currentPrintAreaId)?.boundary
    if (!boundary) return null
    const over = visibleGraphicElements
      .filter(g => g.pixelWidth && g.width > 0)
      .map(g => ({ g, ratio: ((printMaxWidthMm(g.pixelWidth!) / boundary.width) * 100) / g.width }))
      .filter(({ ratio }) => ratio < 1 - PRINT_TOO_LARGE_TOLERANCE)
      .sort((a, b) => b.g.z - a.g.z)
    const hit = over.find(({ g }) => g.id === selectedGraphicId) ?? over[0]
    if (!hit) return null
    return { id: hit.g.id, ratio: hit.ratio }
  })()
  const printTooLargeId = printTooLarge?.id ?? null
  // Brought back to its sharp size (resized or "Fit to good size"), the
  // message goes and the bottom row comes straight back: no green "good
  // size" message in print. Only the frame and handles stay green for
  // RECOVERED_GOOD_SIZE_MS. Not when the upload was removed, or the view or
  // technique changed under it.
  const [printRecovered, setPrintRecovered] = useState(false)
  const prevPrintTooLargeRef = useRef<string | null>(null)
  useEffect(() => {
    const prev = prevPrintTooLargeRef.current
    prevPrintTooLargeRef.current = printTooLargeId
    if (printTooLargeId) setPrintRecovered(false)
    else if (prev && visibleGraphicElements.some(g => g.id === prev)) setPrintRecovered(true)
  }, [printTooLargeId])
  useEffect(() => {
    if (!printRecovered) return
    const timer = setTimeout(() => setPrintRecovered(false), RECOVERED_GOOD_SIZE_MS)
    return () => clearTimeout(timer)
  }, [printRecovered])
  useEffect(() => {
    setPrintRecovered(false)
  }, [effectivePrintTechnique, currentPrintAreaId])
  // "Fit to good size": shrinks that upload about its centre to the size it
  // prints sharp at, eased as embroidery's "Fit to best size" (the overshoot
  // goes smaller, never past the limit).
  const fitToPrintSize = () => {
    if (!printTooLarge || fitAnimRef.current) return
    const { id, ratio } = printTooLarge
    const g = visibleGraphicElements.find(el => el.id === id)
    if (!g) return
    const start = { w: g.width, h: g.height }
    const cx = g.x + g.width / 2
    const cy = g.y + g.height / 2
    const t0 = performance.now()
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / FIT_TO_HOOP_MS)
      const s = 1 + (ratio - 1) * fitEaseOutBack(p)
      const w = start.w * s
      const h = start.h * s
      setGraphicElements(prev =>
        prev.map(el =>
          el.id === id ? { ...el, x: cx - w / 2, y: cy - h / 2, width: w, height: h } : el
        )
      )
      fitAnimRef.current = p < 1 ? requestAnimationFrame(step) : 0
    }
    fitAnimRef.current = requestAnimationFrame(step)
  }
  // The print tone of the selected upload: orange while it's the one too
  // large, green for a while once it's back at a good size.
  const printTone =
    selectedGraphicId && selectedGraphicId === printTooLargeId
      ? ("orange" as const)
      : selectedGraphicId && printRecovered
        ? ("green" as const)
        : null

  const selectionTone: "blue" | "orange" | "green" = embroideryMaxSizeTone || movingLoneDesign
    ? "blue"
    : thinLineShown
    ? "orange"
    : resizeFitsHoop !== null
      ? resizeFitsHoop
        ? singleRecovered
          ? "green"
          : "blue"
        : "orange"
      : groupTooLarge !== null
        ? groupTooLarge
          ? "orange"
          : "green"
      : effectivePrintTechnique === "embroidery" && embroideryTooLarge && embroiderySizeWarned
        ? "orange"
        : (printTone ?? "blue")
  // The ring reads its colour from --selection-tone, set on the object
  // (selectionToneStyle) so tone changes can ease.
  const selectionFrameShadow = "0 0 0 1px var(--selection-tone)"
  const selectionToneStyle = {
    "--selection-tone": SELECTION_TONE[selectionTone].hex,
    transition: SELECTION_FRAME_TRANSITION,
  } as CSSProperties
  const cornerHandleColor = SELECTION_TONE[selectionTone].handle

  // The explanation goes with the warning it explains.
  useEffect(() => {
    if (!thinLineShown) setThinLineHelpOpen(false)
  }, [thinLineShown])
  // A design with an issue is only judged by the check behind "Creating
  // preview": while that runs, whatever the badges said before — a good size,
  // the last issue verdict — may no longer hold, so none of them shows until
  // the result is in (too large, or the issue again).
  const designCheckPending = hasThinLineDesign && embroideryLoading
  // An added design is placed where the combination still fits, so there's
  // nothing to confirm: no green badge until the combination has been too
  // large again.
  const [goodSizeMuted, setGoodSizeMuted] = useState(false)
  const designCount = designEls.length
  const prevDesignCountRef = useRef(designCount)
  useEffect(() => {
    if (designCount > prevDesignCountRef.current) setGoodSizeMuted(true)
    prevDesignCountRef.current = designCount
    setSingleRecovered(false)
  }, [designCount])
  useEffect(() => {
    if (embroiderySizeStatus === "too-large") setGoodSizeMuted(false)
  }, [embroiderySizeStatus])
  // Only coming back from too large: a lone design resized within the hoop
  // frame all along has nothing to confirm.
  const wasTooLargeRef = useRef(false)
  if (embroiderySizeStatus === "too-large") wasTooLargeRef.current = true
  useEffect(() => {
    if (!isCombination && resizeFitsHoop === true && wasTooLargeRef.current) {
      setSingleRecovered(true)
      wasTooLargeRef.current = false
    }
  }, [isCombination, resizeFitsHoop])
  useEffect(() => {
    if (embroideryShown || embroiderySizeStatus === "too-large") setSingleRecovered(false)
  }, [embroideryShown, embroiderySizeStatus])
  // Said once, then it eases out (the badge's own exit).
  useEffect(() => {
    if (!singleRecovered) return
    const timer = setTimeout(() => setSingleRecovered(false), RECOVERED_GOOD_SIZE_MS)
    return () => clearTimeout(timer)
  }, [singleRecovered])
  // The green badge gives way to the thin-line warning the moment it arrives.
  // A lone design is held to the max. design size, so it's only green when
  // brought back within the hoop frame from past it.
  const sizeBadgeStatus = designCheckPending
    ? null
    : embroiderySizeStatus === "good" &&
        (thinLineShown || (!isCombination && !singleRecovered) || goodSizeMuted)
      ? null
      : embroiderySizeStatus
  // A lone design (text or graphic) under "Design too large for embroidery"
  // stays selected: tapping away doesn't deselect it until it fits. Under the
  // thin-line or too-complex warning any selected design stays selected too,
  // until the issue is gone (switched to standard print, or the graphic
  // removed). Read by the deselect handlers, so a ref.
  // In print, the upload past its sharp size the same way.
  selectionLockedRef.current =
    ((!!selectedTextId || !!selectedGraphicId) &&
      (thinLineShown || (!isCombination && sizeBadgeStatus === "too-large"))) ||
    (!!selectedGraphicId && selectedGraphicId === printTooLargeId)
  // And it's selected as soon as the warning shows, if it isn't already — so
  // it can be moved, resized, rotated or removed straight away.
  const loneTooLargeId =
    !isCombination && sizeBadgeStatus === "too-large"
      ? (designEls[0]?.id ?? null)
      : printTooLargeId
  useEffect(() => {
    if (!loneTooLargeId || selectedTextId || selectedGraphicId) return
    const isText = visibleTextElements.some(t => t.id === loneTooLargeId)
    setSelectedTextId(isText ? loneTooLargeId : null)
    setSelectedGraphicId(isText ? null : loneTooLargeId)
  }, [loneTooLargeId, selectedTextId, selectedGraphicId])
  // A warning on the canvas means the design can't be embroidered as it is, so
  // add to basket is refused — and each try shakes the warning
  // (embroideryShakeSignal) instead.
  // An upload past its sharp size in print too.
  const embroideryBlocksBasket =
    thinLineShown || sizeBadgeStatus === "too-large" || printTooLargeId !== null
  // A selected design gets no editor bar while a warning is up (any but the
  // green badge) — the warning holds the top of the canvas instead. A
  // selected text keeps its bar, except under "too large".
  // While a resize is held with a size message up — too large, or the green
  // "good size" it snaps to — no editor bar either: it comes once the handle
  // is let go.
  const sizeMessageResize =
    resizingElId !== null && (sizeBadgeStatus !== null || printTooLargeId !== null)
  // The image panel actually up: only for a lone selected image, and never in
  // embroidery, which has neither shapes nor effects.
  const imagePanelShown =
    imagePanel &&
    selectedGraphic &&
    !selectedText &&
    // Colours stay in embroidery, on the thread palette.
    (effectivePrintTechnique !== "embroidery" || imagePanel === "colors")
      ? imagePanel
      : null
  // On mobile the "Edit image" sheet takes the bar's place while it's up, as
  // the text sheet does.
  const graphicEditorBarShown =
    !!selectedGraphicId &&
    !selectedText &&
    !embroideryBlocksBasket &&
    !sizeMessageResize &&
    !(isDlgMobile && imagePanel)
  // What the canvas badges stack under while it holds the top spot.
  // A text keeps its bar, except under "Design too large for embroidery" (as
  // an image loses its own under any warning), or resized with a size
  // message up.
  const textEditorBarShown =
    !!selectedText && sizeBadgeStatus !== "too-large" && !sizeMessageResize
  const editorBarShown = graphicEditorBarShown || textEditorBarShown
  const embroideryBadgeStack = editorBarShown
    ? ("editor-bar" as const)
    : embroideryLoading && designBbox
      ? ("loader" as const)
      : null
  const [embroideryShakeSignal, setEmbroideryShakeSignal] = useState(0)

  // Embroidery clamps the design to the hoop frame; warn when that shrinks it by >20%.
  const embroiderySizeWarning = effectivePrintTechnique === "embroidery" && embroideryScale < 0.8

  // Flatten the current print area's text + graphics into a single PNG when the
  // print-technique modal opens (combines text and graphic like dock-change).
  useEffect(() => {
    // Flatten when the technique modal is open OR embroidery is the live
    // technique (so the stitched preview can render on the canvas).
    const wantPreview = printTechniqueOpen || effectivePrintTechnique === "embroidery"
    if (!wantPreview) {
      setDesignDataUrl(null)
      setEmbroiderySrc(null)
      lastEmbroiderySrcRef.current = null
      lastEmbroiderySigRef.current = null
      setEmbroideryRenderedUrl(null)
      setDesignBbox(null)
      setPreviewLoading(false)
      setEmbroiderySettling(false)
      setEmbroideryRenderStale(false)
      return
    }
    // On the canvas, don't regenerate while an element is selected, being
    // edited or dragged — the live element is shown instead of the stitched
    // overlay. Deselecting runs this again: if the appearance is unchanged the
    // existing render is reused and shows at once; otherwise it goes stale and
    // the loader shows until the new render lands.
    if (!printTechniqueOpen && (isManipulating || editingTextId || elementSelected)) {
      return
    }
    // Appearance changed (not just a move) — a new stitched render is needed, so
    // flag it stale up front to show the spinner immediately.
    if (embroiderySignature !== lastEmbroiderySigRef.current) {
      setEmbroideryRenderStale(true)
    }
    let cancelled = false
    if (printTechniqueOpen) {
      setEmbroideryRenderedUrl(null)
      setPreviewLoading(true)
    }
    const loadingTimer = setTimeout(() => {
      if (!cancelled) setPreviewLoading(false)
    }, 900)

    const loadImage = (src: string) =>
      new Promise<HTMLImageElement>((res, rej) => {
        const im = new Image()
        im.crossOrigin = "anonymous"
        im.onload = () => res(im)
        im.onerror = rej
        im.src = src
      })

    // What gets stitched is always on thread colours — also in the technique
    // dialog's close-up, shown before the switch has moved the design there.
    // (DTF prints in full colour and keeps its own.)
    const stitchRecolors = (g: { src: string; recolors?: Recolor[] }) => {
      const artwork = artworkColors[g.src]
      return artwork && !dtf ? recolorsOnThreads(artwork, g.recolors) : g.recolors
    }
    const flatten = async () => {
      const graphics = visibleGraphicElements
      const texts = visibleTextElements.map(t =>
        dtf || isThreadColor(t.color) ? t : { ...t, color: nearestThreadColor(t.color) }
      )
      // Normalize to zoom-1 so the rendered design (designBbox fractions) is
      // zoom-independent and matches the flat text (which renders at fontSize*zoom).
      const baseW = printAreaPxSize.width / zoom
      const baseH = printAreaPxSize.height / zoom
      if ((texts.length === 0 && graphics.length === 0) || baseW <= 1 || baseH <= 1) {
        if (!cancelled) {
          setDesignDataUrl(null)
          setEmbroiderySrc(null)
          lastEmbroiderySrcRef.current = null
          lastEmbroiderySigRef.current = null
          setDesignBbox(null)
          setEmbroiderySettling(false)
          setEmbroideryRenderStale(false)
        }
        return
      }
      // Render the design at a higher resolution than the on-screen print area so
      // the close-up preview stays crisp and large (the editor px size is tiny).
      const RENDER_TARGET = 900
      // Cap the canvas at RENDER_TARGET (no max(1,…)) so a zoomed-in print area
      // doesn't blow the measure pass up to thousands of pixels.
      const scale = RENDER_TARGET / Math.max(baseW, baseH)
      const W = Math.round(baseW * scale)
      const H = Math.round(baseH * scale)
      // Each text's own face, loaded before it's drawn: fonts.ready alone
      // resolves while a Google Fonts stylesheet is still on its way (no face
      // is pending yet), and the canvas then stitched the text in a fallback
      // serif — kept, since the render is cached by its signature.
      await Promise.all(
        texts.map(async t => {
          await loadFont(t.fontFamily)
          await document.fonts.load(
            `${t.italic ? "italic " : ""}${t.bold ? 700 : 400} 16px "${t.fontFamily}"`
          )
        })
      ).catch(() => {})
      try {
        await document.fonts.ready
      } catch {}
      if (cancelled) return
      const canvas = document.createElement("canvas")
      canvas.width = W
      canvas.height = H
      const ctx = canvas.getContext("2d")
      if (!ctx) return
      // Draw in the shared stacking order (z) so the stitched render matches the
      // editor's layering. Positions are rounded so a pure move yields a
      // byte-identical crop (the stitched render is then reused, not regenerated).
      const ordered = [
        ...texts.map(t => ({ kind: "text" as const, el: t })),
        ...graphics.map(g => ({ kind: "graphic" as const, el: g })),
      ].sort((a, b) => a.el.z - b.el.z)
      for (const item of ordered) {
        if (item.kind === "text") {
          const t = item.el
          ctx.fillStyle = t.color
          const fontSize = t.fontSize * scale
          ctx.font = `${t.italic ? "italic " : ""}${t.bold ? 700 : 400} ${fontSize}px "${t.fontFamily}"`
          // On the DOM text's baseline (lineBaseline), so the stitched render
          // and the shine's mask sit exactly on the letters.
          const baseline = lineBaseline(ctx, fontSize)
          ctx.textBaseline = "alphabetic"
          const x = Math.round((t.x / 100) * W)
          let y = (t.y / 100) * H
          // Align each line within the block's widest line, matching the DOM box
          // (left at x, width = max-content, text-align applied).
          const lines = t.content.split("\n")
          const lineWidths = lines.map(l => ctx.measureText(l).width)
          const blockWidth = Math.max(0, ...lineWidths)
          const align = t.textAlign ?? "left"
          const rotation = t.rotation ?? 0
          if (rotation) {
            const cx = x + blockWidth / 2
            const cy = y + (lines.length * fontSize) / 2
            ctx.save()
            ctx.translate(cx, cy)
            ctx.rotate((rotation * Math.PI) / 180)
            ctx.translate(-cx, -cy)
          }
          lines.forEach((line, i) => {
            const dx =
              align === "center"
                ? (blockWidth - lineWidths[i]) / 2
                : align === "right"
                  ? blockWidth - lineWidths[i]
                  : 0
            const lx = Math.round(x + dx)
            ctx.fillText(line, lx, Math.round(y + baseline))
            if (t.underline && lineWidths[i] > 0) {
              const uy = Math.round(y + fontSize * 0.92)
              ctx.fillRect(lx, uy, Math.round(lineWidths[i]), Math.max(1, Math.round(fontSize / 16)))
            }
            y += fontSize
          })
          if (rotation) ctx.restore()
        } else {
          const g = item.el
          // With its colour swaps, so the stitches take the chosen colours.
          const img = await renderRecolor(g.src, stitchRecolors(g))
            .then(loadImage)
            .catch(() => null)
          if (!img) continue
          const gx = Math.round((g.x / 100) * W)
          const gy = Math.round((g.y / 100) * H)
          const gw = Math.round((g.width / 100) * W)
          const gh = Math.round((g.height / 100) * H)
          drawPlacedGraphic(ctx, img, g, gx, gy, gw, gh)
        }
      }
      // Crop to the design's content bounding box.
      const { data } = ctx.getImageData(0, 0, W, H)
      let minX = W,
        minY = H,
        maxX = 0,
        maxY = 0,
        found = false
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
          if (data[(y * W + x) * 4 + 3] > 10) {
            found = true
            if (x < minX) minX = x
            if (x > maxX) maxX = x
            if (y < minY) minY = y
            if (y > maxY) maxY = y
          }
      if (!found) {
        if (!cancelled) {
          setDesignDataUrl(null)
          setEmbroiderySrc(null)
          lastEmbroiderySrcRef.current = null
          lastEmbroiderySigRef.current = null
          setDesignBbox(null)
          setEmbroiderySettling(false)
          setEmbroideryRenderStale(false)
        }
        return
      }
      const cw = maxX - minX + 1
      const ch = maxY - minY + 1
      const cropped = document.createElement("canvas")
      cropped.width = cw
      cropped.height = ch
      cropped.getContext("2d")!.drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch)
      if (cancelled) return
      const url = cropped.toDataURL("image/png")
      setDesignDataUrl(url)
      // Bounding box as fractions of the print area, for accurate placement.
      const fx = minX / W,
        fy = minY / H,
        fw = cw / W,
        fh = ch / H
      setDesignBbox({ x: fx, y: fy, w: fw, h: fh })
      // Position has now settled at the final spot.
      setEmbroiderySettling(false)
      // Only feed a new image to the embroidery renderer when the appearance
      // changed — a pure move keeps the same render (it just repositions, and
      // is therefore not stale).
      // DTF also re-renders when the zoom passes a step: its design is drawn
      // flat into the render, so it has to be sharp at the zoom it's seen at.
      if (
        embroiderySignature !== lastEmbroiderySigRef.current ||
        (dtf && dtfZoomStep !== lastDtfZoomStepRef.current)
      ) {
        lastDtfZoomStepRef.current = dtfZoomStep
        // Re-render ONLY the design region at a high, size-independent target
        // resolution. The first pass scales to the whole print area, so a small
        // design lands on few pixels and the stitch effect looks rough; here the
        // design's long edge is normalised to ~TARGET_HI px so the embroidery
        // renderer always gets a crisp, well-sized source. DTF goes further:
        // the design's on-screen size at the current zoom step, in device
        // pixels (up to DTF_MAX_RENDER_PX), as the design is shown flat.
        const designLongPx = Math.max(fw * baseW, fh * baseH)
        const TARGET_HI = dtf
          ? Math.min(
              DTF_MAX_RENDER_PX,
              Math.max(620, designLongPx * dtfZoomStep * (window.devicePixelRatio || 1))
            )
          : 620
        const scaleHi = Math.min(
          dtf ? 40 * MAX_ZOOM : 40,
          Math.max(1, TARGET_HI / Math.max(designLongPx, 1))
        )
        const WF = baseW * scaleHi
        const HF = baseH * scaleHi
        const cropW = Math.max(1, Math.round(fw * WF))
        const cropH = Math.max(1, Math.round(fh * HF))
        const hi = document.createElement("canvas")
        hi.width = cropW
        hi.height = cropH
        const hctx = hi.getContext("2d")
        if (hctx) {
          hctx.imageSmoothingEnabled = true
          hctx.imageSmoothingQuality = "high"
          hctx.translate(-fx * WF, -fy * HF)
          // Same stacking (z) and rotation as the first pass and the editor:
          // this is the image that gets stitched, so its layer order is what
          // the preview shows.
          for (const item of ordered) {
            if (item.kind === "graphic") {
              const g = item.el
              const img = await renderRecolor(g.src, stitchRecolors(g))
                .then(loadImage)
                .catch(() => null)
              if (!img) continue
              const gx = Math.round((g.x / 100) * WF)
              const gy = Math.round((g.y / 100) * HF)
              const gw = Math.round((g.width / 100) * WF)
              const gh = Math.round((g.height / 100) * HF)
              drawPlacedGraphic(hctx, img, g, gx, gy, gw, gh)
              continue
            }
            const t = item.el
            hctx.fillStyle = t.color
            const fs = t.fontSize * scaleHi
            hctx.font = `${t.italic ? "italic " : ""}${t.bold ? 700 : 400} ${fs}px "${t.fontFamily}"`
            const baseline = lineBaseline(hctx, fs)
            hctx.textBaseline = "alphabetic"
            const x = Math.round((t.x / 100) * WF)
            let y = (t.y / 100) * HF
            const lines = t.content.split("\n")
            const lineWidths = lines.map(l => hctx.measureText(l).width)
            const blockWidth = Math.max(0, ...lineWidths)
            const align = t.textAlign ?? "left"
            const rotation = t.rotation ?? 0
            if (rotation) {
              const cx = x + blockWidth / 2
              const cy = y + (lines.length * fs) / 2
              hctx.save()
              hctx.translate(cx, cy)
              hctx.rotate((rotation * Math.PI) / 180)
              hctx.translate(-cx, -cy)
            }
            lines.forEach((line, i) => {
              const dx =
                align === "center"
                  ? (blockWidth - lineWidths[i]) / 2
                  : align === "right"
                    ? blockWidth - lineWidths[i]
                    : 0
              const lx = Math.round(x + dx)
              hctx.fillText(line, lx, Math.round(y + baseline))
              if (t.underline && lineWidths[i] > 0) {
                const uy = Math.round(y + fs * 0.92)
                hctx.fillRect(lx, uy, Math.round(lineWidths[i]), Math.max(1, Math.round(fs / 16)))
              }
              y += fs
            })
            if (rotation) hctx.restore()
          }
        }
        if (cancelled) return
        lastEmbroiderySigRef.current = embroiderySignature
        const nextSrc = hctx ? hi.toDataURL("image/png") : url
        if (nextSrc === lastEmbroiderySrcRef.current) {
          // Identical stitched source — EmbroideryPreview won't re-render, so its
          // onRendered won't fire. Clear the spinner here (the existing render is
          // still valid).
          setEmbroideryRenderStale(false)
        } else {
          lastEmbroiderySrcRef.current = nextSrc
          setEmbroiderySrcScale(hctx ? scaleHi : scale)
          setEmbroiderySrcBaseW(baseW)
          setEmbroiderySrc(nextSrc)
        }
      } else {
        setEmbroideryRenderStale(false)
      }
    }

    void flatten()
    return () => {
      cancelled = true
      clearTimeout(loadingTimer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // NOTE: printAreaPxSize is intentionally NOT a dependency — the embroidery
    // overlay is positioned by fractions and scales with the print-area box via
    // CSS, so it must not re-flatten on zoom (that was the zoom lag).
  }, [
    printTechniqueOpen,
    printTechnique,
    embroiderySupported,
    designSignature,
    embroiderySignature,
    isManipulating,
    editingTextId,
    elementSelected,
    dtfZoomStep,
    artworkColors,
  ])

  // When switching views (print areas), clear any stale selection / editing
  // that points to an element that doesn't live in the new print area.
  useEffect(() => {
    if (!selectedTextId) return
    const t = textElements.find(x => x.id === selectedTextId)
    if (!t || t.printAreaId !== currentPrintAreaId) {
      setSelectedTextId(null)
      setEditingTextId(null)
      setTextColorPanelOpen(false)
      setFontPanelOpen(false)
      setCurvePanelOpen(false)
    }
  }, [currentPrintAreaId, selectedTextId, textElements])

  useEffect(() => {
    if (!selectedGraphicId) return
    const g = graphicElements.find(x => x.id === selectedGraphicId)
    if (!g || g.printAreaId !== currentPrintAreaId) setSelectedGraphicId(null)
  }, [currentPrintAreaId, selectedGraphicId, graphicElements])

  useEffect(() => {
    const el = printAreaBoxRef.current
    if (!el) return
    const update = () => {
      const r = el.getBoundingClientRect()
      setPrintAreaPxSize(prev =>
        prev.width === r.width && prev.height === r.height
          ? prev
          : { width: r.width, height: r.height }
      )
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    window.addEventListener("resize", update)
    return () => {
      ro.disconnect()
      window.removeEventListener("resize", update)
    }
    // `currentPrintAreaId` is included so this re-runs once the catalogue loads
    // asynchronously and the print-area box actually mounts — otherwise the
    // observer never attaches and printAreaPxSize stays 0 (no embroidery render).
    // It's a stable string (unlike printAreaOverlay, a fresh object each render).
  }, [productId, activeViewId, currentPrintAreaId])
  // Measures a text run's pixel width at the given fontSize/fontFamily.
  const measureTextWidth = (text: string, fontSize: number, fontFamily: string) => {
    if (typeof document === "undefined") return 0
    const canvas = document.createElement("canvas")
    const ctx = canvas.getContext("2d")
    if (!ctx) return 0
    ctx.font = `${fontSize}px "${fontFamily}"`
    return ctx.measureText(text || " ").width
  }
  // Measures a multi-line text block; width = widest line, height = lines * fontSize (leading-none).
  const measureTextBox = (text: string, fontSize: number, fontFamily: string) => {
    const lines = (text || " ").split("\n")
    let width = 0
    for (const line of lines) {
      width = Math.max(width, measureTextWidth(line || " ", fontSize, fontFamily))
    }
    return { width, height: lines.length * fontSize }
  }
  const MIN_TEXT_FONT_SIZE = 1
  const MIN_GRAPHIC_WIDTH_PCT = 5
  // Embroidery: the drag may go below the minimum stitchable size and jump
  // back on release, so the usual 5% floor (about that size on a T-shirt)
  // gives way to this one.
  const MIN_GRAPHIC_WIDTH_PCT_EMBROIDERY = 1

  /**
   * The largest stored font size at which the selected text still fits the
   * print area — the far end of the size control's travel, so dragging to it
   * fills the area instead of overshooting an arbitrary constant.
   *
   * Both sides are taken in LAYOUT px — the glyph box the element actually
   * renders (textGlyphBox, which already knows how a curved run is measured)
   * against the print area's own offsetWidth/Height. Neither carries the
   * canvas' fit transform or the designer zoom, so nothing has to be divided
   * back out: an earlier version compared canvas font metrics against a
   * getBoundingClientRect and came out short by the canvas scale, bounding the
   * slider at 148 where 183 fits. Measuring the glyphs rather than the wrapper
   * also keeps the 4px the editing box pads itself by out of the arithmetic.
   *
   * Scale-invariant, so the current size is only a reference point: the glyph
   * box grows in proportion with it, and the ratio that fills the area does not.
   */
  const measureMaxFontSize = () => {
    const id = selectedTextId
    if (!id) return MAX_FONT_SIZE
    const pa = printAreaBoxRef.current
    const el = textElementsRef.current.find(t => t.id === id)
    if (!pa || !el?.fontSize) return MAX_FONT_SIZE
    const g = textGlyphBox(el, el.textPath ?? null)
    const paW = pa.offsetWidth
    const paH = pa.offsetHeight
    if (g.w <= 0 || g.h <= 0 || paW <= 0 || paH <= 0) return MAX_FONT_SIZE
    const s = Math.min(paW / g.w, paH / g.h)
    return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE + 1, Math.floor(el.fontSize * s)))
  }

  /**
   * When that bound is republished.
   *
   * It is a fact about the current string, so it genuinely moves as characters
   * are added — but pushing it out on every keystroke is what made the control
   * feel unstable: the range shifted under a hand that had not touched it,
   * sliding the thumb and changing what one step was worth. So it settles: a
   * pause in the typing, or immediately whenever the text is not being edited
   * at all, which covers picking another element, switching product or view,
   * zooming, and the font finishing loading.
   */
  const MAX_SIZE_SETTLE_MS = 400
  const [maxFontSize, setMaxFontSize] = useState(MAX_FONT_SIZE)
  useEffect(() => {
    const apply = () => {
      const next = measureMaxFontSize()
      setMaxFontSize(next)
      // Bring the size itself down with the bound, so the handle never sits at
      // the end of its travel describing a text that is larger than the end
      // means. Only the size — the position is left alone, since this can land
      // mid-sentence and shoving the box across the print area under a caret
      // that is still being typed into would be its own kind of wrong. Anything
      // still hanging out is fitted when the edit ends.
      setTextElements(prev =>
        prev.map(t =>
          t.id === selectedTextId && t.fontSize > next ? { ...t, fontSize: next } : t
        )
      )
    }
    if (!editingTextId) {
      apply()
      return
    }
    const timer = window.setTimeout(apply, MAX_SIZE_SETTLE_MS)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedTextId,
    editingTextId,
    selectedText?.content,
    selectedText?.fontFamily,
    selectedText?.bold,
    selectedText?.italic,
    selectedText?.textPath,
    selectedText?.rotation,
    fontCaps,
    printAreaPxSize.width,
    printAreaPxSize.height,
    zoom,
  ])

  /**
   * The size gesture is over — settle the text back inside the print area.
   *
   * Deliberately on release, not on every value the slider passes through. The
   * fit scales an over-sized element down, so running it live turned a drag
   * into a fight: the handle grew the text, the fit shrank it, and it flickered
   * between the two several times a second. A graphic being resized doesn't
   * behave that way — it follows the pointer out past the edge (clipped to the
   * print area) and is fitted back when let go — and the size slider now
   * matches it. create-omat lands in the same place from the other direction:
   * its restriction runs on history updates, which its engine coalesces rather
   * than emitting per frame.
   */
  const commitTextSize = () => {
    if (!selectedTextId) return
    // A frame first, so the last value the gesture wrote has laid out before
    // the box is measured.
    requestAnimationFrame(() => fitElementAfterRelease("text", selectedTextId))
  }

  // A final pass once editing ends, after the last content has laid out.
  const wasEditingRef = useRef<string | null>(null)
  useEffect(() => {
    const was = wasEditingRef.current
    wasEditingRef.current = editingTextId
    if (was && !editingTextId) {
      requestAnimationFrame(() => fitElementAfterRelease("text", was))
    }
  }, [editingTextId])

  // Per-size selected quantities; total derived from the sum.
  const [sizeQuantities, setSizeQuantities] = useState<Record<string, number>>({})
  const totalSelected = useMemo(
    () => Object.values(sizeQuantities).reduce((a, b) => a + b, 0),
    [sizeQuantities]
  )

  // Reset when color changes
  useEffect(() => {
    setSizeQuantities({})
  }, [activeColorIndex])

  // If the user selects a size while the "no size" flash is still active, end the flash early.
  useEffect(() => {
    if (flashSize && totalSelected > 0) setFlashSize(false)
  }, [flashSize, totalSelected])

  const setSizeQuantity = (size: string, qty: number) => {
    setSizeQuantities(prev => ({ ...prev, [size]: Math.max(0, Math.floor(qty) || 0) }))
  }

  // The trigger never changes: the selection is reported by the CTA's count
  // instead, so the label stays put.
  const sizeButtonLabel = <span className="min-w-0 truncate">Select size &amp; quantity</span>

  // Volume discount as a fraction, from the real scale of the selected product
  // (lib/volume-discount.ts — the scales differ per product type).
  const getDiscountPercentage = (qty: number): number =>
    volumeDiscountPercentage(qty, productId) / 100

  // Print-area pricing follows create-omat's CYO strategy: the first decorated
  // area is billed at the "first" amount and every additional one at the
  // "other" amount, per print technique. Amounts and logic in
  // lib/print-area-pricing.ts. Designs, uploads and texts are free under this
  // strategy — the print area is the cost driver.
  // Deduped by area (two designs on one area bill once) and kept in decoration
  // order, so the cheaper additional-area rate lands on later areas, as in
  // production.
  const decoratedPrintAreaIdList = useMemo(() => {
    const seen: string[] = []
    for (const el of [...textElements, ...graphicElements]) {
      if (!seen.includes(el.printAreaId)) seen.push(el.printAreaId)
    }
    return seen
  }, [textElements, graphicElements])
  const decoratedPrintAreaCount = decoratedPrintAreaIdList.length
  // Named + priced print areas for the price-details breakdown. The catalogue's
  // print areas carry no label of their own, so borrow the name of the view each
  // one belongs to (Front, Back, …), which is what the shop shows.
  const decoratedPrintAreas = useMemo(
    () =>
      printAreaCosts(decoratedPrintAreaIdList, effectivePrintTechnique).map(cost => {
        const area = productData?.printAreas?.find(a => a.id === cost.id)
        const view = productData?.views?.find(v => v.id === area?.defaultViewId)
        return { ...cost, name: view?.name ?? "Print area" }
      }),
    [productData, decoratedPrintAreaIdList, effectivePrintTechnique]
  )
  const decoratedPrintAreaTotal = printAreaTotal(
    decoratedPrintAreaIdList,
    effectivePrintTechnique
  )
  const unitPrice = BASE_PRICE + decoratedPrintAreaTotal
  // Delivery estimate counted from today, not a fixed date. Memoised so it is
  // computed once per mount instead of on every render of this large component.
  // /us: the state delivery is quoted for — starts as the detected one, then
  // follows what the shopper picks in the dialog. Not persisted, as there.
  const [shippingState, setShippingState] = useState(detectedShippingState)
  const [usDeliveryOpen, setUsDeliveryOpen] = useState(false)
  // Default store: "Delivery Information", from the rail's "or faster" and More Actions.
  const [deliveryInfoOpen, setDeliveryInfoOpen] = useState(false)
  const shippingStateName = getUsStateName(shippingState)
  const deliveryWindow = useMemo(
    () => formatDeliveryWindow(new Date(), usStore ? stateExtraDays(shippingState) : 0),
    [usStore, shippingState]
  )
  // Re-measured whenever the name changes: the fade is only applied when the
  // title actually runs past the rail.
  useEffect(() => {
    const el = titleRef.current
    if (!el) return
    const measure = () => setTitleOverflowPx(Math.max(0, el.scrollWidth - el.clientWidth))
    measure()
    // MADE Outer Sans is wider than the fallback, so a first-paint measurement
    // reads "fits" for names that will not. Re-measure once it is in, and
    // whenever the rail resizes.
    document.fonts?.ready.then(measure).catch(() => {})
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [productData?.name])
  const originalPrice = totalSelected > 0 ? unitPrice * totalSelected : unitPrice
  const discountPercent = getDiscountPercentage(totalSelected)
  const discountedPrice = originalPrice * (1 - discountPercent)

  // Per-item price shown in the rail + breakdown.
  const hypoDiscountedUnit = unitPrice * (1 - discountPercent)
  // H3 — the dropdown's tier line names how far the next threshold is, from the
  // same scale that prices the order, so the promise always matches the figure.
  const hypoTierBannerText = (() => {
    const next = nextVolumeDiscountTier(totalSelected, productId)
    if (!next) return `%${Math.round(discountPercent * 100)} off applied`
    return `Add ${next.from - totalSelected} more for %${next.percentage} off`
  })()
  const formatEUR = (n: number) => n.toFixed(2).replace(".", ",")
  // What switching to standard print saves on the design's print areas — the
  // "Print it instead" card's badge. None when it doesn't save anything.
  const printSaving =
    printAreaTotal(decoratedPrintAreaIdList, "embroidery") -
    printAreaTotal(decoratedPrintAreaIdList, "standard")
  const printSavingLabel =
    printSaving > 0 ? `${formatEUR(printSaving)} € cheaper than embroidery` : null

  // Add-to-basket handler shared by the desktop CTA and the mobile size sheet
  // (extracted verbatim from the desktop button's onClick).
  // The design as it stands on the current view, for a thumbnail of the
  // designed product (basket lines, the too-complex popover's print offer).
  const currentDesignSnapshot = () =>
    printAreaOverlay && printAreaPxSize.width > 0 && printAreaPxSize.height > 0
      ? {
          textElements: visibleTextElements.map(t => ({ ...t })),
          graphicElements: visibleGraphicElements.map(g => ({ ...g })),
          printAreaOverlay,
          displayWidth: (printAreaPxSize.width * 100) / printAreaOverlay.width,
          displayHeight: (printAreaPxSize.height * 100) / printAreaOverlay.height,
        }
      : undefined

  // The design issue on show, once its check is done — on the badge at the
  // top, or in the bottom row's place (EmbroideryIssueDock) — and its way
  // out: switching to standard print, which drops the warning with the
  // embroidery.
  const designIssueWarning = thinLineShown && !designCheckPending ? designIssue : null
  // Which version of the issue's way out is on (EMBROIDERY_ISSUE_FLOW): with
  // the instructions, the trash says "Remove" while the warning is up.
  const issueInstructions = EMBROIDERY_ISSUE_FLOW === "instructions"
  const trashLabelled = issueInstructions && designIssueWarning !== null
  // What the bottom dock shows (merged designer, desktop): a design issue, or
  // the size — too large, or a good size again — never both, as an issue
  // mutes the size.
  // "Creating preview" takes the spot first while it runs (EmbroideryPreviewDock).
  const creatingPreview = embroideryLoading && !!designBbox
  // Simplify with AI holds the warning back too, running and under review.
  // In print: an upload past its sharp size.
  const dockedWarning =
    creatingPreview || simplifyRun
      ? null
      : (designIssueWarning ??
        sizeBadgeStatus ??
        (printTooLarge ? "print-too-large" : null))
  // The solutions popover's "Switch to print": closes it and makes the switch
  // at once — the warning leaves with the embroidery. In its place comes
  // only "Switched to standard print", in green (a dock of its own), said for
  // as long as the green "good size" badge (RECOVERED_GOOD_SIZE_MS); then it
  // goes and the bottom row comes back, already on standard print.
  const [printSwitched, setPrintSwitched] = useState(false)
  useEffect(() => {
    if (!printSwitched) return
    const t = setTimeout(() => setPrintSwitched(false), RECOVERED_GOOD_SIZE_MS)
    return () => clearTimeout(t)
  }, [printSwitched])
  const switchToStandardPrint = () => {
    setThinLineHelpOpen(false)
    setPrintSwitched(true)
    setPrintTechnique("standard")
  }
  // The solutions popover's "Simplify with AI": closes it and simplifies the
  // design's graphic at once, without a model and without the AI panel. The
  // design lets go and shines as under "Creating preview", and "Simplifying
  // design for embroidery" takes the bottom row's spot while the image is
  // simplified in the browser (simplifyImage), for SIMPLIFY_RUN_MS.
  // The result is then offered on the canvas — before/after, accept, cancel
  // (simplifyReview) — the graphic keeping its own src until it's accepted,
  // so the design stays as it was (warning and all) if it isn't. Accepted, its
  // new src isn't a mocked issue graphic, so the warning goes and the
  // embroidery check runs again on the result.
  const simplifyWithAI = () => {
    setThinLineHelpOpen(false)
    const graphic =
      graphicElements.find(g => g.id === selectedGraphicId) ??
      visibleGraphicElements.find(g => g.id === issueGraphicId)
    if (!graphic) return
    setSelectedGraphicId(null)
    setSelectedTextId(null)
    const issue = designIssue ?? "too-complex"
    setSimplifyRun({ graphicId: graphic.id, issue, after: null, showBefore: false })
    Promise.all([
      issue === "thin-line" ? thickenLines(graphic.src) : simplifyImage(graphic.src),
      new Promise(resolve => setTimeout(resolve, SIMPLIFY_RUN_MS)),
    ])
      .then(([after]) =>
        setSimplifyRun(run =>
          run?.graphicId === graphic.id && run.after === null ? { ...run, after } : run
        )
      )
      .catch(err => {
        console.error("Simplifying the design failed", err)
        setSimplifyRun(null)
      })
  }
  // Removed meanwhile (the trash, another view's undo …): nothing to offer.
  useEffect(() => {
    if (simplifyRun && !graphicElements.some(g => g.id === simplifyRun.graphicId)) {
      setSimplifyRun(null)
    }
  }, [simplifyRun, graphicElements])
  // Accepted, the result goes through the check ("Creating preview") like any
  // changed design. The bottom row slides out at once — its review look, the
  // zoom alone at the centre, going with it — and stays out until the check
  // is done, then comes back whole.
  const [acceptCheck, setAcceptCheck] = useState<"pending" | "running" | null>(null)
  useEffect(() => {
    if (acceptCheck === "pending") {
      if (creatingPreview) {
        setAcceptCheck("running")
        return
      }
      const t = setTimeout(() => setAcceptCheck(null), ACCEPT_CHECK_START_MS)
      return () => clearTimeout(t)
    }
    if (acceptCheck === "running" && !creatingPreview) setAcceptCheck(null)
  }, [acceptCheck, creatingPreview])
  // Thickened lines reach a little further out than the original's, so a
  // design placed right at the hoop frame would come back "too large". The
  // result is scaled about its centre so its ink keeps the original's size.
  const acceptSimplified = () => {
    if (!simplifyReview) return
    const { graphicId, after } = simplifyReview
    const graphic = graphicElements.find(g => g.id === graphicId)
    if (!graphic || !after) return
    Promise.all([graphicInkFractions(graphic.src), graphicInkFractions(after)]).then(([was, now]) => {
      const k =
        was && now
          ? Math.min(1, (was.r - was.l) / (now.r - now.l), (was.b - was.t) / (now.b - now.t))
          : 1
      setAcceptCheck("pending")
      setCheckArmed(true)
      setGraphicElements(prev =>
        prev.map(g =>
          g.id === graphicId
            ? {
                ...g,
                src: after,
                x: g.x + (g.width * (1 - k)) / 2,
                y: g.y + (g.height * (1 - k)) / 2,
                width: g.width * k,
                height: g.height * k,
              }
            : g
        )
      )
      setSimplifyRun(null)
    })
  }
  const cancelSimplified = () => setSimplifyRun(null)
  const showSimplifyBefore = (showBefore: boolean) =>
    setSimplifyRun(run => (run ? { ...run, showBefore } : run))
  // The warning's "See solutions": opens the popover, or closes it again.
  const toggleThinLineHelp = () => setThinLineHelpOpen(open => !open)
  // Something else in the bottom row's place (desktop): a message, a loader.
  const bottomSpotTaken =
    dockedWarning !== null || creatingPreview || simplifying || acceptCheck !== null || printSwitched
  // The zoom tip (ZoomTipLoupe) sits on the stitched design once nothing else
  // is in the bottom row's place; the row itself stays as it is.
  const zoomTipShown =
    zoomHintOpen &&
    effectivePrintTechnique === "embroidery" &&
    !bottomSpotTaken &&
    embroideryPreviewVisible
  // The tip's "Zoom in".
  const zoomInFromTip = () => {
    setZoomHintOpen(false)
    // A phone zooms by its pinch transform; `zoom` stays 1 there.
    if (isDlgMobile) zoomMobileToPrintArea()
    else stepZoomStop(1)
  }
  // The stitched render at its size on the canvas, for the tip's magnifier.
  const stitchCloseUp =
    designBbox && embroideryRenderedUrl && printAreaPxSize.width > 0
      ? {
          src: embroideryRenderedUrl,
          width: designBbox.w * printAreaPxSize.width,
          height: designBbox.h * printAreaPxSize.height,
        }
      : null
  // On a phone the mobile dock (and the view dots over it) is the bottom row:
  // it makes way for the same messages and loaders, and — having no zoom to
  // leave behind — for Simplify / Fix with AI's review too.
  const mobileDockHidden = mergedDesigner && (bottomSpotTaken || simplifyReview !== null)

  // Add to basket before an embroidery design has been checked (just switched
  // to embroidery, or still selected since it was added or changed): not yet.
  // Like a missing size, the basket points at what's needed first — the canvas
  // edge flashes orange, the design is let go and its check runs. True when
  // that's what happened, so the basket stops there.
  const embroideryCheckFirst = () => {
    if (
      effectivePrintTechnique === "embroidery" &&
      designEls.length > 0 &&
      lastShownEmbroiderySigRef.current !== embroiderySignature
    ) {
      setSelectedTextId(null)
      setSelectedGraphicId(null)
      setEditingTextId(null)
      setCheckArmed(true)
      setCanvasFlash(n => n + 1)
      return true
    }
    return false
  }
  const handleAddToBasket = () => {
    if (addingToBasket || flashSize) return
    // A design embroidery can't take — too large, or too thin lines — isn't
    // added. The warning on the canvas shakes to say why, and that's all:
    // before the size check, so not even the size sheet opens.
    if (embroideryBlocksBasket) {
      setEmbroideryShakeSignal(n => n + 1)
      return
    }
    if (embroideryCheckFirst()) return
    if (totalSelected === 0) {
      // With the dropdown closed, the CTA's most helpful response is to open
      // it — the user's next step, not a reprimand. The red flash is kept for
      // when the sizes are already in front of them.
      if (!sizePopoverOpen) {
        setSizePopoverOpen(true)
        setCtaHoldsLabel(true)
        return
      }
      setFlashSize(true)
      setTimeout(() => setFlashSize(false), 2000)
      return
    }
    if (!productData) return
    const currentApp = appearances[activeColorIndex]
    if (!currentApp) return
    const designSnapshot = currentDesignSnapshot()
    // Proceeding for real — the size sheet's job is done (no-op when closed).
    setSizePopoverOpen(false)
    setAddingToBasket(true)
    setTimeout(() => {
      const newItems: BasketItem[] = Object.entries(sizeQuantities)
        .filter(([, qty]) => qty > 0)
        .map(([size, qty]) => ({
          id: `cart-${Date.now()}-${size}`,
          // Carried so the basket can price each line on ITS product's scale.
          productId,
          productName: productData.name,
          appearanceName: currentApp.name,
          image: currentViewImage || currentApp.image,
          size,
          sizeIndex: sizes.indexOf(size),
          qty,
          price: unitPrice,
          design: designSnapshot,
          // The technique the product was actually configured with — a product
          // that can't be embroidered is standard print whatever the switcher
          // remembers, and the DTF variant only borrows the embroidery flow.
          printTechnique: dtf ? "standard" : effectivePrintTechnique,
        }))
      setBasketItems(prev => mergeIntoBasket(prev, newItems))
      setSizeQuantities({})
      setAddingToBasket(false)
      setMobileSizeSheetOpen(false)
      setBasketOpen(true)
    }, ADD_TO_BASKET_DELAY)
  }

  const colorRowRef = useRef<HTMLDivElement | null>(null)
  const [canScrollColorLeft, setCanScrollColorLeft] = useState(false)
  const [canScrollColorRight, setCanScrollColorRight] = useState(false)
  const [isColorScrollable, setIsColorScrollable] = useState(false)

  const rightSectionRef = useRef<HTMLDivElement | null>(null)

  const [hoveredButton, setHoveredButton] = useState<string | null>(null)
  const [obHovered, setObHovered] = useState<string | null>(null)

  // Button id -> its hover animation. Shared by the dock and the onboarding popup.
  const DOCK_ANIM: Record<string, unknown> = {
    ai: aiImageAnim,
    upload: uploadsAnim,
    text: textAnim,
    templates: templatesAnim,
    graphics: graphicsAnim,
  }
  // Each button's icon Lottie stays mounted from hover-in through the reverse-out
  // (so it can play backwards), then unmounts once that reverse finishes and the
  // static icon returns. Keyed by button id, independent per button.
  const [dockAnimActive, setDockAnimActive] = useState<Record<string, boolean>>({})
  const [obAnimActive, setObAnimActive] = useState<Record<string, boolean>>({})
  const setAnimActive = (
    setter: React.Dispatch<React.SetStateAction<Record<string, boolean>>>,
    key: string,
    on: boolean
  ) => setter(prev => (prev[key] === on ? prev : {...prev, [key]: on}))

  useEffect(() => {
    const checkRightSectionHeight = () => {
      const rightSection = rightSectionRef.current
      if (!rightSection) return

      const height = rightSection.clientHeight
      const shouldScroll = height < 471
      setIsColorScrollable(shouldScroll)
    }

    checkRightSectionHeight()
    window.addEventListener("resize", checkRightSectionHeight)
    return () => window.removeEventListener("resize", checkRightSectionHeight)
  }, [])

  const updateColorScrollButtons = () => {
    const row = colorRowRef.current
    if (!row) return

    const maxScrollLeft = row.scrollWidth - row.clientWidth
    const eps = 1

    setCanScrollColorLeft(row.scrollLeft > eps)
    setCanScrollColorRight(maxScrollLeft > eps && row.scrollLeft < maxScrollLeft - eps)
  }

  useEffect(() => {
    if (!isColorScrollable) return

    const row = colorRowRef.current
    if (!row) return

    updateColorScrollButtons()

    const onScroll = () => updateColorScrollButtons()
    row.addEventListener("scroll", onScroll, { passive: true })

    const onResize = () => updateColorScrollButtons()
    window.addEventListener("resize", onResize)

    const hasRO = typeof (window as any).ResizeObserver !== "undefined"
    const ro: ResizeObserver | null = hasRO
      ? new ResizeObserver(() => {
          requestAnimationFrame(() => updateColorScrollButtons())
        })
      : null

    if (ro) {
      ro.observe(row)
      Array.from(row.children).forEach((child) => {
        if (child instanceof HTMLElement) ro.observe(child)
      })
    }

    return () => {
      row.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onResize)
      ro?.disconnect()
    }
  }, [isColorScrollable, productData])

  const scrollColorByPx = (dx: number) => {
    const row = colorRowRef.current
    if (!row) return
    row.scrollBy({ left: dx, behavior: "smooth" })
  }

  const selectedColor = productImages[activeColorIndex]?.alt ?? ""

  // Price-details content, rendered in two places: the companion panel while
  // the size sheet is open, and a modal when it is closed (there is no sheet to
  // sit beside then). Defined once so the two can never drift apart.
  const priceDetailsContent = (
    <>
    <div className="flex-1 overflow-y-auto">
      {/* Your Product */}
      <div className="border-b border-neutral-200">
        <div className="px-6 pb-4">
          {/* The garment on its own, before decoration. */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              {currentAppearance?.image && (
                <span className="shrink-0 rounded-sm bg-[var(--sprd-neutral-100)] p-1">
                  <img src={currentAppearance.image} alt="" className="w-9 object-contain" />
                </span>
              )}
              <p className="text-sm font-regular">Product base price</p>
            </div>
            <span className="text-sm">{formatEUR(BASE_PRICE)} €</span>
          </div>
        </div>
      </div>
      {/* Printing Costs — one row per decorated print area,
          named after the view it sits on. */}
      {decoratedPrintAreas.length > 0 && (
        <div className="border-b border-neutral-200 px-6 py-4">
          {/* One self-explaining row per area — "Front printing cost" — rather
              than a heading with the view names indented under it, matching the
              volume-discount calculator's list. The help link rides on the
              first row as a "?": the kit has no question-mark glyph
              (InfoCircle/InformationCircle are both an "i"), so it is drawn as
              a circled character, and repeated per row — every area is priced
              the same way, so every row can ask why. */}
          <div className="space-y-1">
            {decoratedPrintAreas.map(area => (
              <div
                key={area.id}
                className="flex items-center justify-between gap-3"
              >
                <span className="flex min-w-0 items-center gap-2 text-sm">
                  {area.name}{" "}
                  {effectivePrintTechnique === "embroidery"
                    ? "embroidery cost"
                    : "printing cost"}
                  <a
                    href="https://help.spreadshirt.com/hc/en-gb/articles/207153579"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={
                      effectivePrintTechnique === "embroidery"
                        ? "Learn more about embroidery costs"
                        : "Learn more about printing costs"
                    }
                    title="Learn more"
                    className="flex size-[18px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--sprd-neutral-100)] text-[12px] leading-none font-semibold text-[var(--sprd-neutral-700)] hover:bg-[var(--sprd-neutral-200)] hover:text-black"
                  >
                    ?
                  </a>
                </span>
                {/* Production prints "Free" for a zero-cost
                    area (PriceDetailRow). */}
                <span className="text-sm">
                  {area.price === 0 ? "Free" : `${formatEUR(area.price)} €`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* No "Design Prices" section: the designs themselves carry no
          surcharge — the cost is per print area, listed above. */}
    </div>
    {/* Total — the single-item line always precedes it, so the per-item price
        stays readable however many products are selected (production only
        showed it while a discount applied). */}
    {/* No border-t of its own: every section above ends in a border-b, so the
        separator is already there — two would read as a 2px rule. */}
    <div className="flex flex-shrink-0 flex-col gap-2.5 px-6 py-6">
      {/* Only once there is more than one product: with a single item the row
          below already states the same figure. Discount or not. */}
      {totalSelected > 1 && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <p className="text-[14px] font-medium text-[var(--sprd-neutral-600)]">Per item</p>
          <div className="flex items-center gap-2">
            {discountPercent > 0 && (
              <span className="text-[14px] leading-none text-[#6A6A6A] line-through">
                {formatEUR(unitPrice)} €
              </span>
            )}
            {/* Red exactly while the struck original is beside it, as in the
                size sheet's "Per item" row. */}
            <span
              className={`pr-1 ${
                discountPercent > 0 ? "font-semibold text-red-600" : ""
              }`}
            >
              {formatEUR(hypoDiscountedUnit)} €
            </span>
          </div>
        </div>
      )}
      <div className="flex items-start justify-between gap-3">
        <p className="text-[14px] font-medium text-[var(--sprd-neutral-600)]">
          {totalSelected > 1
            ? `TOTAL (${totalSelected} items)`
            : "Per item"}
        </p>
        {/* The percentage sits under the figures rather than between them —
            wedged in the middle it broke the struck-through/actual pairing. */}
        <span className="flex flex-col items-end gap-1">
          {discountPercent > 0 && totalSelected > 0 ? (
            <>
              <span className="flex items-center gap-2">
                {/* Matched to the per-item row's struck price above it —
                    the two greys are the same kind of figure. */}
                <span className="text-[14px] leading-none text-[#6A6A6A] line-through">
                  {formatEUR(originalPrice)} €
                </span>
                <span className="pr-1 text-lg font-semibold text-red-600">
                  {formatEUR(discountedPrice)} €
                </span>
              </span>
              <span className="flex rounded-xs bg-red-600 px-1 py-0.5 text-sm text-white">
                %{Math.round(discountPercent * 100)}
              </span>
            </>
          ) : (
            <span className="text-lg font-bold">
              {formatEUR(totalSelected > 0 ? discountedPrice : unitPrice)} €
            </span>
          )}
        </span>
      </div>
    </div>
    </>
  )

  return (
    <>
      <style>{`
        #color-buttons-row::-webkit-scrollbar{display:none;}
        #color-buttons-row{scrollbar-width:none;}
        /* No canvas scrollbars. The container still scrolls — that is how zoom
           re-frames on the design (see the scrollTo in the zoom effect) — but
           bars across the artwork don't belong in a design canvas. */
        .canvas-scroll{scrollbar-width:none;-ms-overflow-style:none;}
        .canvas-scroll::-webkit-scrollbar{width:0;height:0;display:none;}
      `}</style>

      {/* Mobile uses dvh: on iOS Safari 100vh is the large viewport (URL bar
          collapsed), pushing the canvas bottom — and the dots anchored to it —
          below the visible screen and behind the fixed dock. dvh tracks the
          actually-visible viewport. */}
      <div className="h-screen w-full flex flex-col max-dlg:h-dvh">
        <SiteHeader
          hidden={productsDrawerOpen}
          onCartClick={() => setBasketOpen(true)}
          cartCount={basketItems.reduce((sum, it) => sum + it.qty, 0)}
        />
        <div className="flex flex-1 flex-col px-8 py-[16px] min-h-0 max-dlg:p-0">
        <div className="flex flex-1 items-center justify-center min-h-0">
        <div
          ref={creatomatRef}
          id="creatomat-container"
          className="relative flex items-stretch gap-2 w-full max-w-[1920px] h-full justify-center"
          // Solutions popover open: the whole designer blurs behind it, the
          // same blur and ease the add-to-basket size sheet uses. The warning
          // and the popover are drawn sharp above it (ThinLineHelpPopover).
          style={{
            transition: "filter 0.3s ease",
            filter: thinLineHelpOpen ? `blur(${VIEW_DROPDOWN_BLUR_PX}px)` : "none",
          }}
        >
          <div
            id="left-section"
            className={`max-dlg:hidden relative shrink-0 w-[100px] p-[6px] px-1.5 h-full bg-[#F4F4F4] rounded-[12px] flex flex-col ${
              viewDropdownOpen || dimForSizeSheet ? "pointer-events-none" : ""
            }`}
            style={{
              transition: "filter 0.3s ease",
              filter:
                viewDropdownOpen || dimForSizeSheet ? `blur(${VIEW_DROPDOWN_BLUR_PX}px)` : "none",
            }}
          >
            {/* Intro skeleton overlay — mirrors the real button layout
                (Products on top, 4 tools centred, undo/redo at the bottom). */}
            {loadPhase !== "done" && (
              <div
                className={`absolute inset-0 z-30 flex flex-col items-center p-[6px] px-1.5 rounded-[12px] bg-[#F4F4F4] transition-opacity duration-300 ${
                  loadPhase === "skeleton" ? "opacity-100" : "pointer-events-none opacity-0"
                }`}
              >
                <div className="flex-shrink-0">
                  <div className="h-[68px] w-[88px] animate-pulse rounded-[10px] bg-neutral-200/70" />
                </div>
                <div className="flex flex-1 flex-col justify-center gap-[8px]">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-[68px] w-[88px] animate-pulse rounded-[10px] bg-neutral-200/70"
                    />
                  ))}
                </div>
                <div className="flex flex-shrink-0 flex-col gap-[2px] pb-1">
                  {Array.from({ length: 2 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-9 w-[88px] animate-pulse rounded-[10px] bg-neutral-200/70 opacity-60"
                    />
                  ))}
                </div>
              </div>
            )}
            {/* Top Section - Products */}
            <div id="left-section-top-side" className="flex-shrink-0">
              <button
                type="button"
                onMouseEnter={() => setHoveredButton("products")}
                onMouseLeave={() => setHoveredButton(null)}
                onClick={() => setProductsDrawerOpen(true)}
                className={
                  "group w-[88px] h-auto flex flex-col items-center gap-[8px] p-[8px] rounded-[10px] transition-all duration-200 cursor-pointer " +
                  (hoveredButton === "products" ? "bg-[#E9E9E9]" : "bg-transparent")
                }
              >
                <ProductsIcon className="size-14" />
                <div className="text-[12px] font-[600] text-black text-center">Products</div>
              </button>
            </div>

            {/* Middle Section - Action Buttons */}
            <div id="left-section-middle-side" className="flex-1 flex flex-col justify-center gap-[8px]">
              {/* AI design button */}
              <button
                type="button"
                disabled={!canDesignOnCurrentView}
                onMouseEnter={() => {
                  setHoveredButton("ai")
                  setAnimActive(setDockAnimActive, "ai", true)
                }}
                onMouseLeave={() => setHoveredButton(null)}
                onClick={() => togglePanel("ai")}
                className={
                  "relative w-[88px] h-auto flex flex-col items-center gap-[8px] rounded-[10px] transition-all duration-200 " +
                  (canDesignOnCurrentView ? "cursor-pointer " : "cursor-not-allowed opacity-40 ") +
                  (isDockCompact ? "px-[8px] py-[10px] " : "p-[8px] ") +
                  (!canDesignOnCurrentView
                    ? "bg-transparent"
                    : activePanel === "ai"
                      ? "bg-white"
                      : hoveredButton === "ai"
                        ? "bg-[#E9E9E9]"
                        : "bg-transparent")
                }
              >
                <img
                  src="/icons/icon-sparkles-ai.svg"
                  alt=""
                  className="h-6 w-6"
                  style={dockAnimActive.ai ? {visibility: "hidden"} : undefined}
                />
                {dockAnimActive.ai && (
                  <DockHoverIcon
                    className="pointer-events-none absolute inset-0"
                    hovered={hoveredButton === "ai"}
                    animationData={aiImageAnim}
                    onReverseDone={() => setAnimActive(setDockAnimActive, "ai", false)}
                  />
                )}
                {!isDockCompact && (
                  <div className="text-[12px] font-[600] text-black text-center">AI design</div>
                )}
                {isDockCompact && hoveredButton === "ai" && (
                  <span className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-2 whitespace-nowrap rounded-md bg-neutral-900 p-3 text-sm text-neutral-100 shadow-sm z-50 before:content-[''] before:absolute before:right-full before:top-1/2 before:-translate-y-1/2 before:w-0 before:h-0 before:border-y-[4px] before:border-y-transparent before:border-r-[4px] before:border-r-neutral-900">
                    AI design
                  </span>
                )}
              </button>

              {/* Uploads Button */}
              <button
                type="button"
                disabled={!canDesignOnCurrentView}
                onMouseEnter={() => {
                  setHoveredButton("upload")
                  setAnimActive(setDockAnimActive, "upload", true)
                }}
                onMouseLeave={() => setHoveredButton(null)}
                onClick={() => startAdd("uploads")}
                className={
                  "relative w-[88px] h-auto flex flex-col items-center gap-[8px] rounded-[10px] transition-all duration-200 " +
                  (canDesignOnCurrentView ? "cursor-pointer " : "cursor-not-allowed opacity-40 ") +
                  (isDockCompact ? "px-[8px] py-[10px] " : "p-[8px] ") +
                  (!canDesignOnCurrentView
                    ? "bg-transparent"
                    : activePanel === "uploads"
                      ? "bg-white"
                      : hoveredButton === "upload"
                        ? "bg-[#E9E9E9]"
                        : "bg-transparent")
                }
              >
                <img
                  src="/icons/icon-upload.svg"
                  alt=""
                  className="h-6 w-6"
                  style={dockAnimActive.upload ? {visibility: "hidden"} : undefined}
                />
                {dockAnimActive.upload && (
                  <DockHoverIcon
                    className="pointer-events-none absolute inset-0"
                    hovered={hoveredButton === "upload"}
                    animationData={uploadsAnim}
                    onReverseDone={() => setAnimActive(setDockAnimActive, "upload", false)}
                  />
                )}
                {!isDockCompact && (
                  <div className="text-[12px] font-[600] text-black text-center">Uploads</div>
                )}
                {isDockCompact && hoveredButton === "upload" && (
                  <span className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-2 whitespace-nowrap rounded-md bg-neutral-900 p-3 text-sm text-neutral-100 shadow-sm z-50 before:content-[''] before:absolute before:right-full before:top-1/2 before:-translate-y-1/2 before:w-0 before:h-0 before:border-y-[4px] before:border-y-transparent before:border-r-[4px] before:border-r-neutral-900">
                    Uploads
                  </span>
                )}
              </button>

              {/* Text Button */}
              <button
                type="button"
                disabled={!canDesignOnCurrentView}
                onMouseEnter={() => {
                  setHoveredButton("text")
                  setAnimActive(setDockAnimActive, "text", true)
                }}
                onMouseLeave={() => setHoveredButton(null)}
                onClick={() => startAdd("text")}
                className={
                  "relative w-[88px] h-auto flex flex-col items-center gap-[8px] rounded-[10px] transition-all duration-200 " +
                  (canDesignOnCurrentView ? "cursor-pointer " : "cursor-not-allowed opacity-40 ") +
                  (isDockCompact ? "px-[8px] py-[10px] " : "p-[8px] ") +
                  (canDesignOnCurrentView && hoveredButton === "text"
                    ? "bg-[#E9E9E9]"
                    : "bg-transparent")
                }
              >
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  style={dockAnimActive.text ? {visibility: "hidden"} : undefined}
                >
                  <path
                    d="M13 3C13.353 3 13.6761 3.18574 13.8555 3.48242L13.916 3.59961L20.6533 19H21C21.5523 19 22 19.4477 22 20C22 20.5128 21.6135 20.9354 21.1162 20.9932L21 21H14C13.4477 21 13 20.5523 13 20C13 19.4872 13.3865 19.0646 13.8838 19.0068L14 19H14.4912L13.2207 16H7.56836L6.44336 19H7C7.55228 19 8 19.4477 8 20C8 20.5128 7.61355 20.9354 7.11621 20.9932L7 21H4C3.44772 21 3 20.5523 3 20C3 19.4872 3.38645 19.0646 3.88379 19.0068L4 19H4.30664L10.0635 3.64844C10.1952 3.29749 10.5106 3.05335 10.876 3.00781L11 3H13ZM11.2432 6.19922L16.6621 19H18.4707L12.3447 5H11.6934L11.2432 6.19922ZM8.31836 14H12.374L10.2227 8.91895L8.31836 14Z"
                    fill="black"
                  />
                </svg>
                {dockAnimActive.text && (
                  <DockHoverIcon
                    className="pointer-events-none absolute inset-0"
                    hovered={hoveredButton === "text"}
                    animationData={textAnim}
                    onReverseDone={() => setAnimActive(setDockAnimActive, "text", false)}
                  />
                )}
                {!isDockCompact && (
                  <div className="text-[12px] font-[600] text-black text-center">Text</div>
                )}
                {isDockCompact && hoveredButton === "text" && (
                  <span className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-2 whitespace-nowrap rounded-md bg-neutral-900 p-3 text-sm text-neutral-100 shadow-sm z-50 before:content-[''] before:absolute before:right-full before:top-1/2 before:-translate-y-1/2 before:w-0 before:h-0 before:border-y-[4px] before:border-y-transparent before:border-r-[4px] before:border-r-neutral-900">
                    Text
                  </span>
                )}
              </button>

              {/* Templates Button — create-omat's order: after Text, before
                  Graphics. Opens an empty panel (its title only) for now. */}
              <button
                type="button"
                disabled={!canDesignOnCurrentView}
                onMouseEnter={() => {
                  setHoveredButton("templates")
                  setAnimActive(setDockAnimActive, "templates", true)
                }}
                onMouseLeave={() => setHoveredButton(null)}
                onClick={() => togglePanel("templates")}
                className={
                  "relative w-[88px] h-auto flex flex-col items-center gap-[8px] rounded-[10px] transition-all duration-200 " +
                  (canDesignOnCurrentView ? "cursor-pointer " : "cursor-not-allowed opacity-40 ") +
                  (isDockCompact ? "px-[8px] py-[10px] " : "p-[8px] ") +
                  (!canDesignOnCurrentView
                    ? "bg-transparent"
                    : activePanel === "templates"
                      ? "bg-white"
                      : hoveredButton === "templates"
                        ? "bg-[#E9E9E9]"
                        : "bg-transparent")
                }
              >
                {/* create-omat's template icon. */}
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="text-black"
                  style={dockAnimActive.templates ? {visibility: "hidden"} : undefined}
                >
                  <rect x="2" y="2" width="8" height="20" rx="1" stroke="currentColor" strokeWidth="2" />
                  <rect x="14" y="2" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="2" />
                  <rect x="14" y="14" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="2" />
                </svg>
                {dockAnimActive.templates && (
                  <DockHoverIcon
                    className="pointer-events-none absolute inset-0"
                    hovered={hoveredButton === "templates"}
                    animationData={templatesAnim}
                    onReverseDone={() => setAnimActive(setDockAnimActive, "templates", false)}
                  />
                )}
                {!isDockCompact && (
                  <div className="text-[12px] font-[600] text-black text-center">Templates</div>
                )}
                {isDockCompact && hoveredButton === "templates" && (
                  <span className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-2 whitespace-nowrap rounded-md bg-neutral-900 p-3 text-sm text-neutral-100 shadow-sm z-50 before:content-[''] before:absolute before:right-full before:top-1/2 before:-translate-y-1/2 before:w-0 before:h-0 before:border-y-[4px] before:border-y-transparent before:border-r-[4px] before:border-r-neutral-900">
                    Templates
                  </span>
                )}
              </button>

              {/* Graphics Button */}
              <button
                type="button"
                disabled={!canDesignOnCurrentView}
                onMouseEnter={() => {
                  setHoveredButton("graphics")
                  setAnimActive(setDockAnimActive, "graphics", true) // keep Lottie alive for reverse-out
                }}
                onMouseLeave={() => setHoveredButton(null)}
                onClick={() => startAdd("graphics")}
                className={
                  "relative w-[88px] h-auto flex flex-col items-center gap-[8px] rounded-[10px] transition-all duration-200 " +
                  (canDesignOnCurrentView ? "cursor-pointer " : "cursor-not-allowed opacity-40 ") +
                  (isDockCompact ? "px-[8px] py-[10px] " : "p-[8px] ") +
                  (!canDesignOnCurrentView
                    ? "bg-transparent"
                    : activePanel === "graphics"
                      ? "bg-white"
                      : hoveredButton === "graphics"
                        ? "bg-[#E9E9E9]"
                        : "bg-transparent")
                }
              >
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  style={dockAnimActive.graphics ? {visibility: "hidden"} : undefined}
                >
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M8.49998 13.0004C9.88069 13.0004 11 14.1197 11 15.5004V20.5004C10.9998 21.8809 9.88057 23.0004 8.49998 23.0004H3.49998C2.11949 23.0003 1.00019 21.8809 0.999983 20.5004V15.5004C0.999983 14.1197 2.11936 13.0005 3.49998 13.0004H8.49998ZM2.99998 21.0004H8.99998V15.0004H2.99998V21.0004Z"
                    fill="currentColor"
                  />
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M18 13.0004C20.7614 13.0004 23 15.239 23 18.0004C22.9998 20.7616 20.7613 23.0004 18 23.0004C15.2388 23.0003 13.0002 20.7616 13 18.0004C13 15.239 15.2386 13.0005 18 13.0004ZM18 15.0004C16.3432 15.0005 15 16.3436 15 18.0004C15.0002 19.657 16.3433 21.0003 18 21.0004C19.6567 21.0004 20.9998 19.6571 21 18.0004C21 16.3435 19.6568 15.0004 18 15.0004Z"
                    fill="currentColor"
                  />
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M6.85838 1.27089C7.99316 0.877739 9.26801 1.10931 10.1465 1.9369C10.9859 2.72814 11.2908 3.90489 10.9824 5.00331L10.9726 5.03456L10.9433 5.12538L10.9346 5.15272L10.9258 5.17909L10.918 5.19374L8.93553 11.0736L2.90721 9.49843L2.88963 9.49354L2.76463 9.45839L2.73631 9.45058C1.64397 9.10904 0.82264 8.20731 0.6201 7.06776C0.408388 5.87545 0.916702 4.67775 1.87303 3.94472C2.69941 3.31146 3.77647 3.08987 4.76854 3.35097C5.09875 2.38274 5.87752 1.61087 6.85838 1.27089ZM8.7744 3.39296C8.47376 3.10973 7.99182 2.99448 7.51268 3.16054C7.03145 3.32743 6.69477 3.7308 6.61522 4.1703C6.43507 5.16403 5.3576 5.74287 4.42967 5.34218C4.01879 5.16479 3.49455 5.22164 3.08885 5.53261C2.68532 5.84218 2.51648 6.31042 2.58885 6.71815C2.65622 7.09696 2.92761 7.41223 3.32811 7.53944L3.41307 7.56288L7.63573 8.6664L9.03221 4.53065L9.03905 4.49452L9.0449 4.47694L9.04783 4.46913L9.05565 4.44374C9.16902 4.03883 9.05457 3.6395 8.7744 3.39296Z"
                    fill="currentColor"
                  />
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M16.5928 1.55995C17.0194 0.814059 18.0948 0.814105 18.5215 1.55995L22.9668 9.33827C23.3894 10.0788 22.8547 11.0002 22.0019 11.0004H13.1123C12.2596 11 11.7256 10.0788 12.1484 9.33827L16.5928 1.55995ZM14.7002 9.07655H20.414L17.5576 4.07655L14.7002 9.07655Z"
                    fill="currentColor"
                  />
                </svg>
                {/* Plays forward once on hover-in and reversed once on hover-out
                    (stays mounted through the exit; artboard matches the button).
                    After the reverse finishes it unmounts -> static icon returns. */}
                {dockAnimActive.graphics && (
                  <DockHoverIcon
                    className="pointer-events-none absolute inset-0"
                    hovered={hoveredButton === "graphics"}
                    animationData={graphicsAnim}
                    onReverseDone={() => setAnimActive(setDockAnimActive, "graphics", false)}
                  />
                )}

                {!isDockCompact && (
                  <div className="text-[12px] font-[600] text-black text-center">Graphics</div>
                )}
                {isDockCompact && hoveredButton === "graphics" && (
                  <span className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-2 whitespace-nowrap rounded-md bg-neutral-900 p-3 text-sm text-neutral-100 shadow-sm z-50 before:content-[''] before:absolute before:right-full before:top-1/2 before:-translate-y-1/2 before:w-0 before:h-0 before:border-y-[4px] before:border-y-transparent before:border-r-[4px] before:border-r-neutral-900">
                    Graphics
                  </span>
                )}
              </button>
            </div>

            {/* Bottom Section - Undo/Redo */}
            <div id="left-section-bottom-side" className="flex-shrink-0 flex flex-col gap-[2px]">
              {/* Undo Button - Disabled */}
              <div className="relative group/tooltip flex justify-center">
                <button
                  type="button"
                  disabled
                  aria-label="Undo"
                  className="w-[88px] h-auto flex flex-col items-center p-[8px] cursor-not-allowed opacity-50 pointer-events-none"
                >
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M9.70711 13.2929C10.0676 13.6534 10.0953 14.2206 9.7903 14.6129L9.70711 14.7071C9.34662 15.0676 8.77939 15.0953 8.3871 14.7903L8.29289 14.7071L4.29289 10.7071C4.2575 10.6717 4.22531 10.6343 4.19633 10.5953L4.12467 10.4841L4.07123 10.3713L4.03585 10.266L4.01102 10.1485L4.00398 10.0898L4 10L4.00279 9.92476L4.02024 9.79927L4.04974 9.68786L4.09367 9.57678L4.146 9.47929L4.2097 9.3871L4.29289 9.29289L8.29289 5.29289C8.68342 4.90237 9.31658 4.90237 9.70711 5.29289C10.0676 5.65338 10.0953 6.22061 9.7903 6.6129L9.70711 6.70711L7.415 9H16C18.7614 9 21 11.2386 21 14C21 16.6888 18.8777 18.8818 16.2169 18.9954L16 19H15C14.4477 19 14 18.5523 14 18C14 17.4872 14.386 17.0645 14.8834 17.0067L15 17H16C17.6569 17 19 15.6569 19 14C19 12.4023 17.7511 11.0963 16.1763 11.0051L16 11H7.415L9.70711 13.2929Z"
                      fill="#989898"
                    />
                  </svg>
                </button>
                <span className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-2 whitespace-nowrap rounded-md bg-neutral-900 p-3 text-sm text-neutral-100 shadow-sm opacity-0 group-hover/tooltip:opacity-100 transition-opacity z-50 before:content-[''] before:absolute before:right-full before:top-1/2 before:-translate-y-1/2 before:w-0 before:h-0 before:border-y-[4px] before:border-y-transparent before:border-r-[4px] before:border-r-neutral-900">
                  Undo
                </span>
              </div>

              {/* Redo Button - Disabled */}
              <div className="relative group/tooltip flex justify-center">
                <button
                  type="button"
                  disabled
                  aria-label="Redo"
                  className="w-[88px] h-auto flex flex-col items-center p-[8px] cursor-not-allowed opacity-50 pointer-events-none"
                >
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M10 19H9C6.23 19 4 16.7618 4 14.0039C4 11.2361 6.23 9.00785 9 9.00785H17.59L15.29 6.71965V6.71865C14.89 6.31896 14.89 5.68946 15.29 5.29976C15.68 4.90008 16.31 4.90008 16.71 5.29976L20.71 9.29662V9.29563C20.8 9.38555 20.87 9.49547 20.92 9.62537C20.97 9.74527 20.99 9.86518 21 10.0051C20.99 10.135 20.97 10.2549 20.92 10.3848C20.87 10.5047 20.8 10.6146 20.71 10.7145L16.71 14.7114C16.31 15.1011 15.68 15.1011 15.29 14.7114C14.89 14.3117 14.89 13.6822 15.289 13.2925L17.589 11.0043H8.99C7.33 11.0043 5.99 12.3432 5.99 14.0019C5.99 15.6506 7.33 16.9996 8.99 16.9996H9.99C10.54 16.9996 10.99 17.4392 10.99 17.9988C10.99 18.5484 10.54 18.998 9.99 18.998L10 19Z"
                      fill="#989898"
                    />
                  </svg>
                </button>
                <span className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-2 whitespace-nowrap rounded-md bg-neutral-900 p-3 text-sm text-neutral-100 shadow-sm opacity-0 group-hover/tooltip:opacity-100 transition-opacity z-50 before:content-[''] before:absolute before:right-full before:top-1/2 before:-translate-y-1/2 before:w-0 before:h-0 before:border-y-[4px] before:border-y-transparent before:border-r-[4px] before:border-r-neutral-900">
                  Redo
                </span>
              </div>
            </div>
          </div>

          {/* Sizing wrapper: hosts the view dropdown outside the blurred canvas
              box and is the @container its max-width queries against. */}
          <div className="@container relative flex-1 min-w-0 h-full">
          <div
            ref={canvasSectionRef}
            id="canvas-section"
            // Mobile canvas is one step darker (--neutral-200), exactly like
            // create-omat's --ubq-canvas below 1080px — the floating pills use
            // --neutral-100, so on a #F4F4F4 canvas they'd have no contrast.
            className={`relative overflow-hidden w-full h-full bg-[#F4F4F4] max-dlg:bg-[var(--sprd-neutral-200)] rounded-[12px] max-dlg:rounded-none ${
              viewDropdownOpen || dimForSizeSheet ? "pointer-events-none" : ""
            }`}
            style={{
              transition: "filter 0.3s ease",
              filter:
                viewDropdownOpen || dimForSizeSheet ? `blur(${VIEW_DROPDOWN_BLUR_PX}px)` : "none",
            }}
            onDragEnter={handleCanvasDragEnter}
            onDragOver={handleCanvasDragOver}
            onDragLeave={handleCanvasDragLeave}
            onDrop={handleCanvasDrop}
          >
            {/* Drop hint while a panel image is dragged over the canvas — port
                of create-omat's DropOverlay (kit --brand-blue-light #6A5CFC, 20% fill,
                dashed border, 12px inset). z-10 puts it over the canvas objects
                (they live inside the z-0 scroll area below) while staying under
                the graphics/uploads/AI panels, which are z-30 siblings of this
                canvas box. */}
            {dropActive && (
              <div className="pointer-events-none absolute inset-0 z-10 p-3">
                <div className="h-full w-full rounded-[12px] border border-dashed border-[#6A5CFC] bg-[#6A5CFC]/20" />
              </div>
            )}
            {/* Intro overlay: the loader animation runs from the start (1.85s),
                then fades out to reveal the canvas. */}
            {loadPhase !== "done" && (
              <div
                className={`absolute inset-0 z-30 flex items-center justify-center rounded-[12px] bg-[#F4F4F4] max-dlg:bg-[var(--sprd-neutral-200)] transition-opacity duration-300 ${
                  loadPhase === "ready" ? "pointer-events-none opacity-0" : "opacity-100"
                }`}
              >
                {/* Frosted-glass frame: mostly white/translucent like the
                    dock-change "+ Add design/text" pill, with very faint washes
                    of the createomat gradient (red / blue / green). Same
                    preloader on mobile and desktop. */}
                <div
                  className="flex items-center justify-center"
                  style={{
                    padding: 36,
                    borderRadius: "9999px", // circle (frame stays 152px: 80 loader + 36 padding each side)
                    background:
                      "radial-gradient(120% 120% at 0% 0%, rgba(220,38,38,0.08), transparent 58%)," +
                      "radial-gradient(120% 120% at 100% 12%, rgba(77,82,210,0.08), transparent 58%)," +
                      "radial-gradient(120% 120% at 55% 120%, rgba(22,163,74,0.08), transparent 58%)," +
                      "rgba(255,255,255,0.72)",
                    backdropFilter: "blur(24px)",
                    WebkitBackdropFilter: "blur(24px)",
                    border: "1px solid rgba(255,255,255,0.6)",
                  }}
                >
                  <LottieLoader size={80} />
                </div>
              </div>
            )}
            <div
              ref={canvasScrollRef}
              // On short viewports the product (centred in the full canvas) grows
              // into the floating view switcher. Reserve bottom space so the
              // product stays clear of the "FRONT" label (≥24px above it). The
              // switcher itself is anchored to the sibling sizing wrapper, so the
              // reserved region lines up with it.
              // z-0 makes this scroll area its own stacking context, so canvas
              // objects (each with their own z) stay under the floating controls
              // (zoom pill, editor bar) instead of competing with them.
              // Mobile (<1080px): at zoom 1 the scroll area is inset from the
              // top (60px action header) and bottom (dot switcher + dock) so
              // the product sits clear of all chrome. Zooming in removes the
              // insets (animated via the top/bottom transition) — the product
              // then extends underneath the floating controls (it stays below
              // them, z-0 vs their z-13/14/40) and is clipped only at the
              // canvas-section edges, i.e. the screen.
              // touch-none: NO native touch gestures here — on iOS a pinch's
              // first finger commits a native pan before the second lands,
              // and that pan then fights the pinch centering (sideways drift).
              // Panning is re-implemented on pointer events below; wheel and
              // scrollbar behavior on desktop is unaffected.
              //
              // Mobile chrome clearance is PADDING, not insets: padding is
              // constant across zoom levels (no container-size jump at zoom 1,
              // which read as a "snap"), keeps the product clear of header /
              // dots / dock at rest, and still lets the zoomed product scroll
              // out across it to the screen edges.
              // max-dlg:[container-type:size]: the canvas below sizes its
              // width off this box's height (cqh) on a phone.
              className={`canvas-scroll absolute inset-0 z-0 flex touch-none overflow-auto overscroll-contain max-dlg:overflow-hidden max-dlg:pt-[60px] max-dlg:pb-[150px] max-dlg:[container-type:size] dlg:transition-[bottom] dlg:duration-300 dlg:ease-out ${
                zoom === 1 && !zoomGesture ? "dlg:[@media(max-height:900px)]:bottom-[50px]" : ""
              }`}
              onDoubleClick={handleCanvasDoubleClick}
              onClick={e => {
                if (suppressClickRef.current) return
                if (e.target !== e.currentTarget) return
                if (activePanel) setActivePanel(null)
                if (!selectionLockedRef.current) setSelectedTextId(null)
                setTextColorPanelOpen(false)
                setFontPanelOpen(false)
                setCurvePanelOpen(false)
              }}
            >
            <div
              className="relative m-auto shrink-0"
              style={{
                aspectRatio: canvasAspect,
                // Mobile: fill the padded box between the action header and the
                // dots/dock — full width, height from the aspect ratio, capped
                // so a tall view still fits. No leftover space around it; the
                // pinch transform below scales up from this fitted size.
                // Desktop keeps 60% + 100px of the canvas, grown by its zoom.
                // The width is capped at what the height allows too: with
                // width 100% alone, a short box (a phone with its browser bars
                // up) capped the height but kept the full width, so the box
                // lost the canvas's shape — the product image stayed in shape
                // in the middle (object-contain) while the print area and the
                // designs, laid out in % of the box, stretched sideways.
                ...(isDlgMobile
                  ? {
                      width: currentView
                        ? `min(100%, calc(100cqh * ${currentView.canvas.width} / ${currentView.canvas.height}))`
                        : "100%",
                      height: "auto",
                      maxHeight: "100%",
                    }
                  : { height: `calc(${60 * zoom}% + ${100 * zoom}px)` }),
                // Mobile zoom is a transform on top of the (zoom-1) layout; pan
                // is applied before the scale so it tracks fingers 1:1. Only
                // while a finger is down is it a 3D (GPU layer) transform, for
                // a smooth pinch: such a layer is a snapshot taken at 1×, so
                // at rest it showed the designs and text blurred up to the
                // zoom. Once let go it turns 2D, and the browser repaints the
                // canvas sharp at the zoomed size, as desktop's re-layout does.
                transform:
                    mobileZoom === 1
                        ? undefined
                        : gestureRef.current.mode !== "idle"
                          ? `translate3d(${mobilePan.x}px, ${mobilePan.y}px, 0) scale(${mobileZoom})`
                          : `translate(${mobilePan.x}px, ${mobilePan.y}px) scale(${mobileZoom})`,
                // The pinch's inverse: selection handles inside scale by it, so
                // they keep their size on screen like the trash (which is
                // portaled outside the transform).
                ["--inv-zoom" as string]: 1 / mobileZoom,
                // Snap back to fit is animated; live gestures are not.
                transition:
                    gestureRef.current.mode !== "idle"
                        ? "none"
                        : zoomAnimate
                          ? "height 250ms ease-out"
                          : "transform 200ms ease-out",
              }}
              onClick={() => activePanel && setActivePanel(null)}
            >
              <img
                src={currentViewImage || "/placeholder.svg"}
                alt={productImages[activeColorIndex]?.alt || ""}
                draggable={false}
                className="h-full w-full object-contain select-none"
              />
              {printAreaOverlay && (selectedTextId || editingTextId || selectedGraphicId) && (
                <svg
                  className="pointer-events-none absolute"
                  overflow="visible"
                  style={{
                    left: `${printAreaOverlay.left}%`,
                    top: `${printAreaOverlay.top}%`,
                    width: `${printAreaOverlay.width}%`,
                    height: `${printAreaOverlay.height}%`,
                  }}
                >
                  <rect
                    width="100%"
                    height="100%"
                    fill="none"
                    stroke="#6366F1"
                    strokeWidth="1"
                    strokeDasharray="10 4"
                  />
                </svg>
              )}

              {/* Text elements layer — same box as the print area, but interactive. */}
              {printAreaOverlay && (
                <div
                  ref={printAreaBoxRef}
                  data-print-area="true"
                  className="absolute pointer-events-none"
                  style={{
                    left: `${printAreaOverlay.left}%`,
                    top: `${printAreaOverlay.top}%`,
                    width: `${printAreaOverlay.width}%`,
                    height: `${printAreaOverlay.height}%`,
                  }}
                >
                  {snapGuides.v !== null && (
                    <div
                      className="pointer-events-none absolute top-0 bottom-0 w-px bg-[#FF3B30] -translate-x-1/2"
                      style={{ left: `${snapGuides.v}%` }}
                    />
                  )}
                  {snapGuides.h !== null && (
                    <div
                      className="pointer-events-none absolute left-0 right-0 h-px bg-[#FF3B30] -translate-y-1/2"
                      style={{ top: `${snapGuides.h}%` }}
                    />
                  )}
                  {visibleTextElements.map(el =>
                    editingTextId === el.id ? (
                      (() => {
                        const box = measureTextBox(el.content, el.fontSize * zoom, el.fontFamily)
                        // Editing a curved text keeps the glyphs on their path:
                        // the CurvedText render stays underneath (as in CE.SDK,
                        // where the layout never straightens for editing) and
                        // the textarea turns invisible on top, purely catching
                        // keys. The box then wraps the curve's rendered size.
                        const curved = el.textPath
                          ? curvedLayout(
                              el.content,
                              el.textPath,
                              el.fontSize * zoom,
                              el.fontFamily
                            )
                          : null
                        // Prefix width per caret boundary — memoized in the
                        // lib, so quads, caret and hit-testing share one
                        // measurement pass per text state.
                        const widths = curved
                          ? textBoundaryWidths(el.content, el.fontSize * zoom, el.fontFamily)
                          : null
                        // Client point → caret boundary, ON THE CURVE: the
                        // click is mapped into path user units through the
                        // rendered svg's screen CTM (absorbing zoom and the
                        // wrapper's rotation), then the nearest boundary point
                        // along the path wins — clicks between two glyphs land
                        // between them, exactly as on flat text.
                        const curveIndexAt = (
                          clientX: number,
                          clientY: number,
                          container: HTMLElement | null
                        ): number | null => {
                          if (!curved || !widths || !container) return null
                          const svg = container.querySelector(
                            "svg[data-curved-text]"
                          ) as SVGSVGElement | null
                          const ctm = svg?.getScreenCTM()
                          if (!ctm) return null
                          const p = new DOMPoint(clientX, clientY).matrixTransform(
                            ctm.inverse()
                          )
                          let best = 0
                          let bestD = Infinity
                          for (let i = 0; i < widths.length; i++) {
                            const bp = pointAtLength(
                              el.textPath!,
                              (curved.runStartPx + widths[i]) / curved.scale
                            )
                            if (!bp) continue
                            const d = (bp.x - p.x) ** 2 + (bp.y - p.y) ** 2
                            if (d < bestD) {
                              bestD = d
                              best = i
                            }
                          }
                          return best
                        }
                        return (
                          <div
                            key={el.id}
                            data-text-element="true"
                            ref={node => {
                              if (node) textElementRefs.current[el.id] = node
                              else delete textElementRefs.current[el.id]
                            }}
                            style={{
                              position: "absolute",
                              zIndex: el.z,
                              // Curved: shifted so the PATH stays put while the
                              // offset slides the text along it — the box moves
                              // with the glyphs, and this cancels that out.
                              left: curved
                                ? `calc(${el.x}% + ${curved.anchorDX}px)`
                                : `${el.x}%`,
                              top: curved
                                ? `calc(${el.y}% + ${curved.anchorDY}px)`
                                : `${el.y}%`,
                              width: `${(curved ? curved.width : box.width) + 4}px`,
                              height: `${curved ? curved.height : box.height}px`,
                              transform: `rotate(${el.rotation ?? 0}deg)`,
                              transformOrigin: "center",
                            }}
                            className="pointer-events-auto"
                          >
                            {curved &&
                              widths &&
                              curveSel.start !== curveSel.end &&
                              (() => {
                                // The selection band: one quad per selected
                                // glyph, each centred on the path at its own
                                // tangent. Rendered BEFORE the glyphs so the
                                // text paints on top, as over a native
                                // selection; a 1px bleed on each quad closes
                                // the hairline gaps between neighbours.
                                const fs = el.fontSize * zoom
                                const from = Math.max(
                                  0,
                                  Math.min(curveSel.start, curveSel.end)
                                )
                                const to = Math.min(
                                  el.content.length,
                                  Math.max(curveSel.start, curveSel.end)
                                )
                                const quads = []
                                for (let i = from; i < to; i++) {
                                  const beforePx = widths[i]
                                  const afterPx = widths[i + 1]
                                  const w = afterPx - beforePx
                                  const pt = pointAtLength(
                                    el.textPath!,
                                    (curved.runStartPx + (beforePx + afterPx) / 2) /
                                      curved.scale
                                  )
                                  if (!pt || w <= 0) continue
                                  quads.push(
                                    <span
                                      key={i}
                                      aria-hidden
                                      style={{
                                        position: "absolute",
                                        left: (pt.x - curved.viewX) * curved.scale,
                                        top: (pt.y - curved.viewY) * curved.scale,
                                        width: 0,
                                        height: 0,
                                        transform: `rotate(${pt.angle}deg)`,
                                        pointerEvents: "none",
                                      }}
                                    >
                                      <span
                                        style={{
                                          position: "absolute",
                                          left: -w / 2 - 0.5,
                                          top: -fs * 1.02,
                                          width: w + 1,
                                          height: fs * 1.25,
                                          background: "rgba(99, 125, 255, 0.55)",
                                        }}
                                      />
                                    </span>
                                  )
                                }
                                return <>{quads}</>
                              })()}
                            {curved && (
                              <span
                                aria-hidden
                                style={{
                                  position: "absolute",
                                  inset: 0,
                                  display: "block",
                                  pointerEvents: "none",
                                  clipPath: contentClipPath("text", el),
                                  filter: hoopGuideBlurs(el.id)
                                    ? `blur(${HOOP_GUIDE_CONTENT_BLUR_PX}px)`
                                    : undefined,
                                  transition: HOOP_GUIDE_BLUR_TRANSITION,
                                }}
                              >
                                <CurvedText
                                  text={el.content}
                                  path={el.textPath!}
                                  fontSize={el.fontSize * zoom}
                                  fontFamily={el.fontFamily}
                                  color={el.color}
                                  bold={el.bold}
                                  italic={el.italic}
                                  underline={el.underline}
                                  // The baseline is a guide, not artwork: drawn
                                  // while editing, and whenever the Curve panel
                                  // is open so the path being adjusted is
                                  // visible.
                                  showPath
                                />
                              </span>
                            )}
                            {curved &&
                              curveSel.start === curveSel.end &&
                              (() => {
                                // The drawn caret: distance along the path =
                                // where the run starts + the width of the text
                                // before the caret, both in CSS px, converted
                                // to user units for getPointAtLength and back
                                // to px inside the box. Rotated to the path's
                                // tangent, so it stands square on the baseline.
                                const before =
                                  widths?.[
                                    Math.min(curveSel.end, (widths?.length ?? 1) - 1)
                                  ] ?? 0
                                const pt = pointAtLength(
                                  el.textPath!,
                                  (curved.runStartPx + before) / curved.scale
                                )
                                if (!pt) return null
                                const fs = el.fontSize * zoom
                                return (
                                  <span
                                    aria-hidden
                                    style={{
                                      position: "absolute",
                                      left: (pt.x - curved.viewX) * curved.scale,
                                      top: (pt.y - curved.viewY) * curved.scale,
                                      width: 0,
                                      height: 0,
                                      transform: `rotate(${pt.angle}deg)`,
                                      pointerEvents: "none",
                                      zIndex: 10,
                                    }}
                                  >
                                    <span
                                      style={{
                                        position: "absolute",
                                        left: -0.75,
                                        top: -fs * 1.02,
                                        width: 1.5,
                                        height: fs * 1.25,
                                        background: el.color,
                                        animation: "curve-caret-blink 1.1s steps(1) infinite",
                                      }}
                                    />
                                  </span>
                                )
                              })()}
                            <textarea
                              autoFocus
                              value={el.content}
                              rows={1}
                              onChange={e => {
                                const v = e.target.value
                                applyCurveSel(
                                  e.target.selectionStart ?? v.length,
                                  e.target.selectionEnd ?? v.length
                                )
                                setTextElements(prev =>
                                  prev.map(t => (t.id === el.id ? { ...t, content: v } : t))
                                )
                              }}
                              // Fires on every caret move and selection change
                              // (arrows, shift+arrows, clicks, Home/End) — the
                              // drawn caret and band track it.
                              onSelect={e => {
                                const ta = e.target as HTMLTextAreaElement
                                applyCurveSel(ta.selectionStart ?? 0, ta.selectionEnd ?? 0)
                              }}
                              onBlur={() => setEditingTextId(null)}
                              onKeyDown={e => {
                                if (e.key === "Escape")
                                  (e.target as HTMLTextAreaElement).blur()
                              }}
                              // On a curve, the pointer is taken over entirely:
                              // native hit-testing would place the caret by the
                              // textarea's invisible FLAT layout, nowhere near
                              // the glyph that was clicked. preventDefault stops
                              // that, then the caret/selection are set from the
                              // on-curve index and mirrored back into the
                              // textarea, so keyboard editing continues from
                              // exactly where the click landed.
                              onPointerDown={e => {
                                e.stopPropagation()
                                if (!curved) return
                                e.preventDefault()
                                const ta = e.currentTarget
                                const idx = curveIndexAt(
                                  e.clientX,
                                  e.clientY,
                                  ta.parentElement
                                )
                                if (idx == null) return
                                ta.focus()
                                ta.setSelectionRange(idx, idx)
                                applyCurveSel(idx, idx)
                                curveDragAnchorRef.current = idx
                                ta.setPointerCapture(e.pointerId)
                              }}
                              onPointerMove={e => {
                                if (!curved) return
                                const anchor = curveDragAnchorRef.current
                                if (anchor == null) return
                                const ta = e.currentTarget
                                const idx = curveIndexAt(
                                  e.clientX,
                                  e.clientY,
                                  ta.parentElement
                                )
                                if (idx == null) return
                                const s = Math.min(anchor, idx)
                                const en = Math.max(anchor, idx)
                                ta.setSelectionRange(
                                  s,
                                  en,
                                  idx < anchor ? "backward" : "forward"
                                )
                                applyCurveSel(s, en)
                              }}
                              onPointerUp={e => {
                                curveDragAnchorRef.current = null
                                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                                  e.currentTarget.releasePointerCapture(e.pointerId)
                                }
                              }}
                              onPointerCancel={() => {
                                curveDragAnchorRef.current = null
                              }}
                              // Double-click selects the word under the pointer,
                              // found on the curve — matching flat text editing.
                              onDoubleClick={e => {
                                if (!curved) return
                                const ta = e.currentTarget
                                const idx = curveIndexAt(
                                  e.clientX,
                                  e.clientY,
                                  ta.parentElement
                                )
                                if (idx == null) return
                                const t = el.content
                                let s = Math.min(idx, t.length)
                                let en = s
                                while (s > 0 && /\S/.test(t[s - 1])) s--
                                while (en < t.length && /\S/.test(t[en])) en++
                                if (s === en) {
                                  // Clicked whitespace: select the space run,
                                  // as native word-selection does.
                                  while (s > 0 && /\s/.test(t[s - 1])) s--
                                  while (en < t.length && /\s/.test(t[en])) en++
                                }
                                ta.setSelectionRange(s, en)
                                applyCurveSel(s, en)
                              }}
                              style={{
                                position: "absolute",
                                inset: 0,
                                width: "100%",
                                height: "100%",
                                // While curved, the textarea is only a key sink:
                                // the glyphs underneath are the CurvedText and
                                // the caret is drawn on the path, so both of the
                                // textarea's own are hidden.
                                // Hoop guide up: the glyphs blur so its arrow
                                // reads over them. A filter would blur the
                                // selection frame (this box-shadow) too, so the
                                // glyphs go transparent and a soft text-shadow
                                // stands in for them.
                                color:
                                  curved || hoopGuideBlurs(el.id) ? "transparent" : el.color,
                                // A 0px shadow when sharp (it sits exactly under
                                // the glyphs), so the blur eases in and out
                                // rather than starting from no shadow at all.
                                textShadow: curved
                                  ? undefined
                                  : `0 0 ${hoopGuideBlurs(el.id) ? HOOP_GUIDE_CONTENT_BLUR_PX * 2 : 0}px ${el.color}`,
                                ...selectionToneStyle,
                                transition: `color ${HOOP_GUIDE_BLUR_MS}ms ease-out, text-shadow ${HOOP_GUIDE_BLUR_MS}ms ease-out, ${SELECTION_FRAME_TRANSITION}`,
                                caretColor: curved ? "transparent" : el.color,
                                fontSize: `${el.fontSize * zoom}px`,
                                fontFamily: `"${el.fontFamily}"`,
                                textAlign: el.textAlign ?? "left",
                                fontWeight: el.bold ? 700 : 400,
                                fontStyle: el.italic ? "italic" : "normal",
                                textDecoration: el.underline ? "underline" : "none",
                                minWidth: `${el.fontSize * zoom * 0.5}px`,
                                padding: 0,
                                margin: 0,
                                border: "none",
                                resize: "none",
                                overflow: "hidden",
                                whiteSpace: "pre",
                                // Phone: the frame is the gizmo overlay's.
                                boxShadow: isDlgMobile ? undefined : selectionFrameShadow,
                                // Glyphs (and the ring with them) clip at the
                                // print-area edge like every other content.
                                clipPath: contentClipPath("text", el),
                              }}
                              ref={node => {
                                if (!node) return
                                if (node.dataset.initialSelectDone === "1") return
                                // Explicit focus, not just autoFocus: on iOS the
                                // keyboard only opens for a focus() that happens
                                // inside the tap that asked for it, and autoFocus
                                // is applied a beat later. Paired with the
                                // flushSync in the Write handlers, this call
                                // still sits inside the gesture.
                                node.focus()
                                // An untouched placeholder is selected whole,
                                // so the first keystroke replaces it. Once it
                                // has been written, editing places a caret
                                // instead — at the point that opened the editor,
                                // or at the end when there was none (Write).
                                const caret = Math.min(
                                  pendingCaretRef.current ?? node.value.length,
                                  node.value.length
                                )
                                pendingCaretRef.current = null
                                const untouched = node.value === DEFAULT_TEXT_CONTENT
                                const from = untouched ? 0 : caret
                                const to = untouched ? node.value.length : caret
                                node.setSelectionRange(from, to)
                                node.dataset.initialSelectDone = "1"
                                applyCurveSel(from, to)
                              }}
                              className={`pointer-events-auto bg-transparent outline-none leading-none ${
                                curved ? "curve-editing" : ""
                              }`}
                            />
                            {/* Border strips: grab the box edge to move the text while
                                editing (the centre stays a text caret). Hovering any
                                strip thickens ALL four edges to 4px and a bit darker. */}
                            {(["top", "bottom", "left", "right"] as const).map(side => {
                              const hit =
                                side === "top"
                                  ? "top-0 right-0 left-0 h-[7px]"
                                  : side === "bottom"
                                    ? "bottom-0 right-0 left-0 h-[7px]"
                                    : side === "left"
                                      ? "top-0 bottom-0 left-0 w-[7px]"
                                      : "top-0 right-0 bottom-0 w-[7px]"
                              const horizontal = side === "top" || side === "bottom"
                              const edge =
                                side === "top"
                                  ? "top-0 right-0 left-0"
                                  : side === "bottom"
                                    ? "bottom-0 right-0 left-0"
                                    : side === "left"
                                      ? "top-0 bottom-0 left-0"
                                      : "top-0 right-0 bottom-0"
                              const size = textBorderHover
                                ? horizontal
                                  ? "h-1"
                                  : "w-1"
                                : horizontal
                                  ? "h-0"
                                  : "w-0"
                              return (
                                <span
                                  key={side}
                                  onPointerDown={e => startTextMove(e, el)}
                                  onMouseEnter={() => setTextBorderHover(true)}
                                  onMouseLeave={() => setTextBorderHover(false)}
                                  className={`absolute ${hit} z-20 cursor-move touch-none`}
                                >
                                  <span
                                    className={`absolute ${edge} ${size} transition-all duration-200 ease-out ${
                                      textBorderHover
                                        ? SELECTION_TONE[selectionTone].edgeHover
                                        : SELECTION_TONE[selectionTone].edge
                                    }`}
                                  />
                                </span>
                              )
                            })}
                            {renderHoopGuide(el.id)}
                            {renderEmbroideryMaxSizeNotice(el.id)}
                            {/* Resize handles stay available while editing. startResize
                                preventDefaults, so the textarea keeps focus (editing
                                is not exited). Hidden while the text is being moved. */}
                            {!isDlgMobile &&
                              draggingElId !== el.id &&
                              resizeHandleCorners(el.id).map(corner => {
                              const cursor =
                                corner === "nw" || corner === "se"
                                  ? RESIZE_NWSE_CURSOR
                                  : RESIZE_NESW_CURSOR
                              const pos =
                                corner === "nw"
                                  ? "-top-[7.5px] -left-[7.5px]"
                                  : corner === "ne"
                                    ? "-top-[7.5px] -right-[7.5px]"
                                    : corner === "sw"
                                      ? "-bottom-[7.5px] -left-[7.5px]"
                                      : "-bottom-[7.5px] -right-[7.5px]"
                              return (
                                <span
                                  key={corner}
                                  style={{ cursor }} onPointerDown={e => startResize(e, el, corner)}
                                  className={`absolute ${pos} z-30 block size-[15px] touch-none rounded-full border-2 scale-[var(--inv-zoom,1)] ${cornerHandleColor} bg-white transition-colors duration-300 ease-out`}
                                />
                              )
                            })}
                            {!isDlgMobile && draggingElId !== el.id && resizingElId !== el.id && (
                              <SelectionBottomHandles
                                warning={thinLineShown}
                                onRotateStart={e => startRotate(e, el)}
                                // startTextMove keeps the textarea focused, so
                                // editing continues while moving.
                                onMoveStart={e => startTextMove(e, el)}
                              />
                            )}
                          </div>
                        )
                      })()
                    ) : (
                      (() => {
                      // Same layout the CurvedText below renders with — read
                      // here so the wrapper can anchor to the path.
                      const shownCurve = el.textPath
                        ? curvedLayout(
                            el.content,
                            el.textPath,
                            el.fontSize * zoom,
                            el.fontFamily
                          )
                        : null
                      return (
                      <div
                        key={el.id}
                        data-text-element="true"
                        ref={node => {
                          if (node) textElementRefs.current[el.id] = node
                          else delete textElementRefs.current[el.id]
                        }}
                        onPointerDown={e => startTextDrag(e, el)}
                        onDoubleClick={e => beginTextEditAt(el, e.clientX, e.clientY)}
                        style={{
                          position: "absolute",
                          touchAction: "none",
                          zIndex: el.z,
                          // Same path anchoring as the editing branch: the box
                          // follows the glyphs, this keeps the curve itself
                          // still as the offset moves them along it.
                          left: shownCurve
                            ? `calc(${el.x}% + ${shownCurve.anchorDX}px)`
                            : `${el.x}%`,
                          top: shownCurve
                            ? `calc(${el.y}% + ${shownCurve.anchorDY}px)`
                            : `${el.y}%`,
                          // Hide the flat glyphs while the stitched overlay is
                          // shown (avoids the flat/render double-image); keep the
                          // selection outline + handles visible.
                          color: embroideryPreviewVisible ? "transparent" : el.color,
                          fontSize: `${el.fontSize * zoom}px`,
                          fontFamily: `"${el.fontFamily}"`,
                          textAlign: el.textAlign ?? "left",
                          fontWeight: el.bold ? 700 : 400,
                          fontStyle: el.italic ? "italic" : "normal",
                          textDecoration: el.underline ? "underline" : "none",
                          whiteSpace: "pre",
                          // Size exactly to the text so the selection box + handles
                          // always wrap the rendered glyphs (no shrink-to-fit wrap
                          // from the absolutely-positioned containing block).
                          width: "max-content",
                          maxWidth: "none",
                          transform: `rotate(${el.rotation ?? 0}deg)`,
                          transformOrigin: "center",
                          boxShadow:
                            !isDlgMobile && selectedTextId === el.id && draggingElId !== el.id
                              ? selectionFrameShadow
                              : undefined,
                          ...selectionToneStyle,
                        }}
                        className="pointer-events-auto select-none cursor-move leading-none"
                      >
                        {/* Block wrapper so the glyphs clip to the print area
                            without clipping the handle children. */}
                        <span
                          style={{
                            display: "block",
                            clipPath: contentClipPath("text", el),
                            // Blurred while the hoop guide is up, so its arrow
                            // reads over the glyphs.
                            filter: hoopGuideBlurs(el.id)
                              ? `blur(${HOOP_GUIDE_CONTENT_BLUR_PX}px)`
                              : undefined,
                            transition: HOOP_GUIDE_BLUR_TRANSITION,
                          }}
                        >
                          {el.textPath ? (
                            /* On a baseline path, so the glyphs are drawn as SVG
                               text rather than laid out by the block's own CSS —
                               the size/weight/style above still describe it, and
                               the selection box wraps whatever this renders. */
                            <CurvedText
                              text={el.content}
                              path={el.textPath}
                              fontSize={el.fontSize * zoom}
                              fontFamily={el.fontFamily}
                              color={embroideryPreviewVisible ? "transparent" : el.color}
                              bold={el.bold}
                              italic={el.italic}
                              underline={el.underline}
                              // Desktop: while the Curve panel is open, which
                              // sits beside the canvas so the guide is visible
                              // the whole time you work.
                              //
                              // Mobile has no beside — the sheet covers the
                              // canvas, so tying the guide to it would show the
                              // path only while the text is hidden behind the
                              // sheet. It stays up for as long as the curved
                              // text is selected instead, which is the same
                              // thing the desktop panel achieves.
                              showPath={
                                selectedTextId === el.id &&
                                (isDlgMobile ? !!el.textPath : curvePanelOpen)
                              }
                            />
                          ) : (
                            el.content
                          )}
                        </span>
                        {renderHoopGuide(el.id)}
                        {renderEmbroideryMaxSizeNotice(el.id)}
                        {!isDlgMobile &&
                          selectedTextId === el.id &&
                          draggingElId !== el.id &&
                          resizeHandleCorners(el.id).map(corner => {
                            const cursor =
                              corner === "nw" || corner === "se"
                                ? RESIZE_NWSE_CURSOR
                                : RESIZE_NESW_CURSOR
                            const pos =
                              corner === "nw"
                                ? "-top-[7.5px] -left-[7.5px]"
                                : corner === "ne"
                                  ? "-top-[7.5px] -right-[7.5px]"
                                  : corner === "sw"
                                    ? "-bottom-[7.5px] -left-[7.5px]"
                                    : "-bottom-[7.5px] -right-[7.5px]"
                            return (
                              <span
                                key={corner}
                                style={{ cursor }} onPointerDown={e => startResize(e, el, corner)}
                                className={`absolute ${pos} z-30 block size-[15px] touch-none rounded-full border-2 scale-[var(--inv-zoom,1)] ${cornerHandleColor} bg-white transition-colors duration-300 ease-out`}
                              />
                            )
                          })}
                        {!isDlgMobile && selectedTextId === el.id && draggingElId !== el.id && resizingElId !== el.id && (
                          <SelectionBottomHandles
                            warning={thinLineShown}
                            onRotateStart={e => startRotate(e, el)}
                            onMoveStart={e => {
                              e.stopPropagation()
                              startTextDrag(e, el)
                            }}
                          />
                        )}
                      </div>
                      )
                      })()
                    )
                  )}
                  {visibleGraphicElements.map(el => (
                    <div
                      key={el.id}
                      data-graphic-element="true"
                      ref={node => {
                        if (node) graphicElementRefs.current[el.id] = node
                        else delete graphicElementRefs.current[el.id]
                      }}
                      onPointerDown={e => handleGraphicPointerDown(e, el)}
                      onPointerMove={e => handleGraphicPointerMove(e, el)}
                      style={{
                        position: "absolute",
                        touchAction: "none",
                        zIndex: el.z,
                        left: `${el.x}%`,
                        top: `${el.y}%`,
                        width: `${el.width}%`,
                        height: `${el.height}%`,
                        transform: `rotate(${el.rotation ?? 0}deg)`,
                        transformOrigin: "center",
                        boxShadow:
                          !isDlgMobile && selectedGraphicId === el.id && draggingElId !== el.id
                            ? selectionFrameShadow
                            : undefined,
                        // Tone changes (selectionTone) ease rather than snap.
                        ...selectionToneStyle,
                      }}
                      className="pointer-events-auto select-none cursor-move"
                    >
                      {aiSizeCappedId === el.id && (
                        // Overlays the rotate/move handles (same mt-5 offset,
                        // z-40 over their z-30) — they stay rendered beneath
                        // and re-emerge when the notice fades.
                        <div className="pointer-events-none absolute top-full left-1/2 z-40 mt-5 -translate-x-1/2 rounded-[4px] bg-black px-2.5 py-1 text-center text-[14px] leading-snug font-medium whitespace-nowrap text-white">
                          Max. size for best print quality.
                        </div>
                      )}
                      <img
                        src={
                          simplifyReview?.graphicId === el.id && !simplifyReview.showBefore
                            ? simplifyReview.after!
                            : graphicDisplaySrc(el)
                        }
                        alt=""
                        draggable={false}
                        style={{
                          // Cut to its shape, if it has one.
                          ...shapedImageStyle(el.shape),
                          // Mirrored, shape cut and effect with it.
                          transform: flipTransform(el),
                          clipPath: contentClipPath("graphic", el),
                          // Blurred while the hoop guide is up, so its arrow
                          // reads over the image.
                          filter: hoopGuideBlurs(el.id)
                            ? `blur(${HOOP_GUIDE_CONTENT_BLUR_PX}px)`
                            : undefined,
                          transition: HOOP_GUIDE_BLUR_TRANSITION,
                        }}
                        className={`pointer-events-none h-full w-full select-none object-contain ${
                          embroideryPreviewVisible ? "opacity-0" : ""
                        }`}
                      />
                      {renderHoopGuide(el.id)}
                      {renderEmbroideryMaxSizeNotice(el.id)}
                      {!isDlgMobile &&
                        selectedGraphicId === el.id &&
                        draggingElId !== el.id &&
                        resizeHandleCorners(el.id).map(corner => {
                          const cursor =
                            corner === "nw" || corner === "se"
                              ? RESIZE_NWSE_CURSOR
                              : RESIZE_NESW_CURSOR
                          const pos =
                            corner === "nw"
                              ? "-top-[7.5px] -left-[7.5px]"
                              : corner === "ne"
                                ? "-top-[7.5px] -right-[7.5px]"
                                : corner === "sw"
                                  ? "-bottom-[7.5px] -left-[7.5px]"
                                  : "-bottom-[7.5px] -right-[7.5px]"
                          return (
                            <span
                              key={corner}
                              style={{ cursor }} onPointerDown={e => startResize(e, el, corner, "graphic")}
                              className={`absolute ${pos} ${cursor} z-30 block size-[15px] touch-none rounded-full border-2 scale-[var(--inv-zoom,1)] ${cornerHandleColor} bg-white transition-colors duration-300 ease-out`}
                            />
                          )
                        })}
                      {!isDlgMobile &&
                        selectedGraphicId === el.id &&
                        draggingElId !== el.id &&
                        resizingElId !== el.id &&
                        !handlesHiddenForIssue(el.id) && (
                        <SelectionBottomHandles
                          warning={thinLineShown}
                          onRotateStart={e => startRotate(e, el, "graphic")}
                          onMoveStart={e => {
                            e.stopPropagation()
                            startGraphicDrag(e, el)
                          }}
                        />
                      )}
                    </div>
                  ))}
                  {/* create-omat's resize popovers: width above, height left of
                      the object while it is being resized. Portaled to body for
                      the same reason as the trashcan below. */}
                  {resizingElId &&
                    typeof document !== "undefined" &&
                    createPortal(
                      <ResizeSizeLabels
                        target={
                          textElementRefs.current[resizingElId] ??
                          graphicElementRefs.current[resizingElId] ??
                          null
                        }
                        printArea={printAreaBoxRef.current}
                        boundaryMm={
                          productData?.printAreas.find(pa => pa.id === currentPrintAreaId)
                            ?.boundary ?? null
                        }
                      />,
                      document.body
                    )}
                  {/* Phone: the selection frame, corner handles and rotate/move
                      buttons, portaled outside the pinch transform as the trash
                      is (gizmoBox) — sharp and one size at any zoom. Same
                      conditions and handlers as the in-canvas ones desktop
                      keeps; before the trash, so the trash stays on top. */}
                  {isDlgMobile &&
                    gizmoBox &&
                    canvasSectionEl &&
                    (() => {
                      const text = selectedTextId
                        ? textElements.find(t => t.id === selectedTextId)
                        : undefined
                      const graphic =
                        !text && selectedGraphicId
                          ? graphicElements.find(g => g.id === selectedGraphicId)
                          : undefined
                      const el = text ?? graphic
                      if (!el || draggingElId === el.id) return null
                      const kind = text ? "text" : "graphic"
                      const bottomHandles =
                        resizingElId !== el.id &&
                        aiSizeCappedId !== el.id &&
                        !(graphic && handlesHiddenForIssue(el.id))
                      return createPortal(
                        <div
                          data-selection-gizmo="true"
                          className="pointer-events-none absolute top-0 left-0 z-[1]"
                          style={{
                            width: gizmoBox.w,
                            height: gizmoBox.h,
                            transform: `translate(${gizmoBox.cx - gizmoBox.w / 2}px, ${
                              gizmoBox.cy - gizmoBox.h / 2
                            }px) rotate(${gizmoBox.rot}deg)`,
                            ...selectionToneStyle,
                          }}
                        >
                          {/* --selection-tone doesn't inherit (globals.css):
                              set on the ring itself, or it stayed blue under
                              a warning while desktop's turned orange. */}
                          <div
                            className="absolute inset-0"
                            style={{ ...selectionToneStyle, boxShadow: selectionFrameShadow }}
                          />
                          {resizeHandleCorners(el.id).map(corner => {
                            const pos =
                              corner === "nw"
                                ? "-top-[7.5px] -left-[7.5px]"
                                : corner === "ne"
                                  ? "-top-[7.5px] -right-[7.5px]"
                                  : corner === "sw"
                                    ? "-bottom-[7.5px] -left-[7.5px]"
                                    : "-bottom-[7.5px] -right-[7.5px]"
                            return (
                              <span
                                key={corner}
                                onPointerDown={e => startResize(e, el, corner, kind)}
                                className={`pointer-events-auto absolute ${pos} z-30 block size-[15px] touch-none rounded-full border-2 ${cornerHandleColor} bg-white transition-colors duration-300 ease-out`}
                              />
                            )
                          })}
                          {bottomHandles && (
                            <SelectionBottomHandles
                              warning={thinLineShown}
                              onRotateStart={e => startRotate(e, el, kind)}
                              onMoveStart={e => {
                                e.stopPropagation()
                                // While editing, startTextMove keeps the
                                // textarea focused, as in the canvas.
                                if (text && editingTextId === text.id) startTextMove(e, text)
                                else if (text) startTextDrag(e, text)
                                else if (graphic) startGraphicDrag(e, graphic)
                              }}
                            />
                          )}
                        </div>,
                        canvasSectionEl
                      )
                    })()}
                  {/* create-omat's trashcan button above the selection. Portaled
                      into the canvas section (outside the zoom transforms) on the
                      canvas objects' level — like the rotate and move handles,
                      it stays under the editor bar, messages and edge blur. */}
                  {trashPos &&
                    canvasSectionEl &&
                    createPortal(
                      <button
                        ref={trashButtonRef}
                        type="button"
                        aria-label={trashLabelled ? "Remove" : "Delete object"}
                        onPointerDown={e => e.stopPropagation()}
                        onClick={e => {
                          e.stopPropagation()
                          if (selectedTextId) deleteSelectedText()
                          else if (selectedGraphicId) deleteSelectedGraphic()
                          // While Simplify with AI runs: the graphic being
                          // simplified, which ends the run.
                          else if (simplifying)
                            setGraphicElements(prev =>
                              prev.filter(g => g.id !== simplifyRun.graphicId)
                            )
                          // Over "Creating preview", nothing selected: the design.
                          else deleteVisibleDesign()
                        }}
                        style={{
                          transform: trashTransform(trashPos),
                          // Labelled, it's as wide as its text, on the same centre.
                          width: trashLabelled ? "max-content" : TRASH_BUTTON_SIZE,
                          height: TRASH_BUTTON_SIZE,
                        }}
                        // Always red — bar the earlier "See solutions" version,
                        // warning orange while a design-issue warning shows.
                        className={`absolute top-0 left-0 z-[1] ${TRASH_BUTTON_CLASS} ${
                          thinLineShown && !issueInstructions
                            ? "border-[#EA580C] text-[#EA580C] hover:bg-[#FFF7ED]"
                            : "border-[#d01c00] text-[#d01c00] hover:bg-[#ffebeb]"
                        } ${trashLabelled ? "gap-1 pr-2.5 pl-2" : ""}`}
                      >
                        <TrashIcon />
                        {trashLabelled && (
                          <span className="text-xs leading-none font-semibold">Remove</span>
                        )}
                      </button>,
                      canvasSectionEl
                    )}
                  {/* Stitched embroidery preview, overlaid on the design's
                      footprint. Pointer-events pass through so clicking an
                      element beneath selects it and reveals the editable version. */}
                  {embroideryPreviewVisible && designBbox && embroideryRenderedUrl && (
                    <img
                      src={embroideryRenderedUrl}
                      alt=""
                      draggable={false}
                      // The stitched render covers the real elements, so a click on
                      // it must select the element under (or nearest to) the pointer
                      // and start its drag — mouseup then commits the selection.
                      // data-graphic-element keeps the doc-click handler from
                      // deselecting when clicking the design. This makes keyboard
                      // delete reliable for embroidery objects.
                      data-graphic-element="true"
                      onPointerDown={e => {
                        const x = e.clientX
                        const y = e.clientY
                        // By pixel, as on the plain canvas.
                        const hit = canvasElementAt(x, y)
                        if (hit?.kind === "graphic") {
                          startGraphicDrag(e, hit.el)
                          return
                        }
                        if (hit?.kind === "text") {
                          startTextDrag(e, hit.el)
                          return
                        }
                        // No direct hit (clicked stitch bleed or the gap between two
                        // objects): select the nearest element so a click on the
                        // design always selects something.
                        let bestKind: "graphic" | "text" | null = null
                        let bestId: string | null = null
                        let bestDist = Infinity
                        const consider = (
                          kind: "graphic" | "text",
                          id: string,
                          node?: HTMLElement | null
                        ) => {
                          if (!node) return
                          const r = node.getBoundingClientRect()
                          const cx = (r.left + r.right) / 2
                          const cy = (r.top + r.bottom) / 2
                          const d = Math.hypot(x - cx, y - cy)
                          if (d < bestDist) {
                            bestDist = d
                            bestKind = kind
                            bestId = id
                          }
                        }
                        visibleGraphicElements.forEach(g =>
                          consider("graphic", g.id, graphicElementRefs.current[g.id])
                        )
                        visibleTextElements.forEach(t =>
                          consider("text", t.id, textElementRefs.current[t.id])
                        )
                        if (bestKind === "graphic") {
                          const g = visibleGraphicElements.find(x => x.id === bestId)
                          if (g) startGraphicDrag(e, g)
                        } else if (bestKind === "text") {
                          const t = visibleTextElements.find(x => x.id === bestId)
                          if (t) startTextDrag(e, t)
                        }
                      }}
                      className="absolute cursor-move touch-none select-none"
                      // DTF: widened by the patch's reach past the design.
                      style={{
                        left: `${(designBbox.x - (dtf ? dtfPad.x * designBbox.w : 0)) * 100}%`,
                        top: `${(designBbox.y - (dtf ? dtfPad.y * designBbox.h : 0)) * 100}%`,
                        width: `${designBbox.w * (1 + (dtf ? 2 * dtfPad.x : 0)) * 100}%`,
                        height: `${designBbox.h * (1 + (dtf ? 2 * dtfPad.y : 0)) * 100}%`,
                      }}
                    />
                  )}
                  {/* While "Creating preview" runs: a band of light sweeps over
                      the design (.embroidery-scan), the design itself untouched
                      underneath. Masked by the flattened design — cropped to
                      designBbox, so it lines up — so the light only falls on the
                      design's own pixels, never on the product. Above every
                      element (their z keeps climbing), clicks pass through. */}
                  {/* The first stitched preview's zoom tip: a magnifier
                      drifting over the design. */}
                  <ZoomTipLoupe
                    open={zoomTipShown}
                    bbox={designBbox}
                    closeUp={stitchCloseUp}
                    zIndex={designMaxZ + 3}
                    onZoomIn={zoomInFromTip}
                  />
                  {(embroideryLoading || simplifying) && designBbox && designDataUrl && (
                    <div
                      aria-hidden="true"
                      className="embroidery-scan pointer-events-none absolute"
                      style={{
                        left: `${designBbox.x * 100}%`,
                        top: `${designBbox.y * 100}%`,
                        width: `${designBbox.w * 100}%`,
                        height: `${designBbox.h * 100}%`,
                        zIndex: designMaxZ + 1,
                        maskImage: `url(${designDataUrl})`,
                        WebkitMaskImage: `url(${designDataUrl})`,
                        maskSize: "100% 100%",
                        WebkitMaskSize: "100% 100%",
                      }}
                    />
                  )}
                  {/* While Simplify with AI runs or its result is up for review,
                      the design can't be selected or moved — a layer over the
                      print area takes the clicks. It can still be removed, by
                      the trash button. ("Creating preview" doesn't hold it:
                      it can be selected and moved while the check runs.) */}
                  {simplifyRun && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-auto absolute inset-0 cursor-default"
                      style={{ zIndex: designMaxZ + 2 }}
                      onPointerDown={e => e.stopPropagation()}
                      onMouseDown={e => e.stopPropagation()}
                      onClick={e => e.stopPropagation()}
                      onDoubleClick={e => e.stopPropagation()}
                    />
                  )}
                  {/* Simplify with AI's result, up for review: the graphic
                      framed as when selected but without its handles, and
                      under it a before/after switch with Cancel and Accept. */}
                  {(() => {
                    const el =
                      simplifyReview &&
                      visibleGraphicElements.find(g => g.id === simplifyReview.graphicId)
                    if (!el) return null
                    const stop = (e: React.SyntheticEvent) => e.stopPropagation()
                    const controls = (
                      <>
                        <div
                          aria-hidden="true"
                          className="absolute inset-0"
                          style={{
                            transform: `rotate(${el.rotation ?? 0}deg)`,
                            boxShadow: `0 0 0 1px ${SELECTION_TONE.blue.hex}`,
                          }}
                        />
                        <div
                          role="radiogroup"
                          aria-label="Compare with the original"
                          className="absolute bottom-full left-1/2 mb-1 flex -translate-x-1/2 rounded-full bg-white p-1 whitespace-nowrap shadow-xs"
                        >
                            {[
                              { label: "Before", before: true },
                              { label: "After", before: false },
                            ].map(option => (
                              <button
                                key={option.label}
                                type="button"
                                role="radio"
                                aria-checked={simplifyReview.showBefore === option.before}
                                onClick={() => showSimplifyBefore(option.before)}
                                className={`min-h-8 cursor-pointer rounded-full px-3 text-xs font-semibold transition-colors ${
                                  simplifyReview.showBefore === option.before
                                    ? "bg-neutral-200 text-black"
                                    : "text-black hover:bg-neutral-100"
                                }`}
                              >
                                {option.label}
                              </button>
                            ))}
                        </div>
                        <div className="absolute top-full left-1/2 mt-1 flex -translate-x-1/2 gap-2 whitespace-nowrap">
                          <KitButton variant="ghost" size="m" className="bg-white" onClick={cancelSimplified}>
                            Cancel
                          </KitButton>
                          <KitButton size="m" onClick={acceptSimplified}>
                            Accept
                          </KitButton>
                        </div>
                      </>
                    )
                    // Phone: outside the pinch transform, on the graphic's
                    // on-screen box (gizmoBox), so the controls keep their size
                    // at any zoom — as the trash and the selection handles do.
                    if (isDlgMobile) {
                      if (!gizmoBox || !canvasSectionEl) return null
                      return createPortal(
                        <div
                          data-selection-gizmo="true"
                          className="pointer-events-auto absolute top-0 left-0 z-[1]"
                          style={{
                            width: gizmoBox.w,
                            height: gizmoBox.h,
                            transform: `translate(${gizmoBox.cx - gizmoBox.w / 2}px, ${
                              gizmoBox.cy - gizmoBox.h / 2
                            }px)`,
                          }}
                          onPointerDown={stop}
                          onMouseDown={stop}
                          onClick={stop}
                          onDoubleClick={stop}
                        >
                          {controls}
                        </div>,
                        canvasSectionEl
                      )
                    }
                    // pointer-events-auto: the layer the elements sit in lets
                    // clicks through to the canvas, as the elements do.
                    return (
                      <div
                        className="pointer-events-auto absolute"
                        style={{
                          left: `${el.x}%`,
                          top: `${el.y}%`,
                          width: `${el.width}%`,
                          height: `${el.height}%`,
                          zIndex: designMaxZ + 3,
                        }}
                        onPointerDown={stop}
                        onMouseDown={stop}
                        onClick={stop}
                        onDoubleClick={stop}
                      >
                        {controls}
                      </div>
                    )
                  })()}
                  {/* Design exceeds the hoop frame: an orange frame around the
                      object(s), alongside the "Design too large" badge. With the
                      stitched preview up it frames the objects; for several
                      objects it stays up otherwise too — while one is selected
                      and through "Creating preview" — around the whole group,
                      measured live (liveGroupBox), and turns green once the
                      group fits the hoop frame. Both sit flush on the objects'
                      boxes (objectsBox), drawn like their selection frame (a
                      1px ring just outside), so the frame is the same size
                      selected or not, and where the selected object reaches the
                      group's edge the two lines coincide instead of leaving a
                      gap. */}
                  {(() => {
                    // Thin lines too: then there is no stitched preview, and the
                    // frame wraps the original design — the cat and anything
                    // placed with it.
                    const preview =
                      embroideryShown && objectsBox && (embroideryTooLarge || thinLineShown)
                    if (preview) {
                      return (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute"
                          style={{
                            left: `${objectsBox.x * 100}%`,
                            top: `${objectsBox.y * 100}%`,
                            width: `${objectsBox.w * 100}%`,
                            height: `${objectsBox.h * 100}%`,
                            boxShadow: "0 0 0 1px #EA580C",
                          }}
                        />
                      )
                    }
                    // With the thin-line warning up the group is orange too, even
                    // where it fits the hoop frame. Without ?resize=guide the
                    // group is also framed whenever one of it is moved or
                    // resized — blue while it fits, as the selection is.
                    const framedWhileEditing = !embroideryResizeGuide && isManipulating
                    if (
                      !liveGroupBox ||
                      (groupTooLarge === null &&
                        !thinLineShown &&
                        !embroideryMaxSizeTone &&
                        !framedWhileEditing)
                    ) {
                      return null
                    }
                    const groupOrange = groupTooLarge || thinLineShown
                    return (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute"
                        style={
                          {
                            left: `${liveGroupBox.x * 100}%`,
                            top: `${liveGroupBox.y * 100}%`,
                            width: `${liveGroupBox.w * 100}%`,
                            height: `${liveGroupBox.h * 100}%`,
                            "--selection-tone": embroideryMaxSizeTone
                              ? SELECTION_TONE.blue.hex
                              : groupOrange
                                ? "#EA580C"
                                : groupTooLarge === false
                                  ? "#16A34A"
                                  : SELECTION_TONE.blue.hex,
                            boxShadow: selectionFrameShadow,
                            transition: SELECTION_FRAME_TRANSITION,
                          } as CSSProperties
                        }
                      />
                    )
                  })()}
                </div>
              )}
            </div>
            </div>

            {/* Off-screen embroidery renderer — turns the flattened design into
                the stitched look whenever embroidery is the chosen technique. */}
            {/* DTF: the patch renderer in its place, edged in the product
                colour. */}
            {effectivePrintTechnique === "embroidery" && embroiderySrc && dtf && (
              <DtfPatchPreview
                src={embroiderySrc}
                color={appearances[activeColorIndex]?.color ?? "#ffffff"}
                pxPerMm={dtfPxPerMm}
                maxSize={DTF_MAX_RENDER_PX}
                onRendered={(url, pad) => {
                  setDtfPad(pad)
                  setEmbroideryRenderedUrl(url)
                  setEmbroideryRenderStale(false)
                }}
              />
            )}
            {effectivePrintTechnique === "embroidery" && embroiderySrc && !dtf && (
              <EmbroideryPreview
                src={embroiderySrc}
                maxSize={620}
                onRendered={url => {
                  setEmbroideryRenderedUrl(url)
                  setEmbroideryRenderStale(false)
                }}
                style={{
                  position: "absolute",
                  opacity: 0,
                  pointerEvents: "none",
                  width: 1,
                  height: 1,
                }}
              />
            )}


            {/* Contact and Share — two separate pills, top-right of the canvas
                (each carries its own border/fill; see HelpMenu / ShareButton).
                While the editor bar is up it owns the top of the canvas, so
                they recede: blurred and dimmed, with their frames dropped so
                only the glyphs remain. */}
            <div
              className={`max-dlg:hidden absolute top-6 right-6 z-[4] flex items-center gap-2 transition-[filter,opacity] duration-200 ${
                editorBarShown ? "pointer-events-none opacity-60 blur-xs" : ""
              }`}
              data-canvas-actions-plain={editorBarShown ? "true" : undefined}
            >
              <HelpMenu variant="icon" />
              <ShareButton container={creatomatContainer} />
            </div>

            {/* Mobile (<1080px) canvas overlays — top action header (hidden while
                an element is selected, like create-omat) and the dot view
                switcher floating above the dock. Both are dlg:hidden inside. */}
            {!selectedText && !selectedGraphicId && (
              <MobileActionHeader
                // Undo/redo history only ever recorded CS-modal layer edits, which
                // are gone — so these render disabled, like the desktop dock's pair.
                canUndo={false}
                canRedo={false}
                onUndo={() => {}}
                onRedo={() => {}}
                colorName={appearances[activeColorIndex]?.name ?? ""}
                colorHex={appearances[activeColorIndex]?.color ?? "#ffffff"}
                onColorClick={() => setMobileColorDrawerOpen(true)}
                onMoreClick={() => setMobileMoreMenuOpen(true)}
              />
            )}
            {/* Hidden while an object is selected, like the action header —
                the editor bar + Done pill own the screen during editing. */}
            {productData && !selectedText && !selectedGraphicId && (
              <MobileViewSwitcher
                views={productData.views.map(v => ({ id: v.id, name: v.name }))}
                activeIndex={activeViewIndex}
                onSelect={goToViewIndex}
                hidden={mobileDockHidden}
                swapDelayMs={SWAP_DELAY_MS}
              />
            )}
            {/* The earlier designer's embroidery messages, at the top of the
                canvas. The merged designer has them all in the bottom row's
                place instead — on a phone too, where the mobile dock is that
                row (the docks further down) — so these are for it alone. */}
            {!mergedDesigner && (
              <>
            {/* While the stitched render is being generated — create-omat's
                "Creating preview" pill at the top of the canvas. */}
            <EmbroideryPreviewStatus
              loading={embroideryLoading && !!designBbox}
              durationMs={EMBROIDERY_MIN_LOADER_MS}
            />
            {/* Too large for the hoop frame, or a good size again after that
                warning — stacked under the editor bar or the loader while
                either holds the spot, then sliding up into it. Rendered first:
                the badges share a z-index, so this one stays behind the
                thin-line pair as the green badge fades out under them. */}
            <EmbroiderySizeBadge
              status={printSwitched ? "print-switched" : sizeBadgeStatus}
              stack={embroideryBadgeStack}
              combination={isCombination}
              // Shakes only on a refused add to basket — which only happens
              // while a warning shows, so never as the green badge.
              shakeSignal={embroideryShakeSignal}
              onFitToSize={fitDesignToBestSize}
            />
            {/* Thin-line / too-complex warning: arrives in the badge spot with
                "See solutions" under the message, which opens its
                options (ThinLineHelpPopover), replacing the green size badge.
                Shakes when add to basket is refused. */}
            <EmbroiderySizeBadge
              status={designIssueWarning}
              stack={embroideryBadgeStack}
              concealed={thinLineHelpOpen || thinLineHelpPresent}
              shakeSignal={embroideryShakeSignal}
              onSeeOptions={toggleThinLineHelp}
            />
              </>
            )}
            <ThinLineHelpPopover
              instructions={issueInstructions}
              issue={designIssue ?? "thin-line"}
              // A phone gets the same solutions in a bottom drawer instead
              // (MobileDrawer, beside the other mobile sheets).
              open={thinLineHelpOpen && !isDlgMobile}
              onClose={closeThinLineHelp}
              onPresenceChange={setThinLineHelpPresent}
              designSrc={visibleGraphicElements.find(g => g.id === issueGraphicId)?.src ?? null}
              printSavingLabel={printSavingLabel}
              onSimplifyWithAI={simplifyWithAI}
              onSwitchToPrint={switchToStandardPrint}
            />
            {/* Refused add to basket: alongside the shaking warning, an orange
                inner border around the canvas that fades out over 2s. A new key
                per refusal restarts it. */}
            {embroideryShakeSignal + canvasFlash > 0 && (
              <div
                key={`${embroideryShakeSignal}-${canvasFlash}`}
                aria-hidden="true"
                className="canvas-alert-border pointer-events-none absolute inset-0 z-40 rounded-[inherit]"
              />
            )}

            {/* Customer-service mode: draggable gear + modal, bounded to the canvas area. */}
            {csMode && (
              <CustomerServiceMode
                views={csViews}
                activeViewId={activeViewId}
                container={creatomatContainer}
                onReorderLayers={reorderLayers}
                onDeleteLayer={deleteLayer}
                onSessionBegin={beginCsSession}
                onSessionCommit={commitCsSession}
                onSessionRevert={revertCsSession}
                modelImages={previewModelImages}
              />
            )}

            {/* Zoom, product views and print technique in one row under the
                canvas, in place of the controls below. No technique dropdown
                in the DTF version (its technique state stands for the patch
                look) or in CS mode (set in the CS modal, as before). */}
            {mergedDesigner && (
              <MergedBottomRow
                zoom={zoom}
                maxZoom={MAX_ZOOM}
                onZoomStep={stepZoomStop}
                onZoomChange={v => {
                  cancelZoomAnim()
                  setZoomAnimate(false)
                  setZoom(v)
                }}
                onZoomJump={animateZoomTo}
                views={(productData?.views ?? []).map(view => {
                  const thumb = currentAppearance?.views.find(v => v.id === view.id)?.image
                  const viewPaId = view.viewMaps[0]?.printAreaId
                  return {
                    id: view.id,
                    name: view.name,
                    // The catalogue's photo views — "Close-up" and "Neck
                    // Label" — known by name: the views carry no type.
                    photo: /close-?up|neck label/i.test(view.name),
                    // At the tile's size, and at the hover preview's.
                    thumb: (size: number) =>
                      thumb &&
                      productData && (
                        <ViewDesignThumb
                          image={thumb}
                          overlay={getPrintAreaOverlay(productData, view.id)}
                          textElements={textElements.filter(t => t.printAreaId === viewPaId)}
                          graphicElements={graphicElements
                            .filter(g => g.printAreaId === viewPaId)
                            .map(withDisplaySrc)}
                          displaySize={liveCanvasContentSize / zoom}
                          size={size}
                          lightProduct={isLightProductColor(currentAppearance?.color)}
                        />
                      ),
                  }
                })}
                activeViewId={activeViewId}
                onSelectView={id => {
                  setActiveViewId(id)
                  // Switching sides manually — skip the first-run "where to
                  // add" picker for the rest of the session.
                  setFirstAddDone(true)
                }}
                printTechnique={printTechnique}
                onPrintTechnique={requestPrintTechnique}
                techniqueAlert={techniqueAlert}
                onTechniqueAlertDismiss={() => setPendingTechnique(null)}
                embroiderySupported={embroiderySupported}
                showTechnique={!dtf && !csMode}
                hidden={bottomSpotTaken}
                zoomOnly={simplifyReview !== null}
                swapDelayMs={SWAP_DELAY_MS}
              />
            )}
            {/* The design-issue warning in the bottom row's place (desktop),
                swapping with it. The green messages are docks of their own
                (below), so they swap with it by sliding too — out of the
                way and back up — rather than repainting it in place. */}
            {mergedDesigner && (
              <EmbroideryIssueDock
                status={dockedWarning === "good" ? null : dockedWarning}
                combination={isCombination}
                shakeSignal={embroideryShakeSignal}
                onSeeOptions={toggleThinLineHelp}
                onSwitchToPrint={issueInstructions ? switchToStandardPrint : undefined}
                onFitToSize={
                  dockedWarning === "print-too-large" ? fitToPrintSize : fitDesignToBestSize
                }
                // Print's "Upload larger": just opens the Uploads panel (on a
                // phone its drawer), as the earlier "Maximum size" message did.
                onUploadLarger={
                  dockedWarning === "print-too-large"
                    ? () => {
                        setMobileSheetPanel(null)
                        setActivePanel("uploads")
                      }
                    : undefined
                }
                concealed={thinLineHelpOpen || thinLineHelpPresent}
              />
            )}
            {/* The green messages: "Good design size" (back within the hoop
                frame) and, after "Switch to print", "Switched to standard
                print" — in the same spot, arriving from below as the warning
                leaves. Print has no green "good size". */}
            {mergedDesigner && (
              <EmbroideryIssueDock
                status={printSwitched ? "print-switched" : dockedWarning === "good" ? "good" : null}
                onSeeOptions={toggleThinLineHelp}
              />
            )}
            {/* "Creating preview" in the bottom row's place (desktop), swapping
                with it — and with a warning, which waits for it. */}
            {mergedDesigner && (
              <EmbroideryPreviewDock
                loading={creatingPreview && !simplifying}
                durationMs={EMBROIDERY_MIN_LOADER_MS}
              />
            )}
            {/* "Simplifying design for embroidery" there too, while Simplify
                with AI runs. */}
            {mergedDesigner && (
              <EmbroiderySimplifyDock issue={simplifying ? simplifyRun.issue : null} />
            )}

            {/* Zoom control — vertical, bottom-left of the canvas area. Plus on
                top, minus at the bottom; the WedgeSlider is rotated upright. */}
            {!mergedDesigner && (
            <div className="max-dlg:hidden absolute bottom-6 left-6 z-[5] flex w-[48px] flex-col items-center gap-1 rounded-full bg-white py-2.5 shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-105">
              <div className="group/tooltip relative flex">
                <button
                  type="button"
                  aria-label="Zoom in"
                  onClick={() => stepZoomStop(1)}
                  className="flex h-9 w-9 -m-1 cursor-pointer items-center justify-center rounded-full text-black transition-colors duration-300 hover:bg-neutral-100"
                >
                  <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M10.8277 4.06952C10.7796 3.65507 10.4273 3.33337 9.99998 3.33337C9.53974 3.33337 9.16665 3.70647 9.16665 4.16671V9.16671H4.16665L4.06946 9.17231C3.65501 9.22045 3.33331 9.57268 3.33331 10C3.33331 10.4603 3.70641 10.8334 4.16665 10.8334H9.16665V15.8334L9.17225 15.9306C9.22039 16.345 9.57262 16.6667 9.99998 16.6667C10.4602 16.6667 10.8333 16.2936 10.8333 15.8334V10.8334H15.8333L15.9305 10.8278C16.3449 10.7796 16.6666 10.4274 16.6666 10C16.6666 9.5398 16.2935 9.16671 15.8333 9.16671H10.8333V4.16671L10.8277 4.06952Z"
                    />
                  </svg>
                </button>
                <span className="pointer-events-none absolute top-1/2 left-full z-50 ml-2 -translate-y-1/2 rounded-md bg-neutral-900 p-3 text-sm whitespace-nowrap text-neutral-100 shadow-sm opacity-0 transition-opacity group-hover/tooltip:opacity-100 before:absolute before:top-1/2 before:right-full before:h-0 before:w-0 before:-translate-y-1/2 before:border-y-[4px] before:border-y-transparent before:border-r-[4px] before:border-r-neutral-900 before:content-['']">
                  Zoom in
                </span>
              </div>
              {/* Container stays 96px (h-24) so the frame height is unchanged; the
                  slider itself is 8px shorter and centred, leaving a 4px gap at each
                  end between the slider and the +/- buttons' (enlarged) hit areas. */}
              <div className="flex h-24 w-6 items-center justify-center">
                <div className="-rotate-90">
                  <WedgeSlider
                    min={1}
                    max={MAX_ZOOM}
                    value={zoom}
                    onChange={v => {
                      cancelZoomAnim()
                      setZoomAnimate(false)
                      setZoom(v)
                    }}
                    width={88}
                    jumpOnTrackClick
                    // Track-clicks ease to the pressed point with the same rAF
                    // tween as the +/- stops, so the canvas and thumb move together.
                    onJump={animateZoomTo}
                  />
                </div>
              </div>
              <div className="group/tooltip relative flex">
                <button
                  type="button"
                  aria-label="Zoom out"
                  onClick={() => stepZoomStop(-1)}
                  className="flex h-9 w-9 -m-1 cursor-pointer items-center justify-center rounded-full text-black transition-colors duration-300 hover:bg-neutral-100"
                >
                  <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M15.8333 9.16663C16.2935 9.16663 16.6666 9.53972 16.6666 9.99996C16.6666 10.4273 16.3449 10.7795 15.9305 10.8277L15.8333 10.8333H4.16665C3.70641 10.8333 3.33331 10.4602 3.33331 9.99996C3.33331 9.5726 3.65501 9.22037 4.06946 9.17223L4.16665 9.16663H15.8333Z"
                    />
                  </svg>
                </button>
                <span className="pointer-events-none absolute top-1/2 left-full z-50 ml-2 -translate-y-1/2 rounded-md bg-neutral-900 p-3 text-sm whitespace-nowrap text-neutral-100 shadow-sm opacity-0 transition-opacity group-hover/tooltip:opacity-100 before:absolute before:top-1/2 before:right-full before:h-0 before:w-0 before:-translate-y-1/2 before:border-y-[4px] before:border-y-transparent before:border-r-[4px] before:border-r-neutral-900 before:content-['']">
                  Zoom out
                </span>
              </div>
            </div>
            )}

            {/* Model circle (left) + print-technique selection (right), grouped
                at the bottom-right of the canvas. Hidden in CS mode — the print
                technique is set inside the CS modal instead. Currently gated
                off entirely via SHOW_PRINT_TECHNIQUE_SELECTOR. */}
            {SHOW_PRINT_TECHNIQUE_SELECTOR &&
              !csMode &&
              (currentModelImage || productData?.embroidery) && (
              <div className="max-dlg:hidden absolute bottom-6 right-6 z-20 flex items-center gap-1">
                {/* Temporarily hidden — "See all pictures" model circle.
                {currentModelImage && (
                  <div className="group/tooltip relative flex h-[48px] w-[48px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-white p-1 shadow-xs">
                    <span className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 rounded-md bg-neutral-900 p-3 text-sm whitespace-nowrap text-neutral-100 shadow-sm opacity-0 transition-opacity group-hover/tooltip:opacity-100 after:absolute after:top-full after:left-1/2 after:h-0 after:w-0 after:-translate-x-1/2 after:border-x-[4px] after:border-x-transparent after:border-t-[4px] after:border-t-neutral-900 after:content-['']">
                      See all pictures
                    </span>
                    <div className="h-full w-full overflow-hidden rounded-full bg-neutral-100">
                      <img
                        src={currentModelImage}
                        alt={`${productData?.name} on model`}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </div>
                )}
                */}
                {productData?.embroidery && (
                  <Popover.Root
                    open={printTechniqueMenuOpen}
                    onOpenChange={setPrintTechniqueMenuOpen}
                  >
                    <Popover.Trigger asChild>
                      <button
                        type="button"
                        className="flex h-[48px] cursor-pointer items-center gap-2 rounded-full bg-white px-4 text-sm font-medium text-black shadow-xs hover:bg-neutral-50"
                      >
                        <span>
                          {printTechnique === "embroidery" ? "Embroidery" : "Standard print"}
                        </span>
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 12 12"
                          fill="none"
                          className={`text-neutral-500 transition-transform duration-200 ${
                            printTechniqueMenuOpen ? "rotate-180" : ""
                          }`}
                        >
                          <path
                            d="M2.5 4.5L6 8L9.5 4.5"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </button>
                    </Popover.Trigger>
                    <Popover.Portal>
                      <Popover.Content
                        side="top"
                        align="end"
                        sideOffset={8}
                        className="z-[100] w-52 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-lg outline-none"
                      >
                        {(["embroidery", "standard"] as const).map(tech => (
                          <button
                            key={tech}
                            type="button"
                            onClick={() => {
                              setPrintTechnique(tech)
                              setPrintTechniqueMenuOpen(false)
                            }}
                            className={`flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-neutral-50 ${
                              printTechnique === tech ? "bg-neutral-100 font-semibold" : ""
                            }`}
                          >
                            <span>{tech === "embroidery" ? "Embroidery" : "Standard print"}</span>
                            {printTechnique === tech && (
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                                <path
                                  d="M5 12.5L10 17.5L19 7"
                                  stroke="currentColor"
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            )}
                          </button>
                        ))}
                      </Popover.Content>
                    </Popover.Portal>
                  </Popover.Root>
                )}
              </div>
            )}

            {/* Print technique modal — same ScopedDialog infrastructure as product details. */}
            <ScopedDialog
              open={printTechniqueOpen}
              onOpenChange={setPrintTechniqueOpen}
              container={creatomatContainer}
              overlayClassName="rounded-[12px]"
              className="flex max-h-[85%] w-[480px] max-w-[90%] flex-col gap-0 overflow-hidden rounded-2xl bg-white p-0 shadow-xl"
            >
              <div className="flex items-start justify-between gap-4 p-[24px] pb-[16px]">
                <ScopedDialogTitle className="font-display text-[18px] font-[800] leading-tight text-black">
                  Print technique
                </ScopedDialogTitle>
                <ScopedDialogClose
                  aria-label="Close"
                  className="shrink-0 cursor-pointer outline-none focus:outline-none focus-visible:outline-none"
                >
                  <img src="/icons/icon-close-x.svg" alt="" className="h-6 w-6" />
                </ScopedDialogClose>
              </div>
              <div className="flex flex-col overflow-y-auto px-[24px] pb-[24px]">
                {/* Pills — sticky at the top of the scrollable body */}
                <div className="sticky top-0 z-10 -mx-[24px] bg-white px-[24px] pb-4">
                  <div className="flex w-full gap-1 rounded-full bg-[#f0f0f0] p-1">
                    {(["standard", "embroidery"] as const).map(technique => (
                      <button
                        key={technique}
                        type="button"
                        onClick={() => setPrintTechnique(technique)}
                        className={`flex h-10 flex-1 cursor-pointer items-center justify-center rounded-full text-sm font-medium text-black transition-colors ${
                          printTechnique === technique ? "bg-white shadow-sm" : "bg-transparent"
                        }`}
                      >
                        {technique === "standard" ? "Standard print" : "Embroidery"}
                      </button>
                    ))}
                  </div>
                </div>

                {previewLoading ? (
                  <>
                    <div className="mb-4 h-[272px] w-full shrink-0 animate-pulse bg-neutral-200" />
                    <div className="aspect-square w-full shrink-0 animate-pulse bg-neutral-200" />
                  </>
                ) : (
                  <>
                    {/* Close-up: zoomed garment + flattened design (embroidery-rendered when selected).
                        Hidden when there's no design in the current print area. */}
                    {designDataUrl && printAreaOverlay && (
                  <div className="relative mb-4 h-[272px] w-full shrink-0 overflow-hidden bg-[#F4F4F4]">
                    <img
                      src={currentViewImage || "/placeholder.svg"}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover"
                      style={{
                        transform: "scale(6)",
                        transformOrigin: `${printAreaOverlay.left + printAreaOverlay.width / 2}% ${printAreaOverlay.top + printAreaOverlay.height / 2}%`,
                      }}
                    />
                    {(() => {
                      const url =
                        printTechnique === "embroidery" ? embroideryRenderedUrl : designDataUrl
                      return url ? (
                        <div className="absolute inset-0 flex items-center justify-center p-10">
                          <img src={url} alt="" className="max-h-full max-w-full object-contain" />
                        </div>
                      ) : (
                        <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-sm text-black">
                          Processing…
                        </span>
                      )
                    })()}
                  </div>
                )}

                {/* Full-width model image. For the Women's Premium Organic Top (943) the
                    rendered design is composited onto the model's chest; other products
                    show the plain model image. */}
                {currentModelImage && (
                  <div className="relative w-full shrink-0">
                    <img
                      src={currentModelImage}
                      alt={`${productData?.name} model`}
                      className="block w-full bg-[#F4F4F4]"
                    />
                    {productData?.id === "943" &&
                      designDataUrl &&
                      designBbox &&
                      (() => {
                        const url =
                          printTechnique === "embroidery" ? embroideryRenderedUrl : designDataUrl
                        if (!url) return null
                        // The 943 chest print-area footprint on the model image (% of image).
                        // Height derives from the print-area aspect so the design isn't distorted.
                        const paAspect =
                          printAreaPxSize.width > 0 && printAreaPxSize.height > 0
                            ? printAreaPxSize.height / printAreaPxSize.width
                            : 1.25
                        const regionW = 20 // % of image width — restricted chest print zone
                        const regionH = regionW * paAspect
                        const regionLeft = 48 - regionW / 2
                        const regionTop = 51 - regionH / 2
                        // Embroidery clamps the design to the hoop frame.
                        const bbox =
                          printTechnique === "embroidery"
                            ? clampEmbroideryBbox(designBbox, embroideryHoopFrame)
                            : designBbox
                        // Place the design at its true position/size within that region.
                        return (
                          <img
                            src={url}
                            alt=""
                            className="absolute"
                            style={{
                              left: `${regionLeft + bbox.x * regionW}%`,
                              top: `${regionTop + bbox.y * regionH}%`,
                              width: `${bbox.w * regionW}%`,
                              height: `${bbox.h * regionH}%`,
                              objectFit: "fill",
                            }}
                          />
                        )
                      })()}
                    {/* Embroidery size warning — overlaid on top of the model image. */}
                    {embroiderySizeWarning && (
                      <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 flex flex-col gap-2 border border-[#EA580C] bg-white p-3 text-sm font-medium">
                        <div className="flex items-center gap-1">
                          <span className="flex size-[18px] shrink-0 items-center justify-center rounded-full bg-[#EA580C] text-[11px] leading-none font-bold text-white">
                            !
                          </span>
                          <span className="font-semibold text-[#C2410C]">Attention</span>
                        </div>
                        <span className="text-black">
                          We have to stitch your design smaller. This is the maximum size allowed.
                          Adjust your design if you are not happy with the result.
                        </span>
                      </div>
                    )}
                  </div>
                    )}
                  </>
                )}
              </div>
            </ScopedDialog>

            {(["graphics", "uploads", "ai", "templates"] as const).map(panel => (
              <div
                key={panel}
                className={`max-dlg:hidden absolute z-30 inset-y-[4px] left-[4px] w-[375px] rounded-[12px] bg-white shadow-[32px_0px_50px_0px_rgba(0,0,0,0.05)] flex flex-col transition-transform duration-300 ease-out ${
                  activePanel === panel ? "translate-x-0" : "-translate-x-[calc(100%+100px)]"
                }`}
              >
                {/* No title on the AI panel, as in create-omat (its style grid
                    has its own); the Designs & Graphics panel carries its own
                    title above its search. Templates is only its title for now. */}
                {(panel === "uploads" || panel === "templates") && (
                  <h2 className="font-display text-[18px] font-medium text-black px-6 pt-6 pb-4 capitalize flex-shrink-0">
                    {panel}
                  </h2>
                )}
                {panel === "uploads" && (
                  <UploadPanel
                    persist
                    onPlaceImage={addGraphicElement}
                    pending={pendingPanelUpload}
                    onPendingConsumed={() => setPendingPanelUpload(null)}
                  />
                )}
                {panel === "graphics" && (
                  // Dragging a card onto the canvas places it where it is
                  // dropped; clicking still centres it.
                  <DesignsPanel
                    layout="desktop"
                    onPick={design => addGraphicElement(design.src)}
                    onDragStart={(e, design) =>
                      startImageDrag(e, { src: design.src, source: "marketplace-design" })
                    }
                  />
                )}
                {panel === "ai" && (
                  <AIPanel />
                )}
                <button
                  type="button"
                  aria-label={`Close ${panel} panel`}
                  onClick={() => setActivePanel(null)}
                  className="absolute -right-3.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-2xl border border-neutral-200 bg-white px-0.5 py-3 hover:bg-neutral-50"
                >
                  <img src="/icons/icon-chevron-left.svg" alt="" className="size-6" />
                </button>
              </div>
            ))}

            {/* Design editor bar — like create-omat, the SAME bar shows on
                desktop and mobile (a selected image gets the floating pill over
                the canvas on both; the mobile dock swaps to the Done button). */}
            <GraphicEditorBar
              show={graphicEditorBarShown}
              isAi={!!graphicElements.find(g => g.id === selectedGraphicId)?.isAi}
              isEmbroidery={effectivePrintTechnique === "embroidery"}
              onShape={() => toggleImagePanel("shapes")}
              onEffects={() => toggleImagePanel("effects")}
              colors={selectedGraphicShownColors}
              onColors={() => toggleImagePanel("colors")}
              onFlip={flipSelectedGraphic}
              onDuplicate={duplicateSelectedGraphic}
              onDelete={deleteSelectedGraphic}
            />

            {/* Desktop Shape and Effects panels — create-omat's GridPanel on
                Shape / Effects. Below dlg the "Edit image" sheet's tabs stand
                in for them. */}
            <div className="contents max-dlg:hidden">
              <ShapePanel
                open={imagePanelShown === "shapes"}
                onClose={() => setImagePanel(null)}
                currentShapeId={selectedGraphic?.shape ?? null}
                onChange={applyShapeToSelectedGraphic}
              />
              <EffectsPanel
                open={imagePanelShown === "effects"}
                onClose={() => setImagePanel(null)}
                current={selectedGraphic?.effect ?? null}
                onPick={applyEffectToSelectedGraphic}
                onValueChange={changeSelectedGraphicEffectValue}
              />
              <ImageColorsPanel
                open={imagePanelShown === "colors"}
                onClose={() => setImagePanel(null)}
                imageId={selectedGraphic?.id ?? null}
                colors={selectedGraphicArtwork.map((initialColor, i) => ({
                  initialColor,
                  currentColor: selectedGraphicShownColors[i] ?? initialColor,
                }))}
                onChange={changeSelectedGraphicColor}
                onReset={resetSelectedGraphicColors}
                threads={threadColorsOnly}
              />
            </div>

            {/* Mobile text editor bar — rendered here, beside the design bar,
                so both are positioned against the canvas: they are the same
                floating pill in the same place, one per selection type. On
                mobile a tap selects and shows this; the sheet opens only when
                one of its items is tapped, at that item's panel, which is
                create-omat's flow (EditorBar textMobile -> MobileEditDrawer). */}
            <MobileEditorBar
              show={isDlgMobile && !!selectedText && !editingTextId && !mobileSheetPanel}
              color={selectedText?.color ?? "#000000"}
              colorSet={!!selectedText?.colorSet}
              onWrite={() => {
                if (!selectedTextId) return
                const id = selectedTextId
                // Two separate synchronous commits, in this order, both still
                // inside the tap. First the sheet closes and React commits that,
                // so the drawer's focus management is finished before the
                // textarea exists — done in one commit, the drawer restores focus
                // out of the textarea on its way down and iOS never raises the
                // keyboard. Then the textarea mounts and takes focus (see its ref).
                // This is create-omat's sequence: flushSync(onClose), then
                // enterEditMode().
                flushSync(() => setMobileSheetPanel(null))
                flushSync(() => setEditingTextId(id))
  // And once more now the element is really in the document. The ref's
  // focus() runs mid-commit, which iOS sometimes declines for a node it
  // has not laid out yet; this one is post-commit and still inside the
  // same tap, which is the moment Safari does honour.
  document.querySelector<HTMLTextAreaElement>("[data-text-element] textarea")?.focus()
              }}
              onPanel={panel => setMobileSheetPanel(panel)}
              onDuplicate={duplicateSelectedText}
              onDelete={deleteSelectedText}
            />

            {/* Desktop text-selection UI — below dlg the mobile edit sheet
                replaces these three (wrapper is display:contents on desktop, so
                layout is untouched there). */}
            <div className="contents max-dlg:hidden">
            <EditorBar
              show={textEditorBarShown}
              fontSize={selectedText?.fontSize ?? 32}
              fontFamily={selectedText?.fontFamily ?? DEFAULT_FONT_FAMILY}
              color={selectedText?.color ?? "#000000"}
              isDefaultColor={!selectedText?.colorSet}
              textAlign={selectedText?.textAlign ?? "left"}
              bold={!!selectedText?.bold}
              italic={!!selectedText?.italic}
              underline={!!selectedText?.underline}
              canBold={fontCaps.canBold}
              canItalic={fontCaps.canItalic}
              canAlign={!selectedText?.textPath}
              curved={!!selectedText?.textPath}
              maxFontSize={maxFontSize}
              // Curved text is always centre-aligned (the renderer anchors the
              // run's middle to the path), so the align toggle pins to center
              // while a path is set instead of cycling.
              onTextAlignChange={align =>
                updateSelectedText({ textAlign: selectedText?.textPath ? "center" : align })
              }
              onToggleBold={() => updateSelectedText({ bold: !selectedText?.bold })}
              onToggleItalic={() => updateSelectedText({ italic: !selectedText?.italic })}
              onToggleUnderline={() => updateSelectedText({ underline: !selectedText?.underline })}
              onFontSizeChange={size => updateSelectedText({ fontSize: size })}
              onFontSizeCommit={commitTextSize}
              onFontFamilyClick={() =>
                setFontPanelOpen(o => {
                  const next = !o
                  if (next) setTextColorPanelOpen(false)
                  return next
                })
              }
              onColorClick={() =>
                setTextColorPanelOpen(o => {
                  const next = !o
                  if (next) {
                    setFontPanelOpen(false)
                    setCurvePanelOpen(false)
                  }
                  return next
                })
              }
              onCurveClick={() =>
                setCurvePanelOpen(o => {
                  const next = !o
                  if (next) {
                    setFontPanelOpen(false)
                    setTextColorPanelOpen(false)
                    // Nothing is applied on open: the panel's default is "Do not
                    // curve", so the text stays straight until a curve is picked.
                  }
                  return next
                })
              }
              onDuplicate={duplicateSelectedText}
              onDelete={deleteSelectedText}
            />

            <TextColorPanel
              open={textColorPanelOpen && !!selectedText}
              onClose={() => setTextColorPanelOpen(false)}
              currentColor={selectedTextShownColor}
              onChange={color => updateSelectedText({ color, colorSet: true })}
              // Embroidery: the thread colours, under their names.
              palette={threadColorsOnly ? THREAD_PALETTE : undefined}
              colorLabel={
                threadColorsOnly && selectedText
                  ? threadColorName(selectedTextShownColor)
                  : undefined
              }
            />

            <FontPanel
              open={fontPanelOpen && !!selectedText}
              onClose={() => setFontPanelOpen(false)}
              currentFontFamily={selectedText?.fontFamily ?? DEFAULT_FONT_FAMILY}
              onChange={family => updateSelectedText({ fontFamily: family })}
              embroidery={threadColorsOnly}
            />

            <TextPathPanel
              open={curvePanelOpen && !!selectedText}
              onClose={() => setCurvePanelOpen(false)}
              curveId={curveIdForPath(selectedText?.textPath)}
              onCurveChange={changeTextCurve}
            />
            </div>
          </div>
          {/* View selector — single rounded button + dropdown of all views.
              Only with mergedDesigner off; the bottom row (MergedBottomRow)
              has its own. */}
          {productData && productData.views.length > 1 && !mergedDesigner && (
            <div
              data-view-dropdown
              // Sits outside #canvas-section (so it stays sharp when it is
              // itself the control in use), which means it needs the size-sheet
              // blur applied separately.
              className={`max-dlg:hidden absolute ${
                DESKTOP_VIEW_SWITCHER === "thumbs" ? "bottom-2" : "bottom-6"
              } left-1/2 -translate-x-1/2 ${
                viewDropdownOpen ? "z-50" : "z-20"
              } ${dimForSizeSheet ? "pointer-events-none" : ""}`}
              style={{
                transition: "filter 0.3s ease",
                filter:
                  dimForSizeSheet || thinLineHelpOpen
                    ? `blur(${VIEW_DROPDOWN_BLUR_PX}px)`
                    : "none",
              }}
            >
              {/* ===== PREVIOUS VERSION (kept, gated off) ============================
                  The pill button + view-thumbnail dropdown, incl. the first-run
                  "where do you want to place?" picker. Set DESKTOP_VIEW_SWITCHER
                  to "dropdown" (top of file) to come back to it.
                  ==================================================== */}
              {DESKTOP_VIEW_SWITCHER === "dropdown" && (
                <>
              <div
                className={`absolute bottom-full left-1/2 mb-2 flex w-max max-w-[calc(100cqw-100px)] origin-bottom -translate-x-1/2 flex-col gap-3 rounded-2xl bg-white p-6 shadow-xl transition-all duration-150 ease-out ${
                  viewDropdownOpen
                    ? "scale-100 opacity-100"
                    : "pointer-events-none scale-95 opacity-0"
                }`}
              >
                {/* First-run only: prompt the user to choose the target side. */}
                {viewPickerForAdd && (
                  <div className="mb-4 self-center text-center font-display text-[15px] font-medium text-black">
                    Where do you want to place?
                  </div>
                )}
                <div className="flex flex-wrap justify-center gap-2">
                  {productData.views
                    .filter(
                      view =>
                        // In the first-run picker, only offer views you can
                        // actually place a design on.
                        !viewPickerForAdd || getPrintAreaOverlay(productData, view.id) != null
                    )
                    .map(view => {
                    const thumb = currentAppearance?.views.find(v => v.id === view.id)?.image
                    const selected = !viewPickerForAdd && activeViewId === view.id
                    const viewPaId = view.viewMaps[0]?.printAreaId
                    const viewOverlay = getPrintAreaOverlay(productData, view.id)
                    const viewTexts = textElements.filter(t => t.printAreaId === viewPaId)
                    const viewGraphics = graphicElements.filter(g => g.printAreaId === viewPaId)
                    return (
                      <button
                        key={view.id}
                        type="button"
                        onClick={() => {
                          setActiveViewId(view.id)
                          setViewDropdownOpen(false)
                          if (viewPickerForAdd) {
                            setViewPickerForAdd(false)
                            setFirstAddDone(true)
                            setRunPendingAdd(true)
                          } else {
                            // The user opened the view dropdown and switched
                            // sides on their own — they've discovered view
                            // switching, so skip the first-run "where to add"
                            // picker for the rest of the session.
                            setFirstAddDone(true)
                          }
                        }}
                        className="group flex w-28 cursor-pointer flex-col items-center gap-1.5"
                      >
                        <div
                          className={`flex aspect-[4/5] w-full items-center justify-center overflow-hidden rounded-[8px] border-2 px-1 py-2 ${
                            selected
                              ? "border-black bg-neutral-100"
                              : "border-transparent bg-neutral-100 group-hover:bg-neutral-200"
                          }`}
                        >
                          {thumb && (
                            <div className="relative h-[100px] w-[100px] overflow-hidden rounded-[8px]">
                              <ViewDesignThumb
                                image={thumb}
                                overlay={viewOverlay}
                                textElements={viewTexts}
                                graphicElements={viewGraphics.map(withDisplaySrc)}
                                displaySize={liveCanvasContentSize / zoom}
                                size={100}
                              />
                            </div>
                          )}
                        </div>
                        <span
                          className={`text-center text-sm ${
                            selected
                              ? "font-semibold text-black"
                              : "text-neutral-800 group-hover:text-black"
                          }`}
                        >
                          {view.name}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
              {/* OLD view selector — the single rounded button that opened the
                  thumbnail dropdown. Hidden for now (display:none) while we trial
                  the dot-based switcher below; all its logic + the dropdown above
                  (incl. the first-run "where to add" picker) are kept intact. */}
              <button
                type="button"
                onClick={() =>
                  setViewDropdownOpen(o => {
                    const next = !o
                    // Closing the dropdown during the first-run picker cancels
                    // the add flow, same as clicking outside.
                    if (!next && viewPickerForAdd) {
                      setViewPickerForAdd(false)
                      pendingAddIntentRef.current = null
                      pendingGraphicRef.current = null
                    }
                    return next
                  })
                }
                className="flex h-[48px] items-center gap-2 rounded-full bg-white px-4 text-sm font-medium text-black shadow-xs hover:bg-neutral-50 cursor-pointer"
              >
                {!viewPickerForAdd && (
                  <span>{currentView?.name ?? productData.views[0]?.name}</span>
                )}
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  fill="none"
                  className={`text-neutral-500 transition-transform ${viewDropdownOpen ? "rotate-180" : ""}`}
                >
                  <path
                    d="M2.5 4.5L6 8L9.5 4.5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
                </>
              )}
              {/* ===== END PREVIOUS VERSION ===== */}

              {/* create-omat's ProductAreas desktop row (ProductAreas.tsx →
                  ProductAreasDesktopView): one 44px thumbnail per view in a white
                  p-1 box — black border when selected, neutral border on hover —
                  with the view label under it, visible for the selected view and
                  fading in on hover for the rest. The current design is
                  composited into each thumb via ViewDesignThumb. */}
              {DESKTOP_VIEW_SWITCHER === "thumbs" && (
                <div className="flex items-start gap-1.5">
                  {productData.views.map(view => {
                    const thumb = currentAppearance?.views.find(v => v.id === view.id)?.image
                    const selected = activeViewId === view.id
                    const viewPaId = view.viewMaps[0]?.printAreaId
                    const viewOverlay = getPrintAreaOverlay(productData, view.id)
                    const viewTexts = textElements.filter(t => t.printAreaId === viewPaId)
                    const viewGraphics = graphicElements.filter(g => g.printAreaId === viewPaId)
                    return (
                      <button
                        key={view.id}
                        type="button"
                        aria-label={view.name}
                        aria-current={selected}
                        onClick={() => {
                          setActiveViewId(view.id)
                          // Switching sides manually — skip the first-run
                          // "where to add" picker for the rest of the session.
                          setFirstAddDone(true)
                        }}
                        className="group flex cursor-pointer flex-col items-center gap-2"
                      >
                        <div
                          className={`relative box-border flex-none rounded-md border bg-white p-1 ${
                            selected
                              ? "border-black"
                              : "border-transparent group-hover:border-neutral-200"
                          }`}
                        >
                          <div className="relative size-[44px] overflow-hidden">
                            {thumb && (
                              <ViewDesignThumb
                                image={thumb}
                                overlay={viewOverlay}
                                textElements={viewTexts}
                                graphicElements={viewGraphics.map(withDisplaySrc)}
                                displaySize={liveCanvasContentSize / zoom}
                                size={44}
                                lightProduct={isLightProductColor(currentAppearance?.color)}
                              />
                            )}
                          </div>
                        </div>
                        <p
                          className={`w-[52px] break-words text-center text-xs font-semibold ${
                            selected
                              ? "text-black opacity-100"
                              : "text-neutral-700 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                          }`}
                        >
                          {view.name}
                        </p>
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Dot-based view switcher (disabled — dropdown version active). The
                  active view name sits above a pill of prev/next chevrons and one
                  dot per view (active = open ring, others = small filled dots). */}
              {false && (
                <div className="flex flex-col items-center gap-1.5">
                  {/* Keyed by the active view so the label re-mounts and fades in
                      on every view change (same 300ms timing as the dots). */}
                  <span
                    key={activeViewId}
                    className="font-sans text-[12px] font-semibold uppercase tracking-[0.1em] text-neutral-700 animate-in fade-in duration-300 ease-out"
                  >
                    {currentView?.name ?? productData.views[0]?.name}
                  </span>
                  <div className="relative flex h-[48px] items-center gap-[18px] rounded-full bg-white px-3 shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-105">
                    {/* Preview popover for the hovered dot — floats 4px above the
                        white pill and shows the view's design composited. */}
                    <div
                      className={`pointer-events-none absolute bottom-full left-1/2 z-50 mb-1 -translate-x-1/2 origin-bottom transition-all duration-150 ease-out ${
                        hoveredPreviewViewId ? "scale-100 opacity-100" : "scale-95 opacity-0"
                      }`}
                    >
                      {previewThumb && (
                        <div className="rounded-xl bg-white p-2 pb-3 shadow-xl">
                          {/* Keyed by the view so the preview simply fades in when
                              you move to another dot. */}
                          <div
                            key={previewViewId}
                            className="flex flex-col items-center gap-3"
                          >
                            <div className="relative h-[160px] w-[160px] overflow-hidden rounded-xl">
                              <ViewDesignThumb
                                image={previewThumb ?? ""}
                                overlay={previewOverlay}
                                textElements={previewTexts}
                                graphicElements={previewGraphics.map(withDisplaySrc)}
                                displaySize={liveCanvasContentSize / zoom}
                                size={160}
                              />
                            </div>
                            <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.1em] text-black">
                              {previewView?.name}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label="Previous view"
                      disabled={activeViewIndex <= 0}
                      onClick={() => goToViewIndex(activeViewIndex - 1)}
                      className="flex size-9 -m-1 items-center justify-center rounded-full text-black transition-[color,background-color,opacity] duration-300 ease-out hover:bg-neutral-100 disabled:pointer-events-none disabled:opacity-30 cursor-pointer"
                    >
                      <span
                        aria-hidden
                        className="size-5 bg-current"
                        style={chevronMask("/icons/icon-chevron-left.svg")}
                      />
                    </button>
                    {/* Dots hug their own size with a uniform gap, so spacing is
                        measured edge-to-edge (active and inactive sit the same
                        distance apart). Hover-grow uses a transform so it never
                        shifts the layout. */}
                    <div className="flex items-center gap-2.5">
                      {productData.views.map((view, i) => {
                        const active = view.id === activeViewId
                        return (
                          <button
                            key={view.id}
                            type="button"
                            aria-label={view.name}
                            aria-current={active}
                            onClick={() => goToViewIndex(i)}
                            onMouseEnter={() =>
                              setHoveredPreviewViewId(active ? null : view.id)
                            }
                            onMouseLeave={() => setHoveredPreviewViewId(null)}
                            // Each dot's hover area extends 5px per side (half the
                            // 10px gap-2.5), so adjacent hover boxes meet exactly —
                            // sweeping across never lands in a dead gap. The matching
                            // negative margin keeps the visible dot spacing unchanged.
                            className="group flex items-center justify-center cursor-pointer p-[5px] -m-[5px] transition-all duration-300 ease-out"
                          >
                            <span
                              className={`rounded-full transition-all duration-300 ease-out ${
                                active
                                  ? "size-3 border-2 border-black bg-transparent"
                                  : "size-1 bg-black group-hover:scale-[3]"
                              }`}
                            />
                          </button>
                        )
                      })}
                    </div>
                    <button
                      type="button"
                      aria-label="Next view"
                      disabled={activeViewIndex >= productData.views.length - 1}
                      onClick={() => goToViewIndex(activeViewIndex + 1)}
                      className="flex size-9 -m-1 items-center justify-center rounded-full text-black transition-[color,background-color,opacity] duration-300 ease-out hover:bg-neutral-100 disabled:pointer-events-none disabled:opacity-30 cursor-pointer"
                    >
                      <span
                        aria-hidden
                        className="size-5 bg-current"
                        style={chevronMask("/icons/icon-chevron-right.svg")}
                      />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          </div>

          {/* The rail's frame/background is its own layer so it can blur with
              the design while the controls on top of it stay sharp — a filter on
              the column itself would take its children with it. Outside the
              scroll container, so it doesn't scroll away. */}
          <div className="max-dlg:hidden relative shrink-0 w-[470px] h-full">
            <div
              aria-hidden
              className="absolute inset-0 rounded-[12px] bg-[#F4F4F4]"
              style={{
                transition: "filter 0.3s ease",
                filter:
                  viewDropdownOpen || dimForSizeSheet
                    ? `blur(${VIEW_DROPDOWN_BLUR_PX}px)`
                    : "none",
              }}
            />
          <div
            ref={rightSectionRef}
            id="right-section"
            className={`relative h-full p-[24px] pb-3 overflow-y-auto rounded-[12px] flex flex-col ${
              viewDropdownOpen ? "pointer-events-none" : ""
            }`}
            style={{
              transition: "filter 0.3s ease",
              filter: viewDropdownOpen ? `blur(${VIEW_DROPDOWN_BLUR_PX}px)` : "none",
            }}
          >
            {/* Intro skeleton overlay (fades out after the skeleton phase) */}
            {loadPhase !== "done" && (
              <div
                className={`absolute inset-0 z-30 flex flex-col gap-4 rounded-[12px] bg-[#F4F4F4] p-[24px] transition-opacity duration-300 ${
                  loadPhase === "skeleton" ? "opacity-100" : "pointer-events-none opacity-0"
                }`}
              >
                <div className="h-6 w-3/4 animate-pulse rounded bg-neutral-200/70" />
                <div className="h-4 w-1/3 animate-pulse rounded bg-neutral-200/70" />
                <div className="mt-2 flex gap-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-8 w-8 animate-pulse rounded-full bg-neutral-200/70" />
                  ))}
                </div>
                <div className="mt-4 grid grid-cols-4 gap-2">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="h-9 animate-pulse rounded bg-neutral-200/70" />
                  ))}
                </div>
                <div className="mt-auto h-12 w-full animate-pulse rounded bg-neutral-200/70" />
              </div>
            )}
            {/* Title, details link and colour swatches are out of play while
                the size sheet is open — dim them with the design, leaving only
                the purchase controls below sharp. */}
            <div
              id="top-part"
              className={`flex-shrink-0 ${dimForSizeSheet ? "pointer-events-none" : ""}`}
              style={{
                transition: "filter 0.3s ease",
                filter: dimForSizeSheet ? `blur(${VIEW_DROPDOWN_BLUR_PX}px)` : "none",
              }}
            >
              <div className="flex items-start justify-between mb-[8px]">
                {/* One line — a two-line title pushed everything below it down
                    as the shopper switched products. Faded at the edge rather
                    than ellipsised, and the fades are overlay gradients rather
                    than a mask: mask-image cannot be transitioned, and these
                    have to cross-fade as the name slides.
                    No `title` either: the browser's native tooltip fought the
                    hover slide, which already reveals the full name. */}
                <h1
                  ref={titleRef}
                  className="group/title font-display relative min-w-0 overflow-hidden text-[20px] leading-tight font-[800] whitespace-nowrap text-black"
                  style={
                    {
                      "--title-shift": `-${titleOverflowPx}px`,
                      "--title-slide": `${Math.max(300, titleOverflowPx * 12)}ms`,
                    } as CSSProperties
                  }
                >
                  {/* Hovering slides the name far enough left to read its end,
                      then it slides back. transition-[translate], not
                      transition-transform: Tailwind v4 compiles translate-x to
                      the standalone `translate` property, which
                      transition-transform does not cover. Pace is ~12ms/px so a
                      longer name takes proportionally longer. */}
                  <span
                    className="inline-block transition-[translate] duration-[var(--title-slide)] ease-in-out group-hover/title:translate-x-[var(--title-shift)]"
                  >
                    {productData?.name ?? ""}
                  </span>
                  {titleOverflows && (
                    <>
                      {/* Left fade: appears the moment the name starts moving
                          (there is now text hidden off-screen left). On hover
                          out it must NOT vanish while the name is still sliding
                          back — the base state delays its fade-out by the slide
                          duration, so it clears only once the start of the name
                          has fully returned, with the same smooth fade as the
                          right one. */}
                      <span
                        aria-hidden
                        className="pointer-events-none absolute inset-y-0 left-0 w-[48px] bg-gradient-to-r from-[#F4F4F4] to-transparent opacity-0 transition-opacity duration-[450ms] ease-out [transition-delay:var(--title-slide)] group-hover/title:opacity-100 group-hover/title:[transition-delay:0ms]"
                      />
                      {/* Right fade: the default state. It clears only once the
                          slide has hit the far end (delayed by the slide
                          duration) with a smooth fade, and comes straight back
                          the moment the name starts sliding home. */}
                      <span
                        aria-hidden
                        className="pointer-events-none absolute inset-y-0 right-0 w-[48px] bg-gradient-to-l from-[#F4F4F4] to-transparent opacity-100 transition-opacity duration-[450ms] ease-out [transition-delay:0ms] group-hover/title:opacity-0 group-hover/title:[transition-delay:var(--title-slide)]"
                      />
                    </>
                  )}
                </h1>
              </div>
              <button
                type="button"
                onClick={() => setDetailsOpen(true)}
                className="inline-flex cursor-pointer items-center gap-2 text-[14px] text-black outline-none"
              >
                <>
                    {/* Supplied Ruler glyph, on currentColor — the same one the
                        size sheet's guide toggle uses. */}
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      className="shrink-0"
                      aria-hidden="true"
                    >
                      <path
                        d="M19 3C20.0543 3 20.9177 3.81581 20.9941 4.85059L21 5V10C21 11.0543 20.1842 11.9177 19.1494 11.9941L19 12H12V19C12 20.0543 11.1842 20.9177 10.1494 20.9941L10 21H5C3.9457 21 3.0823 20.1842 3.00586 19.1494L3 19V5C3 3.9457 3.81581 3.08229 4.85059 3.00586L5 3H19ZM5 7H6C6.55228 7 7 7.44772 7 8C7 8.51284 6.61355 8.9354 6.11621 8.99316L6 9H5V11H7C7.55228 11 8 11.4477 8 12C8 12.5128 7.61355 12.9354 7.11621 12.9932L7 13H5V15H6C6.55228 15 7 15.4477 7 16C7 16.5128 6.61355 16.9354 6.11621 16.9932L6 17H5V19H10V12C10 10.9457 10.8158 10.0823 11.8506 10.0059L12 10H19V5H17V6C17 6.55228 16.5523 7 16 7C15.4872 7 15.0646 6.61355 15.0068 6.11621L15 6V5H13V7C13 7.55228 12.5523 8 12 8C11.4872 8 11.0646 7.61355 11.0068 7.11621L11 7V5H9V6C9 6.55228 8.55228 7 8 7C7.48716 7 7.0646 6.61355 7.00684 6.11621L7 6V5H5V7Z"
                        fill="currentColor"
                      />
                    </svg>
                    <span className="underline underline-offset-4">See product details</span>
                </>
              </button>

              <div id="select-color" className="mb-2">
                {/* No flex gap: the 4px either side of the middot comes from
                    its own mx-1, so the spacing is symmetric around it. */}
                <div className="mt-6 mb-[12px] flex w-full items-baseline">
                  {/* shrink-0: the colour name always wins the space it needs;
                      whatever is left is the sold-out list's budget. */}
                  <span className="shrink-0 text-left text-[12px] font-bold tracking-[0.08em] whitespace-nowrap text-[#6A6A6A] uppercase">
                    COLOR: <span className="text-[#000000]">{selectedColor.toUpperCase()}</span>
                  </span>
                  {/* H1 — availability belongs with the colour that determines
                      it: the sizes sold out in THIS colour, right after the
                      colour name behind a middot.
                      Always rendered, hidden when the colour is fully stocked:
                      the 16px middot sets this line's height, so removing the
                      node outright would shift the swatches below as the
                      shopper moves between colours.
                      group/oos is the whole remaining row: one hover target
                      covering every size label. It is NOT the element that
                      clips — an overflow-hidden ancestor would swallow the
                      tooltip — so the truncation sits on the inner span. */}
                    <span
                      // No flex-1: the group is only as wide as its content, so
                      // the hover area does not stretch across the empty rest
                      // of the row. min-w-0 still lets it shrink (and the inner
                      // span ellipsise) when the list is long.
                      className={`group/oos relative flex min-w-0 items-baseline text-[14px] font-medium text-[var(--sprd-neutral-700)] ${
                        (outOfStockMap[appearances[activeColorIndex]?.id] ?? []).length > 0
                          ? ""
                          : "invisible"
                      }`}
                    >
                      {/* 16px either side, one step larger than the text it
                          separates. */}
                      <span aria-hidden className="mx-4 shrink-0 text-[16px]">
                        ·
                      </span>
                      {/* Comma-separated, each size struck through (the commas
                          are not). Ellipsised rather than wrapped: this line
                          must stay one line however many sizes are sold out.
                          A one-size product has no size worth naming ("One
                          Size" struck through says nothing), so it just states
                          the fact — the colour stays selectable either way. */}
                      <span className="min-w-0 truncate">
                        {sizes.length <= 1
                          ? "Out of stock"
                          : (outOfStockMap[appearances[activeColorIndex]?.id] ?? []).map(
                              (size, i) => (
                                <span key={size}>
                                  {i > 0 ? ", " : ""}
                                  <span className="line-through">{size}</span>
                                </span>
                              )
                            )}
                      </span>
                      {/* Same tooltip as the undo/redo buttons — neutral-900,
                          p-3, 14px, with the little arrow — but two lines: what
                          this colour still has, in green, above what it has run
                          out of. Opens upward so it does not cover the swatches
                          below. */}
                      <span className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 flex -translate-x-1/2 flex-col gap-1 rounded-md bg-neutral-900 p-3 text-sm whitespace-nowrap text-neutral-100 opacity-0 shadow-sm transition-opacity group-hover/oos:opacity-100 after:absolute after:top-full after:left-1/2 after:h-0 after:w-0 after:-translate-x-1/2 after:border-x-[4px] after:border-x-transparent after:border-t-[4px] after:border-t-neutral-900 after:content-['']">
                        {sizes.length <= 1 ? (
                          <span>This colour is currently out of stock</span>
                        ) : (
                          (() => {
                            // Everything not in the out-of-stock list, in the
                            // product's own size order.
                            const gone = outOfStockMap[appearances[activeColorIndex]?.id] ?? []
                            const available = sizes.filter(size => !gone.includes(size))
                            return (
                              <>
                                <span>{gone.join(", ")} out of stock</span>
                                {available.length > 0 && (
                                  // Light enough to read on the near-black
                                  // ground — the tooltip keeps its own colour.
                                  <span className="text-[12px] text-[var(--sprd-green-300)]">
                                    {available.join(", ")} available
                                  </span>
                                )}
                              </>
                            )
                          })()
                        )}
                      </span>
                    </span>
                </div>
            </div>

                {isColorScrollable ? (
                  <div className="relative">
                    <div
                      id="color-buttons-row"
                      ref={colorRowRef}
                      className="flex flex-nowrap gap-[6px] overflow-x-auto"
                    >
                      {productImages.map((img, index) => {
                        const soldOut = isColorSoldOut(index)
                        const swatch = (
                          <button
                            key={index}
                            type="button"
                            // aria-disabled, not disabled: a disabled button
                            // receives no pointer events, so the hover card
                            // explaining WHY it cannot be picked would never
                            // open.
                            aria-disabled={soldOut}
                            className={
                              "relative shrink-0 w-[50px] h-[50px] p-[6px] box-border rounded-[8px] flex items-center justify-center overflow-hidden select-none border " +
                              (soldOut ? "cursor-not-allowed " : "cursor-pointer ") +
                              (activeColorIndex === index
                                ? "bg-white border-black rounded-[8px]"
                                : soldOut
                                  ? // No hover tint either: nothing about it
                                    // should suggest it can be picked.
                                    "bg-transparent border-transparent"
                                  : "bg-transparent border-transparent hover:bg-[#E9E9E9]")
                            }
                            onClick={e => {
                              if (soldOut) {
                                e.preventDefault()
                                e.stopPropagation()
                                return
                              }
                              setActiveColorIndex(index)
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault()
                                if (!soldOut) setActiveColorIndex(index)
                              }
                            }}
                            // Out of the tab order when it cannot be actioned.
                            tabIndex={soldOut ? -1 : 0}
                          >
                            <img
                              src={img.src || "/placeholder.svg"}
                              alt={img.alt}
                              className={
                                "max-w-full max-h-full object-contain block " +
                                // Only the product image is faded, so the frame
                                // and the strike stay crisp — dimming those too
                                // would blunt the signal they exist to carry.
                                (soldOut ? "opacity-60" : "")
                              }
                              style={
                                isLightProductColor(img.color)
                                  ? { filter: LIGHT_PRODUCT_IMAGE_SHADOW }
                                  : undefined
                              }
                            />
                            {soldOut && <SoldOutStrike />}
                          </button>
                        )
                        if (!soldOut) return swatch
                        return (
                          <HoverCard key={index} openDelay={80} closeDelay={80}>
                            <HoverCardTrigger asChild>{swatch}</HoverCardTrigger>
                            {soldOutColorCard(img)}
                          </HoverCard>
                        )
                      })}
                    </div>

                    {/* Edge fades for color row */}
                    {canScrollColorLeft ? (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute left-0 top-0 h-full w-[64px] z-[10]"
                        style={{
                          background: "linear-gradient(to right, rgba(244,244,244,1), rgba(244,244,244,0))",
                        }}
                      />
                    ) : null}

                    {canScrollColorRight ? (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute right-0 top-0 h-full w-[64px] z-[10]"
                        style={{
                          background: "linear-gradient(to right, rgba(244,244,244,0), rgba(244,244,244,1))",
                        }}
                      />
                    ) : null}

                    {/* Scroll arrows for color row */}
                    {canScrollColorLeft ? (
                      <button
                        type="button"
                        aria-label="Scroll left"
                        onClick={() => scrollColorByPx(-100)}
                        className={
                          "absolute left-[-16px] top-1/2 -translate-y-1/2 z-[20] " +
                          "h-[32px] w-[32px] rounded-full bg-white " +
                          "border border-[#DEDEDE] shadow-sm " +
                          "flex items-center justify-center cursor-pointer"
                        }
                      >
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path
                            d="M8.75 3.5L5.25 7L8.75 10.5"
                            stroke="black"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </button>
                    ) : null}

                    {canScrollColorRight ? (
                      <button
                        type="button"
                        aria-label="Scroll right"
                        onClick={() => scrollColorByPx(100)}
                        className={
                          "absolute right-[-16px] top-1/2 -translate-y-1/2 z-[20] " +
                          "h-[32px] w-[32px] rounded-full bg-white " +
                          "border border-[#DEDEDE] shadow-sm " +
                          "flex items-center justify-center cursor-pointer"
                        }
                      >
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path
                            d="M5.25 3.5L8.75 7L5.25 10.5"
                            stroke="black"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <div className="grid grid-cols-8 gap-[6px]">
                    {productImages.map((img, index) => {
                      const soldOut = isColorSoldOut(index)
                      const swatch = (
                      <button
                        key={index}
                        type="button"
                        aria-disabled={soldOut}
                        className={
                          "relative aspect-square w-full p-[6px] box-border flex items-center justify-center overflow-hidden select-none border rounded-[8px] " +
                          (soldOut ? "cursor-not-allowed " : "cursor-pointer ") +
                          (activeColorIndex === index
                            ? "bg-white border-black rounded-[8px]"
                            : soldOut
                              ? "bg-transparent border-transparent"
                              : "bg-transparent border-transparent hover:bg-[#E9E9E9]")
                        }
                        onClick={e => {
                          if (soldOut) {
                            e.preventDefault()
                            e.stopPropagation()
                            return
                          }
                          setActiveColorIndex(index)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault()
                            if (!soldOut) setActiveColorIndex(index)
                          }
                        }}
                        tabIndex={soldOut ? -1 : 0}
                      >
                        <img
                          src={img.src || "/placeholder.svg"}
                          alt={img.alt}
                          className={
                            "max-w-full max-h-full object-contain block " +
                            (soldOut ? "opacity-60" : "")
                          }
                          style={
                            isLightProductColor(img.color)
                              ? { filter: LIGHT_PRODUCT_IMAGE_SHADOW }
                              : undefined
                          }
                        />
                        {soldOut && <SoldOutStrike />}
                      </button>
                      )
                      if (!soldOut) return swatch
                      return (
                        <HoverCard key={index} openDelay={80} closeDelay={80}>
                          <HoverCardTrigger asChild>{swatch}</HoverCardTrigger>
                          {soldOutColorCard(img)}
                        </HoverCard>
                      )
                    })}
                  </div>
                )}
              </div>

              

            <div id="bottom-part" className="flex-shrink-0 mt-auto">
              

              {/* The rail runs price → discount banner → selector + cart. The
                  out-of-stock summary sits by the colour name and the Size
                  guide lives in the dropdown header, beside the sizes. */}

              {/* Size buttons commented out — replaced by "Choose size" placeholder.
              <div id="size-buttons-row" className="flex flex-wrap gap-[8px] overflow-x-hidden mb-0">
                {sizes.map((label) => (
                  <SizeSelectorButton
                    key={`${label}-${activeColorIndex}`}
                    label={label}
                    disabled={outOfStockMap[appearances[activeColorIndex]?.id]?.includes(label)}
                    onQuantityChange={(delta) => setTotalSelected((t) => Math.max(0, t + delta))}
                    showCaret={totalSelected > 0}
                  />
                ))}
              </div>
              */}
              <>
                  {/* Price first — a bulk buyer's opening question is "what does
                      one cost?", so the rail answers exactly that: the per-item
                      price, nothing else. The order total lives in the sheet's
                      footer, where the quantities that produce it are visible.
                      The "Per item" label only appears once sizes are chosen —
                      before that there is no quantity for it to qualify. */}
                  {/* One row: the discount entry point on the left, the price
                      block on the right. H3 (discount visible before anything is
                      selected) and the price now sit on the same baseline band
                      instead of stacking, so the rail stays compact. */}
                  <div
                    data-keeps-sizes-open="true"
                    // 18px, not the 12px scale step — 6px more breathing room
                    // above the selector row.
                    className="mb-[18px] flex items-end justify-between gap-3"
                  >
                    {/* H3 — plain link, no panel: the icon carries the emphasis
                        the pink ground used to. The calculator opens as a modal
                        over the designer (rendered near the other dialogs,
                        below). */}
                    <button
                      type="button"
                      data-keeps-sizes-open="true"
                      onClick={() => setTiersDialogOpen(true)}
                      className="flex min-w-0 cursor-pointer items-center gap-2 text-left text-[14px] text-red-600 outline-none"
                    >
                      {/* Kit v2 Discount glyph — same one as the mobile
                          volume-discount button, on currentColor. */}
                      <DiscountIcon className="size-5 shrink-0" />
                      <span className="underline font-medium">Calculate volume discount</span>
                    </button>
                    {/* Price column, right-aligned: the figure with its details
                        link underneath. With nothing chosen the figure is the
                        per-item price; as soon as sizes are added it becomes
                        the order total for those quantities (the per-item price
                        stays visible in the sheet's footer). */}
                    {/* The breakdown is anchored to this whole column, not to
                        the chevron: the chevron sits left of the figure, so
                        anchoring there would leave the panel short of the rail's
                        edge. Anchored here, align="end" lands it flush with the
                        right edge of the rail. */}
                    <Popover.Root open={priceDetailsOpen} onOpenChange={setPriceDetailsOpen}>
                    <Popover.Anchor asChild>
                    <div className="flex shrink-0 flex-col items-end gap-0.5">
                      {totalSelected > 0 && (
                        <span className="text-[12px] leading-none font-semibold text-[var(--sprd-neutral-700)] uppercase">
                          Total
                        </span>
                      )}
                      <div className="flex items-center gap-2">
                        {/* H4 — hovering the chevron only names what it does;
                            the breakdown itself opens on click. Both the tooltip
                            and the panel are portalled, not absolutely
                            positioned children: the rail scrolls
                            (overflow-y-auto), which clips horizontally too, so
                            an in-flow panel would be cut off at the rail's edge.
                            Offered only once there is something to break down:
                            a decorated print area, or more than one item. On a
                            blank single item the price IS the base price. */}
                        {(graphicElements.length + textElements.length > 0 ||
                          totalSelected > 1) && (
                        <Tooltip
                          open={priceDetailsTipOpen && !priceDetailsOpen}
                          onOpenChange={setPriceDetailsTipOpen}
                        >
                          <TooltipTrigger asChild>
                            <Popover.Trigger asChild>
                            <button
                              type="button"
                              aria-label="See price details"
                              // 16px across: 12px glyph in 2px of padding. Same
                              // 2px neutral-700 frame as the size selector
                              // beside it, on no fill.
                              className="group/pricedetails flex cursor-pointer items-center justify-center rounded-full bg-neutral-200 p-1 text-black outline-none"
                            >
                              {/* Kit v2 Chevron — transition on `rotate`, since
                                  Tailwind v4 compiles rotate-180 to that
                                  standalone property and transition-transform
                                  would never fire. Follows the open state now
                                  that hover no longer opens anything. */}
                              <svg
                                width="14"
                                height="14"
                                viewBox="0 0 24 24"
                                fill="none"
                                aria-hidden="true"
                                className={`transition-[rotate] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                                  priceDetailsOpen ? "rotate-180" : ""
                                }`}
                              >
                                <path
                                  fillRule="evenodd"
                                  clipRule="evenodd"
                                  d="M5.29289 8.29289C5.65338 7.93241 6.22061 7.90468 6.6129 8.2097L6.70711 8.29289L12 13.585L17.2929 8.29289C17.6534 7.93241 18.2206 7.90468 18.6129 8.2097L18.7071 8.29289C19.0676 8.65338 19.0953 9.22061 18.7903 9.6129L18.7071 9.70711L12.7071 15.7071C12.3466 16.0676 11.7794 16.0953 11.3871 15.7903L11.2929 15.7071L5.29289 9.70711C4.90237 9.31658 4.90237 8.68342 5.29289 8.29289Z"
                                  fill="currentColor"
                                />
                              </svg>
                            </button>
                            </Popover.Trigger>
                          </TooltipTrigger>
                          {/* House tooltip look (dark bubble, 14px), but the
                              portalled primitive so the rail cannot clip it. */}
                          <TooltipContent
                            side="top"
                            sideOffset={8}
                            className="rounded-md bg-neutral-900 p-3 text-sm whitespace-nowrap text-neutral-100"
                          >
                            See price details
                          </TooltipContent>
                        </Tooltip>
                        )}
                        <span
                          className={`text-[24px] leading-7 font-medium ${
                            discountPercent > 0 ? "text-[#DC2626]" : "text-black"
                          }`}
                        >
                          {formatEUR(totalSelected > 0 ? discountedPrice : hypoDiscountedUnit)} €
                        </span>
                      </div>
                    </div>
                    </Popover.Anchor>
                    {/* Same breakdown the modal shows. */}
                    <Popover.Portal>
                      <Popover.Content
                        side="top"
                        align="end"
                        sideOffset={8}
                        // Kept inside the rail, like the size sheet: the rail is
                        // the collision boundary, and the width is capped to the
                        // space Radix reports inside it so a panel wider than
                        // the rail shrinks instead of hanging over the canvas.
                        collisionPadding={12}
                        collisionBoundary={
                          rightSectionRef.current ? [rightSectionRef.current] : undefined
                        }
                        className="z-[9999] flex max-h-[460px] w-[452px] max-w-[var(--radix-popper-available-width)] flex-col overflow-hidden rounded-2xl border-0 bg-white p-0 pt-6 shadow-lg outline-none"
                      >
                        {priceDetailsContent}
                      </Popover.Content>
                    </Popover.Portal>
                    </Popover.Root>
                  </div>

                  {/* H4 — with the sheet closed there is nothing to sit beside,
                      so the same content opens as a modal instead (rendered near
                      the other dialogs, below). */}
                </>

              <div className="relative flex items-stretch gap-2">
              {!hasMounted ? (
                <button
                  type="button"
                  className="inline-flex w-full min-w-0 flex-1 h-12 items-center justify-between gap-3 cursor-pointer font-sans text-sm font-semibold px-3 border-2 border-[var(--sprd-neutral-700)] bg-transparent text-black outline-none transition-colors hover:border-black focus:border-black focus-visible:border-black active:border-black"
                >
                  {sizeButtonLabel}
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 20 20"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    className="size-5"
                    aria-hidden="true"
                  >
                    <path
                      d="M5 7.5L10 12.5L15 7.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              ) : (
              <Popover.Root
                open={sizePopoverOpen}
                onOpenChange={o => {
                  setSizePopoverOpen(o)
                  // Companion panels live inside the popover — reset with it.
                  if (!o) {
                    setSizeGuideOpen(false)
                    setPriceBreakdownOpen(false)
                  }
                }}
              >
                {/* Position against the whole selector row, not the trigger:
                    the trigger narrows as the CTA grows, and the sheet's width
                    is taken from its positioning anchor. An absolute anchor
                    spanning the row keeps that width constant. */}
                <Popover.Anchor aria-hidden className="pointer-events-none absolute inset-0" />
                <Popover.Trigger asChild>
                  <button
                    type="button"
                    className={`inline-flex w-full min-w-0 flex-1 h-12 items-center justify-between gap-3 cursor-pointer font-sans text-sm font-semibold px-3 border-2 border-[var(--sprd-neutral-700)] bg-transparent hover:border-black focus:border-black focus-visible:border-black active:border-black data-[state=open]:border-black data-[state=open]:bg-white ${
                      flashSize ? "flash-red-border" : ""
                    } text-black outline-none focus:outline-none focus-visible:outline-none focus-within:outline-none`}
                  >
                    {sizeButtonLabel}
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 20 20"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      className={`size-5 flex-shrink-0 ${
                        sizePopoverOpen ? "rotate-180" : "rotate-0"
                      }`}
                      aria-hidden="true"
                    >
                      <path
                        d="M5 7.5L10 12.5L15 7.5"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Content
                    side="top"
                    // Always a 4px gap above the selector row here. The
                    // compact-height branch (negative offset) deliberately drags
                    // the sheet down over the trigger and the cart button to buy
                    // room on short screens — but those two stay in use while it
                    // is open, so it may never cover them. The sheet simply gets
                    // shorter instead: its height is Radix's available height.
                    sideOffset={4}
                    align="start"
                    collisionPadding={12}
                    collisionBoundary={
                      rightSectionRef.current ? [rightSectionRef.current] : undefined
                    }
                    onOpenAutoFocus={e => {
                      // Keep focus on the trigger so the rail stays operable.
                      e.preventDefault()
                    }}
                    onInteractOutside={e => {
                      // H1/H4 — the purchase rail (price, Price details, Size
                      // guide) sits below the popover and is never covered; the
                      // only reason it was unusable is that Radix treated a
                      // click there as "outside" and closed the sheet. Allow it.
                      if ((e.target as HTMLElement | null)?.closest?.("[data-keeps-sizes-open]"))
                        e.preventDefault()
                    }}
                    className="relative z-50 flex flex-col overflow-visible rounded-t-[12px] bg-white shadow-lg outline-none"
                    style={{
                      // With the row as the anchor (see Popover.Anchor above),
                      // this is the full rail width and stays put while the CTA
                      // grows.
                      width: "var(--radix-popover-trigger-width)",
                      // Always open at the tallest it can be — capped at 620px —
                      // so the list's height doesn't jump between products with
                      // 1 and 9 sizes and the scroll affordance is meaningful
                      // from the start. min() keeps Radix's available height as
                      // the ceiling on short viewports.
                      height: "min(620px, var(--radix-popover-content-available-height))",
                      maxHeight: "min(620px, var(--radix-popover-content-available-height))",
                    }}
                  >
                    {/* H4 — the price breakdown opens as a companion panel too,
                        in the same slot as the size guide (they are mutually
                        exclusive), so the numbers sit beside the quantities that
                        produce them instead of pushing the footer taller. */}
                    {priceBreakdownOpen && (
                      /* Sections, copy and typography replicated from
                         create-omat's price details (src/components/ui/
                         price-details/*): Your Product with its thumbnail →
                         Printing Costs per print area → Design Prices, then a
                         sticky total with the red discount badge. Padding is
                         px-6 rather than production's px-10 because this is a
                         side panel, not a 688px dialog. */
                      <div className="absolute top-0 right-full mr-2 flex max-h-full w-[500px] flex-col overflow-hidden rounded-[12px] bg-white shadow-lg animate-in fade-in-0 zoom-in-95 duration-150">
                        <div className="flex flex-shrink-0 items-start justify-between gap-4 px-6 pt-5 pb-4">
                          <span className="font-display text-[18px] leading-tight font-[800] text-black">
                            Price details
                          </span>
                          <button
                            type="button"
                            aria-label="Close price details"
                            onClick={() => setPriceBreakdownOpen(false)}
                            className="shrink-0 cursor-pointer outline-none"
                          >
                            <img src="/icons/icon-close-x.svg" alt="" className="h-6 w-6" />
                          </button>
                        </div>
                        {priceDetailsContent}
                      </div>
                    )}
                    {/* H1 — companion size-guide panel beside the open dropdown.
                        Rendered inside Popover.Content, so interacting with it
                        never counts as an outside click (the dropdown stays
                        open) while quantities remain visible next to it. */}
                    {sizeGuideOpen && (
                      <div className="absolute top-0 right-full mr-2 flex max-h-full w-[460px] flex-col overflow-hidden rounded-[12px] bg-white shadow-lg animate-in fade-in-0 zoom-in-95 duration-150">
                        <div className="flex flex-shrink-0 items-start justify-between gap-4 px-6 pt-5 pb-2">
                          <span className="font-display text-[18px] leading-tight font-[800] text-black">
                            Size guide
                          </span>
                          <button
                            type="button"
                            aria-label="Close size guide"
                            onClick={() => setSizeGuideOpen(false)}
                            className="shrink-0 cursor-pointer outline-none"
                          >
                            <img src="/icons/icon-close-x.svg" alt="" className="h-6 w-6" />
                          </button>
                        </div>
                        {/* Anatomy replicated from create-omat's SizeGuide
                            (src/components/ui/common/SizeGuide.tsx) in its
                            quantitySelection variant: fit hint, "find the right
                            size" note, the garment diagram with its A/B/C legend
                            beside a zebra-striped measurements table. Columns are
                            whatever the product publishes, so nothing is
                            invented (a tee has A/B/C, a cap only A/B). */}
                        <div className="flex-1 overflow-y-auto px-6 pb-6">
                          {productData?.details?.sizeFitHint ? (
                            <div className="text-sm text-black">
                              Fit:{" "}
                              <span className="font-bold capitalize">
                                {productData.details.sizeFitHint}
                              </span>
                            </div>
                          ) : null}
                          <p className="mt-4 text-sm text-black">
                            <span>Find the right size:</span>
                            <br />
                            Compare the measurements with a product you already have at home.
                            It&rsquo;s best to lay clothing flat on the floor when measuring.
                          </p>
                          {/* Rendered for every product, like create-omat —
                              one-size products publish no measures upstream,
                              so their table is just the size column (see the
                              product-details dialog note). */}
                          <div className="mt-1.5 flex gap-4">
                              <div className="flex flex-col items-center gap-2">
                                <img
                                  src={`${IMAGE_SERVER_BASE}/productTypes/${productData?.id}/variants/size.webp`}
                                  alt="Size Image"
                                  className="w-[170px]"
                                  onError={e => {
                                    // Not every product type publishes a
                                    // diagram; drop it rather than show a
                                    // broken image.
                                    e.currentTarget.style.display = "none"
                                  }}
                                />
                                {sizeGuideColumns.length > 0 && (
                                  <ul className="self-start text-sm font-medium">
                                    {sizeGuideColumns.map(name => (
                                      <li key={name}>
                                        {name} - {SIZE_MEASURE_LABELS[name] ?? name} in cm
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                              <div className="flex-1">
                                <table className="min-w-full">
                                  <thead className="border-b border-neutral-300">
                                    <tr className="even:bg-neutral-100">
                                      <th className="p-2 text-start">Size</th>
                                      {sizeGuideColumns.map(name => (
                                        <th key={name} className="p-2">
                                          {name} (cm)
                                        </th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {sizes.map(label => (
                                      <tr key={label} className="text-sm even:bg-neutral-100">
                                        <td className="p-2">{label}</td>
                                        {sizeGuideColumns.map(name => {
                                          const mm = sizeMeasure(productSizeGuide, label, name)
                                          return (
                                            <td key={name} className="p-2 text-center">
                                              {mm === null ? "—" : formatMeasure(mm)}
                                            </td>
                                          )
                                        })}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                          </div>
                        </div>
                      </div>
                    )}
                    <div className="relative z-10 flex items-center justify-between rounded-t-[12px] px-6 pt-5 pb-4 flex-shrink-0 bg-white">
                      {/* H1 — the guide is the header's only job here; the
                          discount moved to the footer, next to the price. */}
                        <button
                          type="button"
                          onClick={toggleSizeGuide}
                          className="inline-flex min-w-0 cursor-pointer items-center gap-2 text-[14px] text-black outline-none"
                        >
                          {/* Supplied Ruler glyph, on currentColor. 22px — one
                              step under the 24px header icons. */}
                          <svg
                            width="22"
                            height="22"
                            viewBox="0 0 24 24"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                            className="shrink-0"
                            aria-hidden="true"
                          >
                            <path
                              d="M19 3C20.0543 3 20.9177 3.81581 20.9941 4.85059L21 5V10C21 11.0543 20.1842 11.9177 19.1494 11.9941L19 12H12V19C12 20.0543 11.1842 20.9177 10.1494 20.9941L10 21H5C3.9457 21 3.0823 20.1842 3.00586 19.1494L3 19V5C3 3.9457 3.81581 3.08229 4.85059 3.00586L5 3H19ZM5 7H6C6.55228 7 7 7.44772 7 8C7 8.51284 6.61355 8.9354 6.11621 8.99316L6 9H5V11H7C7.55228 11 8 11.4477 8 12C8 12.5128 7.61355 12.9354 7.11621 12.9932L7 13H5V15H6C6.55228 15 7 15.4477 7 16C7 16.5128 6.61355 16.9354 6.11621 16.9932L6 17H5V19H10V12C10 10.9457 10.8158 10.0823 11.8506 10.0059L12 10H19V5H17V6C17 6.55228 16.5523 7 16 7C15.4872 7 15.0646 6.61355 15.0068 6.11621L15 6V5H13V7C13 7.55228 12.5523 8 12 8C11.4872 8 11.0646 7.61355 11.0068 7.11621L11 7V5H9V6C9 6.55228 8.55228 7 8 7C7.48716 7 7.0646 6.61355 7.00684 6.11621L7 6V5H5V7Z"
                              fill="currentColor"
                            />
                          </svg>
                          <span className="underline underline-offset-4">
                            {sizeGuideOpen ? "Hide size guide" : "View size guide"}
                          </span>
                        </button>
                      <Popover.Close
                        aria-label="Close"
                        className="cursor-pointer outline-none focus:outline-none focus-visible:outline-none"
                      >
                        <img src="/icons/icon-close-x.svg" alt="" className="h-6 w-6" />
                      </Popover.Close>
                    </div>
                    {/* Scroll affordance is CSS-only (.sizes-scroll): shadow
                        layers pinned to the box, white cover layers that scroll
                        away with the content. No measurement, so it can never
                        fall out of sync with the popover's layout timing. */}
                    <div
                      ref={setSizeListRoot}
                      className="sizes-scroll min-h-0 flex-1 overflow-y-auto"
                    >
                      {sizes.map(label => {
                        const isOOS = outOfStockMap[
                          appearances[activeColorIndex]?.id
                        ]?.includes(label)
                        const qty = sizeQuantities[label] ?? 0
                        return (
                          <div
                            key={label}
                            // Dividers sit on the TOP of each row (minus the
                            // first), not the bottom of each: the list ends with
                            // the end-of-list sentinel, so a :last-child rule
                            // would leave a stray line under the final size.
                            className="flex items-center justify-between gap-2 border-t border-neutral-200 px-6 py-2.5 first:border-t-0"
                          >
                            <span
                              className={`text-base font-bold ${
                                isOOS ? "text-neutral-400" : "text-black"
                              }`}
                            >
                              {label}
                            </span>
                            <div className="flex items-center gap-4">
                              {isOOS && (
                                <span className="text-sm font-medium text-neutral-400">
                                  Out of stock
                                </span>
                              )}
                              <QuantityStepper
                                quantity={qty}
                                onChange={value => setSizeQuantity(label, value)}
                                min={0}
                                size="lg"
                                disabled={isOOS}
                                inputAriaLabel={`${label} quantity`}
                              />
                            </div>
                          </div>
                        )
                      })}
                      {/* End-of-list sentinel — see the IntersectionObserver
                          above. Inside the scroll container, after the rows. */}
                      <div ref={setSizeListEnd} aria-hidden className="h-px w-full" />
                    </div>
                    {/* H2/H3/H4 — the open sheet covers the rail, so it carries
                        the same three facts in the same screen position: the
                        next discount tier, the per-item price and the total. */}
                    {/* Sticky area: 24px on all four sides, matching the rows'
                        horizontal gutter. The top border stands in for the
                        scroll shadow when there is nothing left to scroll to —
                        the boundary still needs a line, just not two. Kept
                        present-but-transparent so toggling it never shifts
                        layout by a pixel. */}
                      <div
                        // Bottom padding as the sides' (p-6): the total row is
                        // the last line now, so it sits as far from the bottom
                        // edge as from the left and right
                        className={`flex flex-shrink-0 flex-col gap-3 border-t bg-white p-6 pt-[18px] ${
                          sizeListAtEnd ? "border-neutral-200" : "border-transparent"
                        }`}
                      >
                        {/* Opens the sticky area — a right-aligned red badge on
                            the rail discount banner's #FFEEEB ground, holding
                            the hint and its chevron: hovering it previews the
                            full tier table and flips the chevron up. Shaped as
                            create-omat's kit badge (ProductCard Badges: 4px
                            radius, px-2 py-1), with red text for the discount
                            cue — the #DC2626 the per-item and total figures
                            turn once discounted, not Tailwind's red-600, which
                            is a different red here; the radius is written out
                            because this repo's rounded-sm is not the kit's. */}
                        <div className="flex justify-end">
                          <span className="group/tiers relative flex items-center gap-1.5 rounded-[4px] bg-[#FFEEEB] px-2 py-1 text-[14px] font-medium text-[#DC2626]">
                            <span>{hypoTierBannerText}</span>
                            {/* Hover-only affordance: not a button and not
                                focusable, so a click neither opens anything nor
                                pins the preview open (focus would have kept it
                                visible after the pointer left). */}
                            <span
                              aria-label="Volume discount tiers"
                              // No circle of its own; two steps lighter on the red
                              // scale than the hint text (red-600), so it reads as
                              // the affordance rather than part of the message
                              className="flex items-center justify-center text-[var(--sprd-red-400)] outline-none"
                            >
                              {/* Kit v2 Chevron. Flips to point up on hover —
                                  transition on `rotate`, since Tailwind v4
                                  compiles rotate-180 to that standalone property
                                  and transition-transform would never fire. */}
                              <svg
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                fill="none"
                                aria-hidden="true"
                                className="transition-[rotate] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover/tiers:rotate-180"
                              >
                                <path
                                  fillRule="evenodd"
                                  clipRule="evenodd"
                                  d="M5.29289 8.29289C5.65338 7.93241 6.22061 7.90468 6.6129 8.2097L6.70711 8.29289L12 13.585L17.2929 8.29289C17.6534 7.93241 18.2206 7.90468 18.6129 8.2097L18.7071 8.29289C19.0676 8.65338 19.0953 9.22061 18.7903 9.6129L18.7071 9.70711L12.7071 15.7071C12.3466 16.0676 11.7794 16.0953 11.3871 15.7903L11.2929 15.7071L5.29289 9.70711C4.90237 9.31658 4.90237 8.68342 5.29289 8.29289Z"
                                  fill="currentColor"
                                />
                              </svg>
                            </span>
                            {/* The five condensed thresholds, exactly as
                                create-omat's VolumeDiscountContent renders them
                                (getMajorThresholds). Its own hint line names the
                                next REAL tier, so it can mention a percentage
                                that is not one of these five — production
                                behaves the same way. */}
                            <div className="pointer-events-none absolute right-0 bottom-full z-50 mb-2 w-52 overflow-hidden rounded-[12px] bg-white p-2 opacity-0 shadow-lg transition-opacity duration-150 group-hover/tiers:opacity-100">
                              {majorVolumeDiscountTiersForProduct(productId).map(t => (
                                <div
                                  key={t.from}
                                  className="flex items-center justify-between gap-3 border-b border-neutral-200 px-3 py-2 text-[13px] last:border-b-0"
                                >
                                  <span className="font-normal text-black">
                                    {t.from}+ products
                                  </span>
                                  <span className="font-bold text-[#DC2626]">
                                    −{t.percentage}% off
                                  </span>
                                </div>
                              ))}
                            </div>
                          </span>
                        </div>
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-3 text-[14px] text-black">
                            <span className="text-[14px] font-medium text-[var(--sprd-neutral-600)]">
                              Per item
                            </span>
                            {/* Undiscounted value struck through beside the
                                current one, so the saving is legible per item
                                and on the total. */}
                            <span className="flex items-baseline gap-2">
                              {discountPercent > 0 && (
                                <span className="text-[14px] leading-none text-[#6A6A6A] line-through">
                                  {formatEUR(unitPrice)}
                                </span>
                              )}
                              {/* The figure that applies is a step heavier than
                                  the label and the struck original beside it,
                                  and red exactly while that original shows. */}
                              <span
                                className={`font-semibold ${
                                  discountPercent > 0 ? "text-[#DC2626]" : "text-black"
                                }`}
                              >
                                {formatEUR(hypoDiscountedUnit)} €
                              </span>
                            </span>
                          </div>
                          <div className="flex items-end justify-between gap-3">
                            {/* The breakdown is reachable from the rail's
                                chevron, so this slot just labels the figure. */}
                            <span className="text-[14px] font-medium text-[var(--sprd-neutral-600)]">
                              TOTAL
                            </span>
                            <span className="flex items-baseline gap-2">
                              {discountPercent > 0 && totalSelected > 0 && (
                                <span className="text-[14px] leading-none text-[#6A6A6A] line-through">
                                  {formatEUR(originalPrice)}
                                </span>
                              )}
                              <span
                                className={`text-[24px] leading-7 font-medium ${
                                  discountPercent > 0 && totalSelected > 0
                                    ? "text-[#DC2626]"
                                    : "text-black"
                                }`}
                              >
                                {formatEUR(totalSelected > 0 ? discountedPrice : 0)} €
                              </span>
                            </span>
                          </div>
                          {/* The breakdown itself opens as a companion panel
                              beside the sheet — see above, next to the size
                              guide. */}
                        </div>
                      </div>
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>
              )}
              {/* Icon-only until something is chosen; then it grows to reveal
                  the label and the count. Pure CSS via the 0fr→1fr grid-track
                  trick: the label sits in a grid column animated between 0fr
                  and 1fr, so the button always sizes to its actual content —
                  no fixed width to overshoot into a right-edge gap or squash
                  the icon — while the bouncy curve briefly overshoots the
                  track past content width and settles. */}
                <button
                  type="button"
                  aria-label="Add to basket"
                  title="Add to basket"
                  // In the allowlist: clicking it must not dismiss the open
                  // popover via outside-interaction, or the handler would see
                  // "closed" and reopen instead of flashing. On success,
                  // handleAddToBasket closes the popover itself.
                  data-keeps-sizes-open="true"
                  disabled={addingToBasket || flashSize}
                  onClick={handleAddToBasket}
                  className={`group/cta flex h-12 shrink-0 items-center justify-center px-4 text-white transition-colors ${
                    flashSize
                      ? "cursor-not-allowed bg-[#999]"
                      : addingToBasket
                        ? "cursor-not-allowed bg-black"
                        : "cursor-pointer bg-black hover:bg-[#333]"
                  }`}
                >
                  {addingToBasket ? (
                    <span
                      className="size-5 animate-spin rounded-full border-2 border-white border-t-transparent"
                      role="status"
                      aria-label="Adding"
                    />
                  ) : (
                    /* Shopping Cart Plus — supplied glyph, on currentColor. */
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      className="shrink-0"
                      aria-hidden="true"
                    >
                      <path
                        d="M6 2C6.51284 2 6.9354 2.38645 6.99316 2.88379L7 3V4.06836L12.0762 4.43164C12.6269 4.47101 13.0421 4.94927 13.0029 5.5C12.9664 6.01143 12.5509 6.40544 12.0508 6.42773L11.9336 6.42676L7 6.07324V12H18.1328L18.1533 11.8604C18.2261 11.3527 18.6684 10.9886 19.1689 11.002L19.2852 11.0117C19.7926 11.0846 20.1559 11.527 20.1426 12.0273L20.1328 12.1436L19.9902 13.1416C19.9251 13.5962 19.5602 13.9425 19.1133 13.9932L19 14H7V16H17C18.6569 16 20 17.3431 20 19C20 20.6569 18.6569 22 17 22C15.3431 22 14 20.6569 14 19C14 18.649 14.0631 18.3131 14.1738 18H8.82617C8.93694 18.3131 9 18.649 9 19C9 20.6569 7.65685 22 6 22C4.34315 22 3 20.6569 3 19C3 17.6941 3.83532 16.5859 5 16.1738V4H4C3.48716 4 3.0646 3.61355 3.00684 3.11621L3 3C3 2.48716 3.38645 2.0646 3.88379 2.00684L4 2H6ZM6 18C5.44772 18 5 18.4477 5 19C5 19.5523 5.44772 20 6 20C6.55228 20 7 19.5523 7 19C7 18.4477 6.55228 18 6 18ZM17 18C16.4477 18 16 18.4477 16 19C16 19.5523 16.4477 20 17 20C17.5523 20 18 19.5523 18 19C18 18.4477 17.5523 18 17 18ZM18 2C18.5128 2 18.9354 2.38645 18.9932 2.88379L19 3V5H21C21.5523 5 22 5.44772 22 6C22 6.51284 21.6135 6.9354 21.1162 6.99316L21 7H19V9C19 9.55228 18.5523 10 18 10C17.4872 10 17.0646 9.61355 17.0068 9.11621L17 9V7H15C14.4477 7 14 6.55228 14 6C14 5.48716 14.3865 5.0646 14.8838 5.00684L15 5H17V3C17 2.44772 17.4477 2 18 2Z"
                        fill="currentColor"
                      />
                    </svg>
                  )}
                  {/* Outer: the animated grid track. Inner: min-w-0 +
                      overflow-hidden so the label clips while the track is
                      narrow; its padding lives inside, collapsing with it.
                      Hovering the icon-only button opens it the same way,
                      to the label alone — there's no count yet — and so does
                      having opened the size popover with it, while that's
                      open (ctaHoldsLabel). */}
                  {!addingToBasket && (
                    <span
                      aria-hidden={totalSelected === 0 && !ctaHoldsLabel}
                      className={`grid transition-[grid-template-columns] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                        totalSelected > 0 || ctaHoldsLabel
                          ? "grid-cols-[1fr]"
                          : "grid-cols-[0fr] group-hover/cta:grid-cols-[1fr]"
                      }`}
                    >
                      <span
                        className={`flex min-w-0 items-center overflow-hidden whitespace-nowrap transition-opacity duration-200 ${
                          totalSelected > 0 || ctaHoldsLabel
                            ? "opacity-100"
                            : "opacity-0 group-hover/cta:opacity-100"
                        }`}
                      >
                        <span className="pl-3 text-[14px] font-semibold">Add to basket</span>
                        {/* A circle at one digit (min-w = height), stretching
                            into a pill from two digits up. Fully rounded
                            either way. #007D38 is the header cart badge's
                            green — the count reads as the same basket signal. */}
                        {totalSelected > 0 && (
                          <span className="ml-3 flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[#007D38] px-1.5 text-[14px] font-semibold text-white tabular-nums">
                            {totalSelected}
                          </span>
                        )}
                      </span>
                    </span>
                  )}
                </button>
              </div>


{/* Divider */}
              

{/* Returns section */}
              

              {/* Divider */}
              <div className="w-full h-px bg-[#E9E9E9] mb-3" />
              

              {/* Shipping + return info as two columns */}
              <div className="flex flex-row items-center justify-between gap-4">
                <RailDeliveryLine
                  dateWindow={deliveryWindow}
                  us={
                    usStore
                      ? { stateName: shippingStateName, onOpen: () => setUsDeliveryOpen(true) }
                      : undefined
                  }
                  onFaster={() => setDeliveryInfoOpen(true)}
                />

                <span className="flex items-center gap-1.5 text-[14px] text-black py-0.5 rounded-xs text-left px-0 font-medium">
                  <img src="/icons/icon-refresh.svg" alt="" className="h-5 w-5" />
                  30-Day easy returns
                </span>
              </div>

              {/* Free-shipping promise. create-omat squeezes this badge onto the
                  delivery row, where it fights the estimate for width and drops
                  the row to two lines on narrow rails; here it is a full-bleed
                  strip closing the column instead.

                  The negative margins cancel #right-section's own padding
                  (p-[24px] pb-3), so the strip runs edge to edge and sits flush
                  on the rail's floor, with the text centred across the full
                  width. No radius of its own — the rail clips to its
                  rounded-[12px] corners, so the strip picks them up.

                  Black on pale green, the colours this promise already carries
                  elsewhere in the shop. */}
              <div className="mt-3 -mx-[24px] -mb-3 flex items-center justify-center bg-[var(--free-shipping-ground)] px-[24px] py-2 text-[14px] font-semibold leading-6 text-[var(--free-shipping-ink)] whitespace-nowrap">
                Free shipping from {formatEUR(FREE_SHIPPING_THRESHOLD)} €
              </div>

            </div>
          </div>
          </div>

          <ScopedDialog
            // Desktop only. Its content is max-dlg:hidden, so on a phone an open
            // dialog would be invisible yet still modal — the first tap
            // anywhere (the dock's "Add", say) would only dismiss it.
            open={welcomeOpen && loadPhase === "done" && !isDlgMobile}
            onOpenChange={open => {
              if (!open) window.history.pushState({ from: "onboarding" }, "")
              setWelcomeOpen(open)
            }}
            container={creatomatContainer}
            overlayClassName="rounded-[12px] max-dlg:hidden"
            className="w-[440px] max-w-[90%] rounded-2xl bg-white p-[24px] shadow-xl max-dlg:hidden"
          >
            <div className="flex items-center justify-between">
              <ScopedDialogTitle
                className="font-display text-[16px] font-medium leading-tight bg-clip-text text-transparent"
                style={{
                  backgroundImage:
                    "linear-gradient(90deg, #DC2626 -0.88%, #1D4ED8 49.94%, #16A34A 101.36%)",
                }}
              >
                Start here to customize
              </ScopedDialogTitle>
              <ScopedDialogClose aria-label="Close" className="cursor-pointer outline-none focus:outline-none focus-visible:outline-none">
                <img src="/icons/icon-close-x.svg" alt="" className="h-6 w-6" />
              </ScopedDialogClose>
            </div>

            <div className="mt-5 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={() => openFromOnboarding(() => setProductsDrawerOpen(true))}
                className="group flex flex-col items-center gap-[10px] rounded-[12px] bg-neutral-100 px-[29px] py-[17px] cursor-pointer transition-colors hover:bg-neutral-200"
              >
                <ProductsIcon className="size-14" />
                <span className="text-[14px] font-semibold text-black">Choose Product</span>
              </button>

              <span className="text-[14px] font-medium text-[#6A6A6A]">or</span>

              <div className="flex gap-1 rounded-[12px] bg-neutral-100 p-2">
                {(
                  [
                    { id: "graphics", label: "Graphics", icon: "/icons/icon-graphics.svg", panel: "graphics" as const },
                    { id: "upload", label: "Upload", icon: "/icons/icon-upload.svg", panel: "uploads" as const },
                    { id: "text", label: "Text", icon: "/icons/icon-text.svg" },
                    { id: "ai", label: "AI design", icon: "/icons/icon-sparkles-ai.svg", panel: "ai" as const },
                  ] as const
                ).map(a => (
                  <button
                    key={a.id}
                    type="button"
                    onMouseEnter={() => {
                      setObHovered(a.id)
                      setAnimActive(setObAnimActive, a.id, true)
                    }}
                    onMouseLeave={() => setObHovered(null)}
                    onClick={() => {
                      // Route text/graphics/uploads through the first-run "Add
                      // this to:" view picker; AI keeps its direct panel open.
                      const intent =
                        a.id === "upload" ? "uploads" : a.id === "graphics" ? "graphics" : a.id === "text" ? "text" : null
                      if (intent) {
                        openFromOnboarding(() => startAdd(intent))
                        return
                      }
                      if (!("panel" in a)) return
                      openFromOnboarding(() => setActivePanel(a.panel))
                    }}
                    className="relative flex flex-col items-center gap-[6px] min-w-[88px] cursor-pointer rounded-[8px] px-3 py-2 transition-colors hover:bg-white"
                  >
                    <img
                      src={a.icon}
                      alt=""
                      className="h-6 w-6"
                      style={obAnimActive[a.id] ? {visibility: "hidden"} : undefined}
                    />
                    {/* Same hover animation as the left-column dock buttons. */}
                    {obAnimActive[a.id] && (
                      <DockHoverIcon
                        className="pointer-events-none absolute inset-0"
                        hovered={obHovered === a.id}
                        animationData={DOCK_ANIM[a.id]}
                        onReverseDone={() => setAnimActive(setObAnimActive, a.id, false)}
                      />
                    )}
                    <span className="text-[14px] font-semibold text-black">{a.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </ScopedDialog>

          {/* Product details — create-omat's ProductDetailsDialog
              (src/components/ui/ProductDetailsDialog.tsx): a wide two-column
              dialog, the description HTML on the left and the SizeGuide
              "description" variant on the right (Size Chart title, fit line,
              sizing hint, 260px garment diagram with the measurement legend
              beside it, zebra measurements table below). */}
          <ScopedDialog
            open={detailsOpen}
            onOpenChange={setDetailsOpen}
            container={creatomatContainer}
            overlayClassName="rounded-[12px]"
            className="flex max-h-[85%] w-[1080px] max-w-[92%] flex-col gap-0 overflow-hidden rounded-2xl bg-white p-0 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4 p-[24px] pb-[16px]">
              <ScopedDialogTitle className="font-display text-[18px] font-[800] leading-tight text-black">
                {productData?.name ?? "Product details"}
              </ScopedDialogTitle>
              <ScopedDialogClose
                aria-label="Close"
                className="shrink-0 cursor-pointer outline-none focus:outline-none focus-visible:outline-none"
              >
                <img src="/icons/icon-close-x.svg" alt="" className="h-6 w-6" />
              </ScopedDialogClose>
            </div>

            <div className="overflow-y-auto px-[24px] pb-[24px]">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-8">
                {/* Left — Product Description (raw HTML, as create-omat
                    renders selectedProductType.description). */}
                <div className="flex flex-col gap-[10px] text-sm text-black">
                  <p className="font-semibold">Product Description</p>
                  <div
                    className="[&_li]:ml-4 [&_li]:list-disc"
                    dangerouslySetInnerHTML={{
                      __html: productData?.details.description ?? "",
                    }}
                  />
                </div>

                <hr className="block border-t border-neutral-200 md:hidden" />

                {/* Right — SizeGuide, source="description". */}
                <div className="flex flex-col gap-2.5 overflow-x-auto">
                  <p className="text-sm font-semibold">Size Chart</p>
                  <div>
                    {productData?.details.sizeFitHint && (
                      <div className="text-sm text-black">
                        Fit:{" "}
                        <span className="font-bold capitalize">
                          {productData.details.sizeFitHint}
                        </span>
                      </div>
                    )}
                    <p className="mt-4 text-sm text-black">
                      <span>Find the right size:</span>
                      <br />
                      Compare the measurements with a product you already have at home.
                      It&rsquo;s best to lay clothing flat on the floor when measuring.
                    </p>
                  </div>
                  {/* Rendered for every product, like create-omat — one-size
                      products (caps, mugs, plush) publish no measures upstream
                      (verified against the API), so their table is just the
                      size column. create-omat pads those rows with hardcoded
                      0.0 cells; the empty columns are simply omitted here. */}
                  <div className="flex flex-col">
                    <div className="flex items-center gap-4">
                      <img
                        src={`${IMAGE_SERVER_BASE}/productTypes/${productData?.id}/variants/size.webp`}
                        alt="Size Image"
                        className="w-[260px]"
                        onError={e => {
                          // Not every product type publishes a diagram;
                          // drop it rather than show a broken image.
                          e.currentTarget.style.display = "none"
                        }}
                      />
                      {sizeGuideColumns.length > 0 && (
                        <ul className="text-sm font-medium">
                          {sizeGuideColumns.map(name => (
                            <li key={name}>
                              {name} - {SIZE_MEASURE_LABELS[name] ?? name} in cm
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="flex-1">
                      <table className="min-w-full">
                        <thead className="border-b border-neutral-300">
                          <tr className="even:bg-neutral-100">
                            <th className="p-2 text-start">Size</th>
                            {sizeGuideColumns.map(name => (
                              <th key={name} className="p-2">
                                {name} (cm)
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {sizes.map(label => (
                            <tr key={label} className="text-sm even:bg-neutral-100">
                              <td className="p-2">{label}</td>
                              {sizeGuideColumns.map(name => {
                                const mm = sizeMeasure(productSizeGuide, label, name)
                                return (
                                  <td key={name} className="p-2 text-center">
                                    {mm === null ? "—" : formatMeasure(mm)}
                                  </td>
                                )
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </ScopedDialog>
        </div>
        </div>
        </div>
      </div>

      {/* H3 — the volume-discount calculator, opened from the red link in the
          rail. A modal over the designer rather than a popover off the link:
          the panel is tall enough that the rail cannot hold it. Scoped to the
          designer frame like the other dialogs, and tagged as the scroll
          container for the sticky total's shadow. */}
      <ScopedDialog
          open={tiersDialogOpen}
          onOpenChange={setTiersDialogOpen}
          container={creatomatContainer}
          overlayClassName="rounded-[12px]"
          data-discount-scroll="true"
          // Wide enough for a full scale on the slider: the track marks every
          // tier (a typical one has 9, the deepest 16), and each mark carries a
          // quantity and a percentage badge under it. 820px rather than 720
          // buys ~10px more between neighbouring tiers.
          className="flex max-h-[80%] w-[820px] max-w-[90%] flex-col overflow-y-auto rounded-2xl bg-white p-0 pt-6 shadow-xl"
          // 500px whatever the scale's row count, so the panel doesn't resize
          // as products are switched — but never taller than the frame allows,
          // past which it scrolls inside itself.
          style={{ minHeight: "min(500px, 80%)" }}
        >
          <VolumeDiscountPopoverContent
            productId={productId}
            unitPrice={unitPrice}
            basePrice={BASE_PRICE}
            printAreas={decoratedPrintAreas}
            printAreaCostLabel={
              effectivePrintTechnique === "embroidery" ? "embroidery cost" : "printing cost"
            }
            onClose={() => setTiersDialogOpen(false)}
          />
        </ScopedDialog>
      {/* H4 — the same price-details content as the companion panel, shown as a
          modal when the size sheet is closed (nothing to sit beside then). */}
      <ScopedDialog
          open={priceBreakdownOpen && !sizePopoverOpen}
          onOpenChange={open => setPriceBreakdownOpen(open)}
          container={creatomatContainer}
          overlayClassName="rounded-[12px]"
          className="flex max-h-[80%] w-[500px] max-w-[92%] flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
        >
          <div className="flex flex-shrink-0 items-start justify-between gap-4 px-6 pt-5 pb-4">
            <ScopedDialogTitle className="font-display text-[18px] leading-tight font-[800] text-black">
              Price details
            </ScopedDialogTitle>
            <ScopedDialogClose
              aria-label="Close"
              className="shrink-0 cursor-pointer outline-none focus:outline-none focus-visible:outline-none"
            >
              <img src="/icons/icon-close-x.svg" alt="" className="h-6 w-6" />
            </ScopedDialogClose>
          </div>
          {priceDetailsContent}
        </ScopedDialog>
      <Basket
        open={basketOpen}
        onClose={() => setBasketOpen(false)}
        items={basketItems}
        onQuantityChange={(id, qty) =>
          setBasketItems(prev => prev.map(it => (it.id === id ? { ...it, qty } : it)))
        }
        onRemove={id => setBasketItems(prev => prev.filter(it => it.id !== id))}
      />

      <ProductsDrawer
        open={productsDrawerOpen}
        onOpenChange={setProductsDrawerOpen}
        onSelect={setSelectedProduct}
        tiles={allTilesWithModel}
        products={products}
      />

      {/* ===== Mobile (<1080px) shell ==========================================
          Bottom dock + bottom sheets, mirroring create-omat's mobile designer.
          The dock is dlg:hidden; the sheets only ever open from mobile-only
          buttons, so they need no gating. Desktop is untouched. */}
      <MobileDock
        inspectorMode={!!selectedText || !!selectedGraphicId}
        actionDisabled={!canDesignOnCurrentView}
        onProductsClick={() => setProductsDrawerOpen(true)}
        onGraphicsClick={() => startAdd("graphics")}
        onTextClick={() => startAdd("text")}
        onUploadsClick={() => startAdd("uploads")}
        onAIClick={() => togglePanel("ai")}
        onTemplatesClick={() => togglePanel("templates")}
        onFinish={() => {
          // Same refusal as handleAddToBasket: an embroidery warning shakes and
          // the size sheet stays shut.
          if (embroideryBlocksBasket) {
            setEmbroideryShakeSignal(n => n + 1)
            return
          }
          if (embroideryCheckFirst()) return
          setMobileSizeSheetOpen(true)
        }}
        onUnselect={() => {
          if (selectionLockedRef.current) return
          setSelectedTextId(null)
          setSelectedGraphicId(null)
        }}
        // The desktop bottom row's switcher, beside Done: the same switch and
        // the same gate (none in the DTF version or CS mode).
        techniqueSwitcher={
          mergedDesigner && !dtf && !csMode ? (
            <TechniqueSwitcher
              value={printTechnique}
              onChange={requestPrintTechnique}
              embroiderySupported={embroiderySupported}
              compact
              alert={techniqueAlert}
              onAlertDismiss={() => setPendingTechnique(null)}
            />
          ) : undefined
        }
        hidden={mobileDockHidden}
        swapDelayMs={SWAP_DELAY_MS}
      />
      {/* A design issue's solutions on a phone — the desktop popover's
          content (EmbroiderySolutions) in the mobile designer's drawer, the
          two ways out side by side. */}
      <MobileDrawer
        open={isDlgMobile && thinLineHelpOpen}
        onOpenChange={open => {
          if (!open) closeThinLineHelp()
        }}
        title={issueInstructions ? "Instructions" : "Solutions"}
      >
        <div className="px-4 pt-1 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {issueInstructions ? (
            <EmbroideryInstructions
              inDrawer
              issue={designIssue ?? "thin-line"}
              onClose={closeThinLineHelp}
            />
          ) : (
            <EmbroiderySolutions
              inDrawer
              issue={designIssue ?? "thin-line"}
              designSrc={visibleGraphicElements.find(g => g.id === issueGraphicId)?.src ?? null}
              printSavingLabel={printSavingLabel}
              onClose={closeThinLineHelp}
              onSimplifyWithAI={simplifyWithAI}
              onSwitchToPrint={switchToStandardPrint}
            />
          )}
        </div>
      </MobileDrawer>
      <MobileColorDrawer
        open={mobileColorDrawerOpen}
        onOpenChange={setMobileColorDrawerOpen}
        options={appearances.map((a, index) => ({
          id: a.id,
          name: a.name,
          color: a.color,
          // The front view in this colour — create-omat's tiles show views[0].
          image: a.views[0]?.image ?? a.image,
          // Same source of truth as the desktop swatches: every size in this
          // colour gone means the colour cannot be ordered at all.
          soldOut: isColorSoldOut(index),
        }))}
        activeIndex={activeColorIndex}
        onSelect={setActiveColorIndex}
      />
      <MobileMoreMenu
        open={mobileMoreMenuOpen}
        onOpenChange={setMobileMoreMenuOpen}
        onProductDetails={() => setDetailsOpen(true)}
        container={canvasSectionEl}
        usDelivery={
          usStore
            ? { stateName: shippingStateName, extraDays: stateExtraDays(shippingState), onOpen: () => setUsDeliveryOpen(true) }
            : undefined
        }
        onDeliveryOpen={() => setDeliveryInfoOpen(true)}
      />
      {!usStore && (
        <DeliveryInfoDialog
          open={deliveryInfoOpen}
          onOpenChange={setDeliveryInfoOpen}
          mobile={isDlgMobile}
          container={creatomatContainer}
          mobileContainer={null}
          initialQuantity={totalSelected}
          unitPrice={unitPrice}
        />
      )}
      {usStore && (
        <UsDeliveryDialog
          open={usDeliveryOpen}
          onOpenChange={setUsDeliveryOpen}
          mobile={isDlgMobile}
          container={creatomatContainer}
          // Phone: page-level, like the size sheet — it also opens from that
          // sheet's delivery strip and has to land on top of it.
          mobileContainer={null}
          shippingState={shippingState}
          onShippingStateChange={setShippingState}
          initialQuantity={totalSelected}
          unitPrice={unitPrice}
        />
      )}
      <MobileSizeSheet
        open={mobileSizeSheetOpen}
        onOpenChange={setMobileSizeSheetOpen}
        sizes={sizes}
        quantities={sizeQuantities}
        outOfStock={outOfStockMap[appearances[activeColorIndex]?.id] ?? []}
        onQuantityChange={setSizeQuantity}
        totalSelected={totalSelected}
        unitPrice={unitPrice}
        discountPercent={discountPercent}
        nextTier={nextVolumeDiscountTier(totalSelected, productId)}
        fitHint={productData?.details?.sizeFitHint}
        deliveryExtraDays={usStore ? stateExtraDays(shippingState) : 0}
        usDelivery={
          usStore ? { stateName: shippingStateName, onOpen: () => setUsDeliveryOpen(true) } : undefined
        }
        addingToBasket={addingToBasket}
        onAddToBasket={handleAddToBasket}
      />
      {/* Graphics / Uploads / AI re-housed as a bottom drawer below dlg —
          driven by the same activePanel state as the desktop slide-ins
          (which are max-dlg:hidden). */}
      <MobilePanelsDrawer
        panel={isDlgMobile ? activePanel : null}
        onClose={() => setActivePanel(null)}
        onPlaceImage={addGraphicElement}
        pendingUpload={pendingPanelUpload}
        onPendingUploadConsumed={() => setPendingPanelUpload(null)}
      />
      {/* Text-selection editing below dlg — replaces EditorBar/FontPanel/
          TextColorPanel (create-omat MobileEditDrawer pattern: no overlay,
          canvas stays interactive). A selected graphic no longer opens this
          sheet — like create-omat it gets the floating design editor bar over
          the canvas plus the Done pill in the dock. */}
      <MobileEditSheet
        open={
          isDlgMobile &&
          (selectedText
            ? !editingTextId && !!mobileSheetPanel
            : imagePanelShown !== null)
        }
        initialTab={mobileSheetPanel ?? "Font"}
        onClose={() => {
          setMobileSheetPanel(null)
          setImagePanel(null)
        }}
        graphicTab={imagePanel ?? "shapes"}
        onGraphicTabChange={setImagePanel}
        graphicColors={selectedGraphicArtwork.map((initialColor, i) => ({
          initialColor,
          currentColor: selectedGraphicShownColors[i] ?? initialColor,
        }))}
        onGraphicColorChange={changeSelectedGraphicColor}
        onGraphicColorsReset={resetSelectedGraphicColors}
        threads={threadColorsOnly}
        graphicShapeId={selectedGraphic?.shape ?? null}
        onShapeChange={applyShapeToSelectedGraphic}
        graphicEffect={selectedGraphic?.effect ?? null}
        onEffectPick={applyEffectToSelectedGraphic}
        onEffectValueChange={changeSelectedGraphicEffectValue}
        blockType={selectedText ? "text" : selectedGraphicId ? "graphic" : null}
        text={
          selectedText
            ? {
                fontFamily: selectedText.fontFamily,
                fontSize: selectedText.fontSize,
                color: selectedTextShownColor,
                colorSet: !!selectedText.colorSet,
                textAlign: selectedText.textAlign ?? "left",
                bold: !!selectedText.bold,
                italic: !!selectedText.italic,
                underline: !!selectedText.underline,
              }
            : null
        }
        canBold={fontCaps.canBold}
        canItalic={fontCaps.canItalic}
        maxFontSize={maxFontSize}
        onFontFamilyChange={family => updateSelectedText({ fontFamily: family })}
        onFontSizeChange={size => updateSelectedText({ fontSize: size })}
        onFontSizeCommit={commitTextSize}
        onColorChange={color => updateSelectedText({ color, colorSet: true })}
        // Same rule as the desktop bar: on a path, alignment pins to center.
        onTextAlignChange={align =>
          updateSelectedText({ textAlign: selectedText?.textPath ? "center" : align })
        }
        onToggleBold={() => updateSelectedText({ bold: !selectedText?.bold })}
        onToggleItalic={() => updateSelectedText({ italic: !selectedText?.italic })}
        onToggleUnderline={() => updateSelectedText({ underline: !selectedText?.underline })}
        onDuplicate={selectedText ? duplicateSelectedText : duplicateSelectedGraphic}
        onDelete={selectedText ? deleteSelectedText : deleteSelectedGraphic}
        onWrite={() => {
          if (!selectedTextId) return
          const id = selectedTextId
          // Two separate synchronous commits, in this order, both still
          // inside the tap. First the sheet closes and React commits that,
          // so the drawer's focus management is finished before the
          // textarea exists — done in one commit, the drawer restores focus
          // out of the textarea on its way down and iOS never raises the
          // keyboard. Then the textarea mounts and takes focus (see its ref).
          // This is create-omat's sequence: flushSync(onClose), then
          // enterEditMode().
          flushSync(() => setMobileSheetPanel(null))
          flushSync(() => setEditingTextId(id))
  // And once more now the element is really in the document. The ref's
  // focus() runs mid-commit, which iOS sometimes declines for a node it
  // has not laid out yet; this one is post-commit and still inside the
  // same tap, which is the moment Safari does honour.
  document.querySelector<HTMLTextAreaElement>("[data-text-element] textarea")?.focus()
        }}
        curveId={curveIdForPath(selectedText?.textPath)}
        onCurveChange={changeTextCurve}
      />

    </>
  )
}

// Miniature preview of a view with its placed design composited on the print
// area — same approach as the basket's DesignThumbnail. Renders the product at
// its on-screen display size, then scales the whole thing down to `size`.
function ViewDesignThumb({
  image,
  overlay,
  textElements,
  graphicElements,
  displaySize,
  size,
  lightProduct = false,
}: {
  image: string
  overlay: { left: number; top: number; width: number; height: number } | null
  textElements: {
    id: string
    x: number
    y: number
    z: number
    color: string
    fontSize: number
    fontFamily: string
    content: string
    rotation?: number
    textPath?: string | null
    bold?: boolean
    italic?: boolean
    underline?: boolean
  }[]
  graphicElements: { id: string; x: number; y: number; z: number; width: number; height: number; src: string; rotation?: number; shape?: string; flipX?: boolean; flipY?: boolean }[]
  displaySize: number
  size: number
  // White / near-white product: shadow the product image only, never the
  // design on top of it — same rule as the colour swatches.
  lightProduct?: boolean
}) {
  const hasDesign =
    overlay && displaySize > 0 && (textElements.length > 0 || graphicElements.length > 0)
  if (!hasDesign) {
    return (
      <img
        src={image}
        alt=""
        className="h-full w-full object-contain"
        style={lightProduct ? { filter: LIGHT_PRODUCT_IMAGE_SHADOW } : undefined}
      />
    )
  }
  const scale = size / displaySize
  return (
    <div
      style={{
        position: "absolute",
        left: "50%",
        top: "50%",
        width: displaySize,
        height: displaySize,
        transform: `translate(-50%, -50%) scale(${scale})`,
        transformOrigin: "center",
      }}
    >
      <img
        src={image}
        alt=""
        className="pointer-events-none h-full w-full object-contain select-none"
        style={lightProduct ? { filter: lightProductImageShadow(scale) } : undefined}
      />
      <div
        style={{
          position: "absolute",
          left: `${overlay.left}%`,
          top: `${overlay.top}%`,
          width: `${overlay.width}%`,
          height: `${overlay.height}%`,
        }}
      >
        {textElements.map(el => {
          // Same as the basket preview: a curved run is SVG text on its
          // baseline, and its stored x/y anchors the PATH rather than the
          // glyphs, so the anchor offset has to come with it.
          const curved = el.textPath
            ? curvedLayout(el.content, el.textPath, el.fontSize, el.fontFamily)
            : null
          return (
            <div
              key={el.id}
              style={{
                position: "absolute",
                zIndex: el.z,
                left: curved ? `calc(${el.x}% + ${curved.anchorDX}px)` : `${el.x}%`,
                top: curved ? `calc(${el.y}% + ${curved.anchorDY}px)` : `${el.y}%`,
                color: el.color,
                fontSize: `${el.fontSize}px`,
                fontFamily: `"${el.fontFamily}"`,
                whiteSpace: "pre",
                lineHeight: 1,
                transform: `rotate(${el.rotation ?? 0}deg)`,
                transformOrigin: "center",
              }}
            >
              {el.textPath ? (
                <CurvedText
                  text={el.content}
                  path={el.textPath}
                  fontSize={el.fontSize}
                  fontFamily={el.fontFamily}
                  color={el.color}
                  bold={el.bold}
                  italic={el.italic}
                  underline={el.underline}
                />
              ) : (
                el.content
              )}
            </div>
          )
        })}
        {graphicElements.map(el => (
          <img
            key={el.id}
            src={el.src}
            alt=""
            className="pointer-events-none select-none"
            style={{
              position: "absolute",
              zIndex: el.z,
              left: `${el.x}%`,
              top: `${el.y}%`,
              width: `${el.width}%`,
              height: `${el.height}%`,
              objectFit: "contain",
              transform: `rotate(${el.rotation ?? 0}deg) ${flipTransform(el) ?? ""}`,
              transformOrigin: "center",
              ...shapedImageStyle(el.shape),
            }}
          />
        ))}
      </div>
    </div>
  )
}

type SizeSelectorButtonProps = {
  label: string
  disabled?: boolean
  onQuantityChange: (delta: number) => void
  showCaret?: boolean
}

function SizeSelectorButton({ label, disabled = false, onQuantityChange, showCaret = false }: SizeSelectorButtonProps) {
  const [value, setValue] = useState("")
  const [isRemoved, setIsRemoved] = useState(true)
  const prevQtyRef = useRef(0)

  useEffect(() => {
    const qty = isRemoved ? 0 : Number.parseInt(value || "0", 10) || 0
    const prev = prevQtyRef.current
    if (qty !== prev) {
      onQuantityChange(qty - prev)
      prevQtyRef.current = qty
    }
  }, [value, isRemoved, onQuantityChange])

  return (
    <XLButton
      label={label}
      value={value}
      onValueChange={setValue}
      isRemoved={isRemoved}
      setIsRemoved={setIsRemoved}
      disabled={disabled}
      showCaret={showCaret}
    />
  )
}

type XLButtonProps = {
  label: string
  value: string
  onValueChange: (next: string) => void
  isRemoved: boolean
  setIsRemoved: (next: boolean) => void
  disabled?: boolean
  showCaret?: boolean
}

type DropdownPos = {
  top: number
  left: number
  width: number
}

type TooltipPos = {
  top: number
  left: number
}

export function XLButton({ label, value, onValueChange, isRemoved, setIsRemoved, disabled = false, showCaret = false }: XLButtonProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [hasSelection, setHasSelection] = useState(false)
  const [isInputHover, setIsInputHover] = useState(false)
  const [isInputActive, setIsInputActive] = useState(false)
  const [isDisabledHover, setIsDisabledHover] = useState(false)

  const rootRef = useRef<HTMLButtonElement | null>(null)
  const dropdownRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const measureRef = useRef<HTMLSpanElement | null>(null)
  const [inputPxWidth, setInputPxWidth] = useState<number>(0)

  const [dropdownPos, setDropdownPos] = useState<DropdownPos | null>(null)
  const [tooltipPos, setTooltipPos] = useState<TooltipPos | null>(null)

  const options = useMemo(() => {
    const nums = Array.from({ length: 5 }, (_, i) => String(i + 1))
    nums.push("More")
    return hasSelection ? ["Remove", ...nums] : nums
  }, [hasSelection])

  useEffect(() => {
    if (disabled) return
    if (isRemoved) {
      if (hasSelection) setHasSelection(false)
    } else {
      if (!hasSelection) setHasSelection(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRemoved, disabled])

  useLayoutEffect(() => {
    if (isRemoved || disabled) return
    const el = measureRef.current
    if (!el) return

    const text = value.length ? value : "0"
    el.textContent = text

    const w = Math.ceil(el.getBoundingClientRect().width)
    setInputPxWidth(w)
  }, [value, isRemoved, disabled])

  const recomputeDropdownPos = () => {
    const btn = rootRef.current
    if (!btn) return
    const r = btn.getBoundingClientRect()
    setDropdownPos({
      top: Math.round(r.top) - 6,
      left: Math.round(r.right),
      width: Math.round(r.width),
    })
  }

  const recomputeTooltipPos = () => {
    const btn = rootRef.current
    if (!btn) return
    const r = btn.getBoundingClientRect()
    setTooltipPos({
      top: Math.round(r.top) - 8,
      left: Math.round(r.left + r.width / 2),
    })
  }

  useEffect(() => {
    if (!isOpen) return

    recomputeDropdownPos()

    const onDocMouseDown = (e: MouseEvent) => {
      const root = rootRef.current
      const dd = dropdownRef.current
      if (!root) return

      if (e.target instanceof Node) {
        if (root.contains(e.target)) return
        if (dd && dd.contains(e.target)) return
      }
      setIsOpen(false)
    }

    const onDocKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false)
    }

    const onReposition = () => recomputeDropdownPos()

    // ✅ removed #size-buttons-row scroll listener
    window.addEventListener("scroll", onReposition, { passive: true })
    window.addEventListener("resize", onReposition)

    document.addEventListener("mousedown", onDocMouseDown)
    document.addEventListener("keydown", onDocKeyDown)

    return () => {
      window.removeEventListener("scroll", onReposition)
      window.removeEventListener("resize", onReposition)
      document.removeEventListener("mousedown", onDocMouseDown)
      document.removeEventListener("keydown", onDocKeyDown)
    }
  }, [isOpen])

  useEffect(() => {
    if (!disabled || !isDisabledHover) {
      setTooltipPos(null)
      return
    }

    recomputeTooltipPos()

    const onReposition = () => recomputeTooltipPos()

    // ✅ removed #size-buttons-row scroll listener
    window.addEventListener("scroll", onReposition, { passive: true })
    window.addEventListener("resize", onReposition)

    return () => {
      window.removeEventListener("scroll", onReposition)
      window.removeEventListener("resize", onReposition)
    }
  }, [disabled, isDisabledHover])

  const toggleDropdown = () => setIsOpen((v) => !v)

  const pick = (opt: string) => {
    if (opt === "More") {
      setIsRemoved(false)
      setHasSelection(true)
      onValueChange("")
      setIsOpen(false)
      // Focus the input after state updates
      setTimeout(() => {
        inputRef.current?.focus()
      }, 0)
      return
    }

    const next = applyDropdownPick(opt)

    if (next.removed) {
      setIsRemoved(true)
      setIsInputHover(false)
      setHasSelection(false)
      onValueChange("")
    } else {
      setIsRemoved(false)
      setHasSelection(true)
      onValueChange(next.value)
    }

    setIsOpen(false)
  }

  const isLockedActive = isOpen && !disabled
  const isSelectedState = hasSelection && !isOpen && !disabled && !isInputHover && !isInputActive

  return (
    <>
      <button
        ref={rootRef}
        type="button"
        onMouseEnter={() => {
          if (disabled) setIsDisabledHover(true)
        }}
        onMouseLeave={() => {
          if (disabled) setIsDisabledHover(false)
        }}
        onMouseDown={(e) => {
          if (disabled) return
          if (!isRemoved && (isInputHover || isInputActive)) return
          e.preventDefault()
          toggleDropdown()
        }}
        className={
          "group relative inline-flex items-center justify-center gap-[4px] " +
          "h-[36px] min-w-[36px] px-[8px] py-[2px] " +
          (disabled
            ? "bg-[#E8E8E8] "
            : isLockedActive
              ? "bg-white "
              : (isInputHover || isInputActive)
                ? "bg-white "
                : isSelectedState
                  ? "bg-white "
                  : "bg-[#F4F4F4] ") +
          "border-2 rounded-none transition-colors duration-200 ease-out " +
          (disabled ? "cursor-not-allowed border-[#E8E8E8] " : "border-[#dedede] cursor-pointer ") +
          (isLockedActive
            ? "border-black "
            : (isInputHover || isInputActive)
              ? "border-black "
              : isSelectedState
                ? "border-black "
                : !disabled && isRemoved
                  ? "hover:bg-white hover:border-black "
                  : "")
        }
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span
          className={
            "text-[12px] font-semibold font-sans transition-colors duration-200 ease-out text-center " +
            (disabled
              ? "text-[#B9B9B9]"
              : isLockedActive
                ? "text-black"
                : isSelectedState
                  ? "text-black"
                  : !isInputHover
                    ? (isRemoved ? "text-black group-hover:text-black" : "text-black")
                    : "text-black")
          }
        >
          {label}
        </span>

        {!isRemoved && !disabled ? (
          <>
            <span
              ref={measureRef}
              aria-hidden="true"
              className="absolute -left-[99999px] top-0 whitespace-pre text-[12px] font-medium font-sans"
            />

            <span
              className={
                "inline-flex items-center justify-center px-[2px] rounded-full transition-colors duration-200 ease-out " +
                "text-white " +
                (isInputHover || isInputActive ? "bg-transparent h-[28px]" : "bg-[#EDEDED] h-[20px]")
              }
            >
              <input
                ref={inputRef}
                inputMode="numeric"
                pattern="[0-9]*"
                type="text"
                value={value}
                onChange={(e) => onValueChange(onlyDigits(e.target.value))}
                onMouseEnter={() => setIsInputHover(true)}
                onMouseLeave={() => setIsInputHover(false)}
                onFocus={() => setIsInputActive(true)}
                onBlur={(e) => {
                  setIsInputActive(false)
                  const raw = e.currentTarget.value.trim()
                  if (shouldTriggerRemoveOnBlur(raw)) {
                    setIsRemoved(true)
                    setHasSelection(false)
                    setIsInputHover(false)
                    onValueChange("")
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  e.stopPropagation()
                  if (e.key === "Enter") {
                    inputRef.current?.blur()
                  }
                }}
                style={{
                  width: inputPxWidth ? String(Math.max(20, inputPxWidth)) + "px" : "20px",
                }}
                className={
                  (isInputHover || isInputActive ? "h-[28px] " : "h-[20px] ") +
                  "px-0 text-[12px] font-sans text-center font-bold " +
                  "bg-transparent text-black " +
                  "border border-transparent rounded-none outline-none " +
                  "hover:border-[#6A6A6A] focus:border-transparent hover:bg-white transition-colors duration-200 ease-out"
                }
                aria-label="Number" placeholder="0"
              />
            </span>
          </>
        ) : null}

      </button>

      {/* Tooltip (portal) */}
      {disabled && isDisabledHover && tooltipPos
        ? createPortal(
            <div
              role="tooltip"
              className={
                "pointer-events-none fixed z-[99999] " +
                "bg-black text-white text-[14px] font-medium font-sans " +
                "px-[10px] py-[6px] whitespace-nowrap shadow-sm rounded-[4px]"
              }
              style={{
                top: tooltipPos.top,
                left: tooltipPos.left,
                transform: "translate(-50%, -100%)",
              }}
            >
              Currently out of stock
            </div>,
            document.body,
          )
        : null}

      {/* Dropdown (portal) */}
      {isOpen && !disabled && dropdownPos
        ? createPortal(
            <div
              ref={dropdownRef}
              role="listbox"
              aria-label="Options"
              className={"fixed z-[9999] bg-white border border-[#DEDEDE] rounded-none shadow-sm py-[4px]"}
              style={{
                top: dropdownPos.top,
                left: dropdownPos.left,
                transform: "translate(-100%, -100%)",
                minWidth: dropdownPos.width,
              }}
              onMouseDown={(e) => {
                e.preventDefault()
                e.stopPropagation()
              }}
            >
              {/* QUANTITY title - only show when Remove is not in options */}
              {!hasSelection ? (
                <div className="px-[8px] mb-[10px] mt-[4px]">
                  <span className="text-[12px] font-bold text-[#818181]">QUANTITY</span>
                </div>
              ) : null}

              {options.map((opt) => {
                const selected = (!isRemoved ? value : "") === opt
                const isRemove = opt === "Remove"
                const isMore = opt === "More"

                return (
                  <div
                    key={opt}
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setIsInputHover(false)}
                    onClick={() => pick(opt)}
                    className={
                      "px-[8px] h-[28px] flex items-center cursor-pointer gap-[6px] " +
                      "text-[14px] font-medium font-sans " +
                      (selected ? "bg-[#E9E9E9] text-black " : isRemove ? "text-[#D92D20] " : "text-black ") +
                      "hover:bg-[#F4F4F4] hover:text-black transition-colors duration-200 ease-out"
                    }
                  >
                    {isRemove ? (
                      <span className="text-[#D92D20]">Remove</span>
                    ) : isMore ? (
                      <>
                        <span>More</span>
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path
                            d="M9.19531 3.19434C10.192 2.19796 11.808 2.19796 12.8047 3.19434C13.767 4.1567 13.8003 5.69704 12.9043 6.69922L12.8047 6.80469L5.80469 13.8047C5.70053 13.9087 5.56526 13.975 5.4209 13.9941L5.33301 14H2.66699C2.3251 14 2.04339 13.7417 2.00488 13.4102L2 13.333V10.666C2.00004 10.5187 2.04912 10.3764 2.1377 10.2607L2.19531 10.1943L9.19531 3.19434ZM3.33301 10.9424V12.666H5.05664L10.7236 6.99902L8.99902 5.27539L3.33301 10.9424ZM11.8623 4.1377C11.4127 3.68811 10.6986 3.66287 10.2197 4.0625L10.1377 4.1377L9.94238 4.33203L11.666 6.05664L11.8623 5.86133C12.3116 5.41173 12.3361 4.69853 11.9365 4.21973L11.8623 4.1377Z"
                            fill="#989898"
                          />
                        </svg>
                      </>
                    ) : (
                      opt
                    )}
                  </div>
                )
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
