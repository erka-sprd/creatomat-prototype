// Flip, as create-omat's editor bar does it: each axis toggles on its own, and
// the whole image flips — its shape cut and effect with it.

export type FlipAxis = "horizontal" | "vertical"

export type Flippable = { flipX?: boolean; flipY?: boolean }

export const FLIP_LABEL = "Flip"
export const FLIP_HORIZONTAL_LABEL = "Flip horizontally"
export const FLIP_VERTICAL_LABEL = "Flip vertically"

export function toggleFlip<T extends Flippable>(el: T, axis: FlipAxis): T {
  return axis === "horizontal" ? { ...el, flipX: !el.flipX } : { ...el, flipY: !el.flipY }
}

// Draws a placed image into a flattened canvas the way the editor shows it: the
// box rotated about its centre, and the image mirrored inside it (the DOM puts
// `rotate` on the box and `flipTransform` on the image, so the flip applies
// after the rotation). Used by the embroidery flatten, whose preview would
// otherwise stitch the image unflipped.
export function drawPlacedGraphic(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  el: Flippable & { rotation?: number },
  x: number,
  y: number,
  w: number,
  h: number
) {
  const rotation = el.rotation ?? 0
  if (!rotation && !el.flipX && !el.flipY) {
    ctx.drawImage(img, x, y, w, h)
    return
  }
  const cx = x + w / 2
  const cy = y + h / 2
  ctx.save()
  ctx.translate(cx, cy)
  if (rotation) ctx.rotate((rotation * Math.PI) / 180)
  ctx.scale(el.flipX ? -1 : 1, el.flipY ? -1 : 1)
  ctx.drawImage(img, -w / 2, -h / 2, w, h)
  ctx.restore()
}

// The CSS transform for an element's flip, or undefined when it isn't flipped.
export function flipTransform(el: Flippable): string | undefined {
  if (!el.flipX && !el.flipY) return undefined
  return `scale(${el.flipX ? -1 : 1}, ${el.flipY ? -1 : 1})`
}
