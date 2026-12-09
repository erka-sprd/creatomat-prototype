import { currentColors, hexToRgb, withRecolor, type Recolor } from "./image-colors"

// The embroidery thread colours, and how a design is brought onto them — as
// create-omat does it (hooks/useEmbroideryColors.ts for the list,
// lib/EmbroideryRestrictions.ts for the remap).
//
// The list is the active print colours of Spreadshirt's embroidery print types
// (8, 33, 46), de-duplicated by fill, fetched 2026-12-09 from
// api.spreadshirt.net/api/v1/shops/205909/printTypes/{id}?fullData=true.

export type ThreadColor = { id: string; name: string; fill: string }

export const THREAD_COLORS: readonly ThreadColor[] = [
    { id: "54", name: "white", fill: "#E5E1E6" },
    { id: "55", name: "black", fill: "#25282A" },
    { id: "56", name: "royal blue", fill: "#004B87" },
    { id: "57", name: "yellow gold", fill: "#F6BE00" },
    { id: "58", name: "red", fill: "#BA0C2F" },
    { id: "59", name: "green", fill: "#009F4D" },
    { id: "60", name: "dark grey", fill: "#63666A" },
    { id: "61", name: "orange", fill: "#F68D2E" },
    { id: "63", name: "dark red", fill: "#A6093D" },
    { id: "64", name: "light blue", fill: "#71C5E8" },
    { id: "65", name: "purple", fill: "#330072" },
    { id: "66", name: "dark pink", fill: "#DB0A5B" },
    { id: "67", name: "light pink", fill: "#F59BBB" },
    { id: "68", name: "brown", fill: "#A76D11" },
    { id: "366", name: "navy", fill: "#002855" },
    { id: "367", name: "light grey", fill: "#B2B4B2" },
    { id: "368", name: "neon green", fill: "#97D700" },
    { id: "4110", name: "beige", fill: "#D7C4B7" },
    { id: "4111", name: "turquoise", fill: "#00A7B5" },
    { id: "4248", name: "gold-metallic", fill: "#D4B459" },
    { id: "4249", name: "silver-metallic", fill: "#B2B9B4" },
]

const ACHROMATIC_THRESHOLD = 0.1

const hsl = (hex: string) => {
    const [r, g, b] = hexToRgb(hex)
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const l = (max + min) / 2
    if (max === min) return { h: 0, s: 0, l }
    const d = max - min
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    const h =
        max === r
            ? ((g - b) / d + (g < b ? 6 : 0)) / 6
            : max === g
              ? ((b - r) / d + 2) / 6
              : ((r - g) / d + 4) / 6
    return { h, s, l }
}

// utils/Color → sortColorsByHueWithNeutralsFirst: whites to blacks first, then
// the colours around the hue wheel.
const sortByHueWithNeutralsFirst = (colors: string[]) =>
    colors
        .map(color => ({ color, hsl: hsl(color) }))
        .sort((a, b) => {
            const neutralA = a.hsl.s < ACHROMATIC_THRESHOLD
            const neutralB = b.hsl.s < ACHROMATIC_THRESHOLD
            if (neutralA && neutralB) return b.hsl.l - a.hsl.l
            if (neutralA) return -1
            if (neutralB) return 1
            return a.hsl.h - b.hsl.h
        })
        .map(entry => entry.color)

// What the colour panels offer in embroidery.
export const THREAD_PALETTE: readonly string[] = sortByHueWithNeutralsFirst(
    THREAD_COLORS.map(color => color.fill)
)

export const threadColorName = (hex: string) =>
    THREAD_COLORS.find(color => color.fill === hex.toUpperCase())?.name ?? hex.toUpperCase()

export const isThreadColor = (hex: string) =>
    THREAD_PALETTE.some(color => color === hex.toUpperCase())

// EmbroideryRestrictions → nearestPaletteColor: closest in plain RGB.
export function nearestThreadColor(hex: string): string {
    const [r, g, b] = hexToRgb(hex)
    let best = THREAD_PALETTE[0]
    let bestDistance = Number.POSITIVE_INFINITY
    for (const candidate of THREAD_PALETTE) {
        const [cr, cg, cb] = hexToRgb(candidate)
        const distance = (cr - r) ** 2 + (cg - g) ** 2 + (cb - b) ** 2
        if (distance < bestDistance) {
            bestDistance = distance
            best = candidate
        }
    }
    return best
}

// A design's swaps once every colour it shows is a thread colour
// (findDesignColorConflicts + remapDesignColor): each artwork colour is judged
// on what it shows as now, and one that isn't a thread colour is swapped — from
// the artwork colour, which is what a swap matches on — to the nearest thread.
// Unchanged swaps come back equal by recolorKey (lib/recolor-render).
export function recolorsOnThreads(artwork: string[], recolors: Recolor[] = []): Recolor[] {
    const shown = currentColors(artwork, recolors)
    let next = recolors
    artwork.forEach((sourceColor, index) => {
        const current = shown[index] ?? sourceColor
        if (isThreadColor(current)) return
        next = withRecolor(next, sourceColor, nearestThreadColor(current))
    })
    return next
}
