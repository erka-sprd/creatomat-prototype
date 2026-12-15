// create-omat's EmbroideryRestrictions (src/lib/EmbroideryRestrictions.ts) on
// the proto's own elements: what embroidery cannot take as-is, and making it so.
//
// - findEmbroideryConflicts: what the switch would change — feeds the alert
// - applyEmbroideryRestrictions: makes the change
//
// One-way, as there: switching back to standard print keeps the embroidery
// font, the thread colours and the lost effects.
//
// Two of create-omat's rules have nothing to act on here, and report nothing:
// - removed print areas — every view of a proto product takes embroidery
// - text styles — the proto has none

import { EMBROIDERY_DEFAULT_FONT, isEmbroideryFont } from "@/lib/fonts"
import { currentColors, type Recolor } from "@/lib/image-colors"
import { isThreadColor, nearestThreadColor, recolorsOnThreads } from "@/lib/thread-colors"

export type RestrictableText = { id: string; color: string; fontFamily: string }
export type RestrictableGraphic = { id: string; src: string; effect?: unknown; recolors?: Recolor[] }

export type EmbroideryConflicts = {
  /** Graphics losing their effect. */
  effects: string[]
  /** Texts moving to the embroidery font. */
  fonts: string[]
  /** Colours moving to the nearest thread colour — one per text, up to four per design. */
  colors: number
  /** Print areas deleted outright: always empty in the proto (see the top). */
  removedPrintAreas: string[]
  /** Text styles deleted outright: always empty in the proto (see the top). */
  fontStyles: string[]
  /** Elements are deleted, not only changed — the alert's closing line. */
  isDestructive: boolean
  isEmpty: boolean
}

type Scene<T extends RestrictableText, G extends RestrictableGraphic> = {
  texts: T[]
  graphics: G[]
  /** Each design's artwork colours, keyed by its src (lib/image-colors). */
  artworkColors: Record<string, string[]>
}

// A design's colours are judged as shown, as create-omat does: one recoloured
// to a thread colour is fine, one recoloured away from it is not.
const designColorConflicts = (g: RestrictableGraphic, artwork: string[]) =>
  currentColors(artwork, g.recolors).filter(color => !isThreadColor(color)).length

export function findEmbroideryConflicts<T extends RestrictableText, G extends RestrictableGraphic>({
  texts,
  graphics,
  artworkColors,
}: Scene<T, G>): EmbroideryConflicts {
  const effects = graphics.filter(g => !!g.effect).map(g => g.id)
  const fonts = texts.filter(t => !isEmbroideryFont(t.fontFamily)).map(t => t.id)
  const colors =
    texts.filter(t => !isThreadColor(t.color)).length +
    graphics.reduce((n, g) => n + designColorConflicts(g, artworkColors[g.src] ?? []), 0)
  const removedPrintAreas: string[] = []
  const fontStyles: string[] = []
  return {
    effects,
    fonts,
    colors,
    removedPrintAreas,
    fontStyles,
    isDestructive: removedPrintAreas.length > 0 || fontStyles.length > 0,
    isEmpty: effects.length === 0 && fonts.length === 0 && colors === 0,
  }
}

export const restrictText = <T extends RestrictableText>(t: T): T => ({
  ...t,
  fontFamily: isEmbroideryFont(t.fontFamily) ? t.fontFamily : EMBROIDERY_DEFAULT_FONT,
  color: isThreadColor(t.color) ? t.color : nearestThreadColor(t.color),
})

export const restrictGraphic = <G extends RestrictableGraphic>(g: G, artwork: string[]): G => ({
  ...g,
  effect: undefined,
  recolors: artwork.length ? recolorsOnThreads(artwork, g.recolors) : g.recolors,
})
