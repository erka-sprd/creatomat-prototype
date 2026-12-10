"use client"

/**
 * The handoff documents, as the index lists them — and each one's moving
 * picture, which the index cards lead with and the document's nav repeats.
 */

import {
  BulkDiscountArt,
  CanvasRowArt,
  ContactArt,
  CurveTextArt,
  EmbroideryArt,
  PriceCalcArt,
  PrintQualityArt,
  UsStateArt,
  ViewLabelArt,
  ZoomArt,
} from "@/components/handoff/handoff-card-art"

export type Entry = {
  /** The document's one characteristic change, drawn. */
  Art: () => React.ReactNode
  slug: string
  title: string
  /** The problem it solves, as the user meets it. */
  problem: string
  /** When the document was first written (YYYY-MM-DD) — what the list is ordered by. */
  created: string
  /** When the document last changed — refresh it with every edit. */
  updated: { date: string; time: string }
  status: "live" | "planned"
  /** A light tone of the picture's own colour, for the card's tray and its date. */
  tint: Tint
}

/**
 * `wash`: the faint gradient behind the picture. `glow`: the hues it is mixed
 * from, as RGB triplets — the picture's own colour first, then its neighbours.
 */
type Tint = { tray: string; line: string; ink: string; glow: string[] }

// Where each hue's wash sits, after the designer's loader frame: soft radial
// pools from the corners and the bottom, fading out before the middle.
const GLOW_SPOTS = ["0% 0%", "100% 12%", "55% 120%", "-10% 90%"]
const GLOW_ALPHA = 0.08

// What the pictures sit on: the page's own ground, the designer's grey canvas,
// or each entry's gradient wash. Flip to "wash" to bring the gradients back.
const ART_GROUND = "page" as "page" | "canvas" | "wash"
// `page` is the page's warm grey, lifted most of the way towards white.
const ART_GROUNDS = {
  page: "color-mix(in srgb, var(--ho-ground) 35%, white)",
  canvas: "#F4F4F4",
}

function wash(glow: string[]) {
  return glow
    .map(
      (rgb, i) =>
        `radial-gradient(120% 120% at ${GLOW_SPOTS[i]}, rgba(${rgb}, ${GLOW_ALPHA}), transparent 58%)`
    )
    .join(", ")
}

// Each a light tone of its picture's characteristic colour.
const TINTS = {
  // The discount red, #DC2626, with orange, amber and pink.
  red: {
    tray: "#FEF0F0",
    line: "#FBDADA",
    ink: "#B4403A",
    glow: ["220, 38, 38", "249, 115, 22", "245, 158, 11", "236, 72, 153"],
  },
  // The curved text's indigo, #4F46E5, with sky, teal and violet.
  indigo: {
    tray: "#EFEFFE",
    line: "#DEDDFB",
    ink: "#5650C8",
    glow: ["79, 70, 229", "56, 189, 248", "45, 212, 191", "167, 139, 250"],
  },
  // The catalogue's mauve shirt, #BA7283, with lilac, peach and rose.
  mauve: {
    tray: "#F8EDF0",
    line: "#EFD9DF",
    ink: "#9A5468",
    glow: ["186, 114, 131", "167, 139, 250", "251, 146, 120", "244, 114, 182"],
  },
  // The bulk-order panel's purple, #BFB9FD, with violet, pink and sky.
  violet: {
    tray: "#F2F0FE",
    line: "#E2DEFB",
    ink: "#6B5FD6",
    glow: ["191, 185, 253", "167, 139, 250", "244, 114, 182", "56, 189, 248"],
  },
  // The catalogue's light-blue shirt, with sky, teal and lime.
  sky: {
    tray: "#EDF5FB",
    line: "#D6E8F5",
    ink: "#3A7CA5",
    glow: ["125, 170, 210", "56, 189, 248", "45, 212, 191", "132, 204, 22"],
  },
  // The price field's amber, with orange, the sale red and pink.
  amber: {
    tray: "#FEF6E7",
    line: "#FBE7C0",
    ink: "#A16207",
    glow: ["245, 158, 11", "249, 115, 22", "220, 38, 38", "236, 72, 153"],
  },
  // A delivery teal, #0D9488, with sky, green and blue.
  teal: {
    tray: "#E9F8F5",
    line: "#CFEFE9",
    ink: "#0F766E",
    glow: ["13, 148, 136", "56, 189, 248", "34, 197, 94", "59, 130, 246"],
  },
  // The hoop guide's green, #16A34A, with lime, teal and the warning orange.
  green: {
    tray: "#EEF8F1",
    line: "#D3EEDB",
    ink: "#2F7A47",
    glow: ["22, 163, 74", "132, 204, 22", "45, 212, 191", "234, 88, 12"],
  },
  // The size message's blue, #3355FF, with sky, violet and teal.
  blue: {
    tray: "#EEF1FF",
    line: "#DAE0FE",
    ink: "#3F57D6",
    glow: ["51, 85, 255", "56, 189, 248", "167, 139, 250", "45, 212, 191"],
  },
  // The catalogue's navy shirt, #2B3A67, with slate, sky and violet.
  navy: {
    tray: "#EEF0F6",
    line: "#DADFEB",
    ink: "#3F4D7A",
    glow: ["43, 58, 103", "100, 116, 139", "56, 189, 248", "167, 139, 250"],
  },
} satisfies Record<string, Tint>

export const ENTRIES: Entry[] = [
  {
    Art: PriceCalcArt,
    slug: "price-calculator",
    title: "Price calculator, polished",
    problem:
      "“I typed 50 — why hasn't the price changed?” — the quantity field is awkward to use, and the tiles give no sign that prices are being recalculated.",
    created: "2026-07-16",
    updated: { date: "October 29, 2026", time: "6:30 PM" },
    status: "live",
    tint: TINTS.amber,
  },
  {
    Art: ZoomArt,
    slug: "zoom-slider",
    title: "Zoom slider, under control",
    problem:
      "“Why won't the zoom go where I click?” — the handle only moves when dragged, + and − creep instead of stepping, and the canvas snaps rather than eases.",
    created: "2026-07-24",
    updated: { date: "October 29, 2026", time: "6:30 PM" },
    status: "live",
    tint: TINTS.sky,
  },
  {
    Art: ContactArt,
    slug: "contact-customer-service",
    title: "Contact customer service",
    problem:
      "“How do I reach someone about a big order?” — contact is a plain menu, and nothing says where bulk orders should go.",
    created: "2026-08-05",
    updated: { date: "October 29, 2026", time: "6:30 PM" },
    status: "live",
    tint: TINTS.violet,
  },
  {
    Art: BulkDiscountArt,
    slug: "bulk-purchase-rework",
    title: "Bulk purchase rail, reworked",
    problem:
      "“How much do I save if I order more? What does one shirt really cost me?” — the discounts and the per-item price are hard to find and hard to work out.",
    created: "2026-08-28",
    updated: { date: "October 29, 2026", time: "12:54 PM" },
    status: "live",
    tint: TINTS.red,
  },
  {
    Art: CurveTextArt,
    slug: "curve-text",
    title: "Curve text",
    problem:
      "“I want my text in an arc, like on a team or college shirt.” — there's no way to bend a text in the designer.",
    created: "2026-09-03",
    updated: { date: "October 29, 2026", time: "12:54 PM" },
    status: "live",
    tint: TINTS.indigo,
  },
  {
    Art: CanvasRowArt,
    slug: "canvas-bottom-row",
    title: "Canvas controls, in one row",
    problem:
      "“Where do I switch to embroidery?” — the canvas controls are scattered across its corners, and print technique has no clear place among them.",
    created: "2026-10-23",
    updated: { date: "October 29, 2026", time: "12:54 PM" },
    status: "live",
    tint: TINTS.mauve,
  },
  {
    Art: EmbroideryArt,
    slug: "embroidery",
    title: "Embroidery, without dead ends",
    problem:
      "“Why can't I add this to my basket?” — embroidery problems surface only at checkout, say little about what's wrong, and offer no way to fix them.",
    created: "2026-10-29",
    updated: { date: "December 10, 2026", time: "11:49 AM" },
    status: "live",
    tint: TINTS.green,
  },
  {
    Art: PrintQualityArt,
    slug: "print-quality",
    title: "Print quality: too large",
    problem:
      "“Why is my logo blurry on the shirt?” — a small upload can be enlarged far past what its pixels print sharp, and nothing in the designer says so.",
    created: "2026-11-11",
    updated: { date: "November 20, 2026", time: "1:30 PM" },
    status: "live",
    tint: TINTS.blue,
  },
  {
    Art: ViewLabelArt,
    slug: "view-switcher",
    title: "Product views, easier to explore",
    problem:
      "“Which side am I on — and what else can I design?” — since the new bottom row, fewer users on desktop switch views: the small circles carry no names.",
    created: "2026-11-12",
    updated: { date: "November 18, 2026", time: "12:22 PM" },
    status: "live",
    tint: TINTS.navy,
  },
  {
    Art: UsStateArt,
    slug: "us-state-delivery",
    title: "US delivery, by state",
    problem:
      "“When will it get to me?” — US shoppers see one delivery date for the whole country, though far states and territories take longer.",
    created: "2026-12-09",
    updated: { date: "December 9, 2026", time: "12:01 PM" },
    status: "live",
    tint: TINTS.teal,
  },
]

// A white card resting in a tray of its entry's tint, the date on the tray's
// lip underneath — the index card, and the document's nav column.
export const TRAY_CLASS = "flex flex-col rounded-[24px] border p-1.5 pb-0"
export const CARD_CLASS =
  "flex flex-col rounded-[18px] bg-[var(--ho-paper)] p-2.5 shadow-[0_2px_10px_rgba(0,0,0,0.06)]"

export function trayStyle(entry: Entry) {
  return { background: entry.tint.tray, borderColor: entry.tint.line }
}

/** The date on the tray's lip, in the picture's ink — the hour on a line under it. */
export function TrayLip({ entry, className = "" }: { entry: Entry; className?: string }) {
  return (
    <p
      className={`m-0 py-2.5 text-center text-[12px] font-semibold tracking-[0.08em] uppercase ${className}`}
      style={{ color: entry.tint.ink }}
    >
      {entry.status === "planned" ? (
        "Planned"
      ) : (
        <>
          Updated {entry.updated.date}
          <br />
          <span className="opacity-60">{entry.updated.time}</span>
        </>
      )}
    </p>
  )
}

/**
 * The picture in its glass: the loader frame's washes and its 1px light rim.
 * On the white card the rim is drawn in the picture's own hue, faintly, so it
 * still reads. The pictures are drawn at 240px wide, so they're centred, not
 * stretched.
 */
export function ArtFrame({ entry, className = "" }: { entry: Entry; className?: string }) {
  return (
    <div
      // Clips a picture that runs into its bottom padding (the embroidery
      // shirt, cut off by the frame's own edge).
      className={`relative overflow-hidden rounded-[14px] ${className}`}
      style={
        ART_GROUND !== "wash"
          ? { background: ART_GROUNDS[ART_GROUND] }
          : {
              background: wash(entry.tint.glow),
              border: `1px solid rgba(${entry.tint.glow[0]}, 0.1)`,
              boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.6)",
            }
      }
    >
      <div className="mx-auto w-[240px]">
        <entry.Art />
      </div>
    </div>
  )
}
