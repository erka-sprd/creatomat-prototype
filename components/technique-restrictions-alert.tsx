"use client"

import { KitButton } from "@/components/kit-button"
import type { EmbroideryConflicts } from "@/lib/embroidery-restrictions"

// create-omat's PrintTechniqueRestrictionsAlert: what switching technique is
// about to do to the design, shown before it happens, in place of the
// technique menu. Copy is its en-GB print-technique-restrictions strings.
// The heaviest change is listed first; the closing line tells "your design
// loses elements" from "your design looks different".

const plural = (n: number, one: string, other: string) => (n === 1 ? one : other).replace("#", String(n))

const changeLines = (c: EmbroideryConflicts, technique: string) =>
  [
    c.removedPrintAreas.length > 0 &&
      plural(
        c.removedPrintAreas.length,
        `Delete everything on the ${c.removedPrintAreas.join(", ")} area`,
        `Delete everything on the ${c.removedPrintAreas.join(", ")} areas`
      ) + ` — ${technique} cannot print there`,
    c.fontStyles.length > 0 &&
      plural(c.fontStyles.length, "# text style is removed", "# text styles are removed") +
        " - embroidery can't stitch their fonts",
    c.effects.length > 0 &&
      plural(c.effects.length, "Remove the effect from # element", "Remove the effects from # elements"),
    c.fonts.length > 0 &&
      plural(c.fonts.length, "Change # text to an embroidery font", "Change # texts to an embroidery font"),
    c.colors > 0 &&
      plural(
        c.colors,
        "Change # colour to the nearest thread colour",
        "Change # colours to the nearest thread colours"
      ),
  ].filter((line): line is string => !!line)

function WarningCircle() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM12 4C7.58172 4 4 7.58172 4 12C4 16.4183 7.58172 20 12 20C16.4183 20 20 16.4183 20 12C20 7.58172 16.4183 4 12 4ZM12.0098 15C12.5621 15 13.0098 15.4477 13.0098 16C13.0098 16.5127 12.6241 16.9352 12.127 16.9932L12 17C11.4477 17 11 16.5523 11 16C11 15.4872 11.3865 15.0646 11.8838 15.0068L12.0098 15ZM12 7C12.5128 7 12.9354 7.38645 12.9932 7.88379L13 8V12C13 12.5523 12.5523 13 12 13C11.4872 13 11.0646 12.6135 11.0068 12.1162L11 12V8C11 7.44772 11.4477 7 12 7Z"
        fill="#EA580C"
      />
    </svg>
  )
}

export function TechniqueRestrictionsAlert({
  conflicts,
  techniqueName,
  onCancel,
  onConfirm,
}: {
  conflicts: EmbroideryConflicts
  /** The technique being switched to. */
  techniqueName: string
  onCancel: () => void
  onConfirm: () => void
}) {
  const title = `Switch to ${techniqueName}?`
  return (
    <div role="alertdialog" aria-label={title} className="flex w-80 flex-col gap-3 rounded-2xl bg-white p-3 shadow-lg">
      <div className="flex flex-col gap-2 rounded-xs border-[1.5px] border-orange-600 px-4 py-3 text-left text-black">
        <div className="flex items-center gap-2">
          <span className="flex-shrink-0">
            <WarningCircle />
          </span>
          <span className="text-sm font-bold">{title}</span>
        </div>
        <span className="text-sm">
          {techniqueName} cannot reproduce everything in your design. Switching will:
        </span>
        <ul className="flex list-disc flex-col gap-1 pl-4 text-sm">
          {changeLines(conflicts, techniqueName).map(line => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <span className="text-xs text-neutral-700">
          {conflicts.isDestructive
            ? "Deleted elements cannot be restored."
            : "Switching back to another print technique will not undo these changes."}
        </span>
      </div>
      <div className="flex gap-2">
        <KitButton variant="ghost" className="flex-1" onClick={onCancel}>
          Cancel
        </KitButton>
        <KitButton className="flex-1" onClick={onConfirm}>
          Confirm
        </KitButton>
      </div>
    </div>
  )
}
