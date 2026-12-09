// Pixel-accurate picking on the canvas, as img.ly's engine does it in
// create-omat: a click on a transparent part of a design goes through to
// whatever lies under it. Text keeps its whole box.

// Alpha at or below this counts as empty, the same cut-off create-omat's
// TrimTransparentEdges uses (~3% of fully opaque).
const ALPHA_THRESHOLD = 8
// Designs are sampled at most this large; plenty for a pointer's precision.
const SAMPLE_MAX_SIDE = 512

type AlphaMap = { width: number; height: number; data: Uint8ClampedArray } | "opaque"

const alphaMaps = new Map<string, AlphaMap>()

// The image's pixels, read once per source. An image the browser won't let us
// read (cross-origin) counts as opaque all over, so it picks by its box.
function alphaMapOf(img: HTMLImageElement): AlphaMap | null {
    const key = img.currentSrc || img.src
    const cached = alphaMaps.get(key)
    if (cached) return cached
    if (!img.complete || !img.naturalWidth || !img.naturalHeight) return null

    const scale = Math.min(1, SAMPLE_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const width = Math.max(1, Math.round(img.naturalWidth * scale))
    const height = Math.max(1, Math.round(img.naturalHeight * scale))
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    let map: AlphaMap = "opaque"
    if (ctx) {
        try {
            ctx.drawImage(img, 0, 0, width, height)
            map = { width, height, data: ctx.getImageData(0, 0, width, height).data }
        } catch (error) {
            console.warn("Canvas hit test: cannot read pixels, picking by box", key, error)
        }
    }
    alphaMaps.set(key, map)
    return map
}

export type LocalPoint = { x: number; y: number; width: number; height: number }

// The pointer in the element's own, unrotated and unzoomed box, or null when
// it falls outside it. The element rotates about its centre (as on the canvas).
export function localPointIn(
    node: HTMLElement,
    rotationDeg: number,
    clientX: number,
    clientY: number
): LocalPoint | null {
    const width = node.offsetWidth
    const height = node.offsetHeight
    if (!width || !height) return null
    const rect = node.getBoundingClientRect()
    const rad = (rotationDeg * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    // The zoom: the rotated box's screen width over its unzoomed width.
    const scale = rect.width / (width * Math.abs(cos) + height * Math.abs(sin))
    if (!scale) return null
    const dx = (clientX - (rect.left + rect.width / 2)) / scale
    const dy = (clientY - (rect.top + rect.height / 2)) / scale
    const x = dx * cos + dy * sin + width / 2
    const y = -dx * sin + dy * cos + height / 2
    if (x < 0 || y < 0 || x > width || y > height) return null
    return { x, y, width, height }
}

type Placed = { rotation?: number; flipX?: boolean; flipY?: boolean }

// Whether the pointer is on a visible pixel of a design: its <img> fills the
// element with object-contain, mirrored by its flip.
export function isOpaqueAt(
    node: HTMLElement,
    el: Placed,
    clientX: number,
    clientY: number
): boolean {
    const point = localPointIn(node, el.rotation ?? 0, clientX, clientY)
    if (!point) return false
    const img = node.querySelector("img")
    const map = img ? alphaMapOf(img) : null
    // Not loaded yet, or unreadable: the box picks, as before.
    if (!img || !map || map === "opaque") return true

    const aspect = img.naturalWidth / img.naturalHeight
    const fitsWidth = point.width / point.height <= aspect
    const drawnWidth = fitsWidth ? point.width : point.height * aspect
    const drawnHeight = fitsWidth ? point.width / aspect : point.height
    let u = (point.x - (point.width - drawnWidth) / 2) / drawnWidth
    let v = (point.y - (point.height - drawnHeight) / 2) / drawnHeight
    if (u < 0 || u > 1 || v < 0 || v > 1) return false
    if (el.flipX) u = 1 - u
    if (el.flipY) v = 1 - v

    const px = Math.min(map.width - 1, Math.floor(u * map.width))
    const py = Math.min(map.height - 1, Math.floor(v * map.height))
    return map.data[(py * map.width + px) * 4 + 3] > ALPHA_THRESHOLD
}

// Whether the pointer is inside a (possibly rotated) element's box.
export function isInBoxAt(
    node: HTMLElement,
    rotationDeg: number,
    clientX: number,
    clientY: number
): boolean {
    return localPointIn(node, rotationDeg, clientX, clientY) !== null
}
