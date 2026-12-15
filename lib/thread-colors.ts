import { currentColors, hexToLab, hexToRgb, withRecolor, type Recolor } from "./image-colors"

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

// A new text's colour in embroidery (create-omat's useAddText): thread black,
// or thread white on a dark product.
export const EMBROIDERY_TEXT_DARK = "#25282A"
export const EMBROIDERY_TEXT_LIGHT = "#E5E1E6"

export const threadColorName =(hex: string) =>
    THREAD_COLORS.find(color => color.fill === hex.toUpperCase())?.name ?? hex.toUpperCase()

export const isThreadColor = (hex: string) =>
    THREAD_PALETTE.some(color => color === hex.toUpperCase())

// CIEDE2000 colour difference. Lightness counts for less (kL up to 2, the
// textile industry's setting) the more colourful the colour: with only 21
// threads, a purple should stay purple even if the only purple thread is much
// darker. A pale or greyish colour is mostly its lightness, so there it keeps
// full weight — or an off-white came out grey.
const CHROMA_FOR_HALF_LIGHTNESS = 50
const CHROMA_FOR_FULL_LIGHTNESS = 20
const chromaOf = (hex: string) => {
    const [, a, b] = hexToLab(hex)
    return Math.hypot(a, b)
}
const lightnessWeight = (hex: string) =>
    1 +
    Math.min(
        1,
        Math.max(
            0,
            (chromaOf(hex) - CHROMA_FOR_FULL_LIGHTNESS) /
                (CHROMA_FOR_HALF_LIGHTNESS - CHROMA_FOR_FULL_LIGHTNESS)
        )
    )
const rad = (deg: number) => (deg * Math.PI) / 180
const hueDeg = (b: number, a: number) => {
    const deg = (Math.atan2(b, a) * 180) / Math.PI
    return deg < 0 ? deg + 360 : deg
}

function deltaE2000(hex1: string, hex2: string, kL: number): number {
    const [l1, a1, b1] = hexToLab(hex1)
    const [l2, a2, b2] = hexToLab(hex2)
    const cBar = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2
    const g = 0.5 * (1 - Math.sqrt(cBar ** 7 / (cBar ** 7 + 25 ** 7)))
    const a1p = a1 * (1 + g)
    const a2p = a2 * (1 + g)
    const c1p = Math.hypot(a1p, b1)
    const c2p = Math.hypot(a2p, b2)
    const h1 = hueDeg(b1, a1p)
    const h2 = hueDeg(b2, a2p)

    const dL = l2 - l1
    const dC = c2p - c1p
    let dh = 0
    if (c1p * c2p !== 0) {
        dh = h2 - h1
        if (dh > 180) dh -= 360
        else if (dh < -180) dh += 360
    }
    const dH = 2 * Math.sqrt(c1p * c2p) * Math.sin(rad(dh / 2))

    const lBar = (l1 + l2) / 2
    const cBarP = (c1p + c2p) / 2
    let hBar = h1 + h2
    if (c1p * c2p !== 0) {
        hBar = Math.abs(h1 - h2) <= 180 ? (h1 + h2) / 2 : (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2
    }
    const t =
        1 -
        0.17 * Math.cos(rad(hBar - 30)) +
        0.24 * Math.cos(rad(2 * hBar)) +
        0.32 * Math.cos(rad(3 * hBar + 6)) -
        0.2 * Math.cos(rad(4 * hBar - 63))
    const sL = 1 + (0.015 * (lBar - 50) ** 2) / Math.sqrt(20 + (lBar - 50) ** 2)
    const sC = 1 + 0.045 * cBarP
    const sH = 1 + 0.015 * cBarP * t
    const rT =
        -2 *
        Math.sqrt(cBarP ** 7 / (cBarP ** 7 + 25 ** 7)) *
        Math.sin(rad(60 * Math.exp(-(((hBar - 275) / 25) ** 2))))
    const l = dL / (kL * sL)
    const c = dC / sC
    const h = dH / sH
    return Math.sqrt(l * l + c * c + h * h + rT * c * h)
}

// Metallic threads are a deliberate pick, never an automatic match: they
// caught off-whites and creams (silver, gold) that read as plain white/beige.
const METALLIC_THREADS = new Set(["#D4B459", "#B2B9B4"])
// A colour never goes to a thread this much more colourful than itself — or a
// pale cream came out neon green.
const MAX_CHROMA_GAIN = 45

// The thread a colour is stitched in. create-omat's nearestPaletteColor takes
// the closest in plain RGB, which ignores hue: a lavender came out light grey
// rather than purple, a bright red orange. The proto matches perceptually.
export function nearestThreadColor(hex: string): string {
    const chroma = chromaOf(hex)
    const plain = THREAD_PALETTE.filter(thread => !METALLIC_THREADS.has(thread))
    const withinReach = plain.filter(thread => chromaOf(thread) <= chroma + MAX_CHROMA_GAIN)
    const candidates = withinReach.length > 0 ? withinReach : plain
    const kL = lightnessWeight(hex)
    let best = candidates[0]
    let bestDistance = Number.POSITIVE_INFINITY
    for (const candidate of candidates) {
        const distance = deltaE2000(hex, candidate, kL)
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
