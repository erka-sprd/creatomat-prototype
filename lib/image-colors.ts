// Image colours, as create-omat does them: a design's main colours are read
// once (its "artwork colours"), and changing one adds a recolour that swaps
// that artwork colour for the new one. The picture itself is never repainted;
// lib/recolor-render draws the swaps with img.ly's own recolor shader.
//
// Sources in create-omat: hooks/useSelectedImageBlockColors.ts (which colours
// a design has), hooks/useEditorBar.ts → changeDesignColor (the swap rules),
// components/ui/color-panel/ColorPanel.tsx (current colours), utils/Color.ts.

export type Recolor = { from: string; to: string }

// useSelectedImageBlockColors: at most four swatches, each at least 11% of the
// design, and none perceptually close to one already kept.
const MAX_COLORS = 4
const MIN_COLOR_WEIGHT = 0.11
const SIMILAR_COLOR_DELTA_E = 35
// img.ly's getDominantColors default.
const DOMINANT_COUNT = 5
// changeDesignColor / remapDesignColor: under 2 two colours are the same one
// (a swap for it is replaced, not stacked); under 5 a change would not show,
// so it gets no swap at all. The panel matches a swap to its swatch under 5.
const SAME_COLOR_DELTA_E = 2
const NOTICEABLE_COLOR_DELTA_E = 5

// The design palette: MASTER_COLOR_PALETTE plus the extra the design mode adds.
export const DESIGN_EXTRA_COLOR = "#DBFBFF"

// en-GB editor-bar.text-color-panel.color.*
export const COLOR_NAMES: Record<string, string> = {
    "#000000": "Black",
    "#0027BF": "Dark Blue",
    "#0044F7": "Royal Blue",
    "#0087A1": "Deep Cyan",
    "#00A371": "Dark Teal",
    "#00B6D6": "Cyan",
    "#00EBA9": "Teal",
    "#1BE5FF": "Bright Cyan",
    "#298C27": "Forest Green",
    "#3669F8": "Blue",
    "#3BEDBE": "Aquamarine",
    "#510B94": "Deep Purple",
    "#5EC42E": "Lime Green",
    "#60D553": "Green",
    "#686868": "Dark Gray",
    "#72ED38": "Bright Green",
    "#85DC77": "Sage Green",
    "#88A6FC": "Sky Blue",
    "#89F7D9": "Light Teal",
    "#8B3DD2": "Purple",
    "#9C9C9C": "Gray",
    "#AA6BDE": "Medium Purple",
    "#AEF1FA": "Light Cyan",
    "#B28217": "Goldenrod",
    "#B3FE75": "Light Lime",
    "#B5095E": "Deep Pink",
    "#B6F2AB": "Light Green",
    "#B8C9FF": "Light Blue",
    "#BBFCEA": "Pale Teal",
    "#BD060B": "Dark Red",
    "#CBFE9B": "Pale Green",
    "#CDA1ED": "Lavender",
    "#CF6F1E": "Burnt Orange",
    "#D7F4D0": "Very Light Green",
    "#DBFBFF": "Bright Cyan",
    "#DEFEBF": "Soft Mint",
    "#DFC5F2": "Pale Purple",
    "#E3E3E3": "Light Gray",
    "#FAECBC": "Pale Yellow",
    "#FF249B": "Hot Pink",
    "#FF2D30": "Red",
    "#FF4E50": "Watermelon Red",
    "#FF5EB9": "Pink",
    "#FF9495": "Light Red",
    "#FF94D2": "Light Pink",
    "#FF9B32": "Orange",
    "#FFB55A": "Apricot",
    "#FFBABB": "Soft Red",
    "#FFBBE2": "Soft Pink",
    "#FFCB3A": "Yellow",
    "#FFD299": "Peach",
    "#FFD95E": "Amber",
    "#FFE3BD": "Cream Orange",
    "#FFE899": "Light Yellow",
    "#FFFFFF": "White",
}

export const colorName = (hex: string) => COLOR_NAMES[hex.toUpperCase()] ?? hex.toUpperCase()

// r, g, b in 0–1.
export function hexToRgb(hex: string): [number, number, number] {
    const clean = hex.replace(/^#/, "")
    const full =
        clean.length === 3
            ? clean
                  .split("")
                  .map(c => c + c)
                  .join("")
            : clean
    if (!/^[0-9a-f]{6}/i.test(full)) throw new Error(`Invalid hex colour: ${hex}`)
    const n = parseInt(full.slice(0, 6), 16)
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

const toHex = (r: number, g: number, b: number) =>
    `#${[r, g, b].map(v => Math.round(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase()

export function hexToLab(hex: string): [number, number, number] {
    const [r, g, b] = hexToRgb(hex)
    const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))
    const lr = toLinear(r)
    const lg = toLinear(g)
    const lb = toLinear(b)
    const x = lr * 0.4124564 + lg * 0.3575761 + lb * 0.1804375
    const y = lr * 0.2126729 + lg * 0.7151522 + lb * 0.072175
    const z = lr * 0.0193339 + lg * 0.119192 + lb * 0.9503041
    const f = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116)
    const fy = f(y)
    const fx = f(x / 0.95047)
    const fz = f(z / 1.08883)
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

// Delta-E (CIE76) between two hex colours.
export function compareColors(hex1: string, hex2: string): number {
    if (hex1 === hex2) return 0
    const [l1, a1, b1] = hexToLab(hex1)
    const [l2, a2, b2] = hexToLab(hex2)
    return Math.sqrt((l1 - l2) ** 2 + (a1 - a2) ** 2 + (b1 - b2) ** 2)
}

export const isColorMatch = (hex1: string, hex2: string) =>
    compareColors(hex1.toUpperCase(), hex2.toUpperCase()) < SAME_COLOR_DELTA_E

// lib/Designer → isColorDarkTone and utils/Color → isColorLight.
export function isColorDarkTone(hex: string): boolean {
    const [r, g, b] = hexToRgb(hex)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.5
}
export function isColorLight(hex: string): boolean {
    const [r, g, b] = hexToRgb(hex)
    return (r * 299 + g * 587 + b * 114) * 0.255 > 128
}

// ── Which colours a design has ────────────────────────────────────────────

type Bin = { r: number; g: number; b: number; count: number }

const SAMPLE_MAX_SIDE = 160
// Fully or mostly transparent pixels are left out, as img.ly does.
const MIN_ALPHA = 128

const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image()
        img.crossOrigin = "anonymous"
        img.onload = () => resolve(img)
        img.onerror = () => reject(new Error(`Could not load ${src.slice(0, 80)}`))
        img.src = src
    })

// The visible pixels, grouped into 5-bit-per-channel bins with their mean.
function binPixels(data: Uint8ClampedArray): Bin[] {
    const bins = new Map<number, Bin>()
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < MIN_ALPHA) continue
        const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3)
        const bin = bins.get(key)
        if (bin) {
            bin.r += data[i]
            bin.g += data[i + 1]
            bin.b += data[i + 2]
            bin.count += 1
        } else {
            bins.set(key, { r: data[i], g: data[i + 1], b: data[i + 2], count: 1 })
        }
    }
    return [...bins.values()].map(bin => ({
        r: bin.r / bin.count,
        g: bin.g / bin.count,
        b: bin.b / bin.count,
        count: bin.count,
    }))
}

// A black or white that compression left a hair off reads as the pure one.
const PURE_SNAP_DELTA_E = 3
const snapToPure = (hex: string) =>
    ["#000000", "#FFFFFF"].find(pure => compareColors(hex, pure) < PURE_SNAP_DELTA_E) ?? hex

const dist2 = (a: Bin, b: Bin) => (a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2

// k-means over the bins into `count` clusters, each reported by its most
// common colour (a flat design's true ink, not a blend with its soft edges)
// and its share of the visible pixels. Sorted by weight, descending.
function clusterBins(bins: Bin[], count: number): { hex: string; weight: number }[] {
    if (bins.length === 0) return []
    const total = bins.reduce((sum, bin) => sum + bin.count, 0)
    // Seeds: the most common colour, then whichever colour lies farthest from
    // every seed so far, weighted by how much of the design it covers.
    const heaviest = bins.reduce((best, bin) => (bin.count > best.count ? bin : best))
    let centers: Bin[] = [{ ...heaviest }]
    while (centers.length < Math.min(count, bins.length)) {
        let next: Bin | null = null
        let nextScore = 0
        for (const bin of bins) {
            const nearest = Math.min(...centers.map(center => dist2(bin, center)))
            const score = nearest * bin.count
            if (score > nextScore) {
                nextScore = score
                next = bin
            }
        }
        if (!next) break
        centers = [...centers, { ...next }]
    }

    let assigned: Bin[][] = []
    for (let round = 0; round < 12; round++) {
        assigned = centers.map(() => [])
        for (const bin of bins) {
            let best = 0
            let bestDistance = Infinity
            centers.forEach((center, index) => {
                const distance = dist2(bin, center)
                if (distance < bestDistance) {
                    bestDistance = distance
                    best = index
                }
            })
            assigned[best].push(bin)
        }
        centers = centers.map((center, index) => {
            const members = assigned[index]
            const weight = members.reduce((sum, bin) => sum + bin.count, 0)
            if (weight === 0) return center
            return {
                r: members.reduce((sum, bin) => sum + bin.r * bin.count, 0) / weight,
                g: members.reduce((sum, bin) => sum + bin.g * bin.count, 0) / weight,
                b: members.reduce((sum, bin) => sum + bin.b * bin.count, 0) / weight,
                count: weight,
            }
        })
    }

    return assigned
        .filter(members => members.length > 0)
        .map(members => {
            const top = members.reduce((best, bin) => (bin.count > best.count ? bin : best))
            const weight = members.reduce((sum, bin) => sum + bin.count, 0) / total
            return { hex: snapToPure(toHex(top.r, top.g, top.b)), weight }
        })
        .sort((a, b) => b.weight - a.weight)
}

const artworkColorCache = new Map<string, Promise<string[]>>()

// A design's artwork colours: its dominant colours, filtered by create-omat's
// rules. Empty when the image can't be read.
export function extractArtworkColors(src: string): Promise<string[]> {
    const cached = artworkColorCache.get(src)
    if (cached) return cached
    const pending = loadImage(src)
        .then(img => {
            const scale = Math.min(
                1,
                SAMPLE_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight)
            )
            const canvas = document.createElement("canvas")
            canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
            canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
            const ctx = canvas.getContext("2d", { willReadFrequently: true })
            if (!ctx) return []
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
            const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
            const dominant = clusterBins(binPixels(data), DOMINANT_COUNT)
            const palette: string[] = []
            for (const candidate of dominant) {
                if (candidate.weight < MIN_COLOR_WEIGHT) continue
                if (palette.length >= MAX_COLORS) break
                const tooClose = palette.some(
                    kept => compareColors(candidate.hex, kept) < SIMILAR_COLOR_DELTA_E
                )
                if (!tooClose) palette.push(candidate.hex)
            }
            return palette
        })
        .catch(error => {
            console.error("Could not read the image's colours", error)
            return []
        })
    artworkColorCache.set(src, pending)
    return pending
}

// ── The swaps ─────────────────────────────────────────────────────────────

// What each artwork colour shows as now, in the artwork colours' order.
export function currentColors(artwork: string[], recolors: Recolor[] = []): string[] {
    const current = [...artwork]
    for (const recolor of recolors) {
        const index = current.findIndex(
            color => compareColors(color, recolor.from) < NOTICEABLE_COLOR_DELTA_E
        )
        if (index !== -1) current[index] = recolor.to.toUpperCase()
    }
    return current
}

// Swap artwork colour `from` for `to`: a swap already on that colour is
// replaced, and a colour set back to (nearly) itself loses its swap.
export function withRecolor(recolors: Recolor[] = [], from: string, to: string): Recolor[] {
    const kept = recolors.filter(
        recolor => compareColors(recolor.from, from) >= SAME_COLOR_DELTA_E
    )
    if (compareColors(from, to) < NOTICEABLE_COLOR_DELTA_E) return kept
    return [...kept, { from: from.toUpperCase(), to: to.toUpperCase() }]
}
