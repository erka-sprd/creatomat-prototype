"use client"

import { X } from "lucide-react"

import type { EmbroideryDesignIssue } from "@/components/embroidery-label"

// What "See instructions" on a design-issue warning opens (the "instructions"
// version of EMBROIDERY_ISSUE_FLOW): how to change the design so it can be
// stitched. The tips are create-omat's embroidery-feedback ones, in sentences.
const INSTRUCTIONS: Record<EmbroideryDesignIssue, { intro: string; steps: string[] }> = {
  "thin-line": {
    intro: "Some lines are too thin to stitch.",
    steps: [
      "Open your design where you made it.",
      "Make the thin lines thicker.",
      "Upload it again.",
    ],
  },
  "too-complex": {
    intro: "Your design has too much detail to stitch.",
    steps: [
      "Open your design where you made it.",
      "Use simpler shapes, thicker lines and fewer colors.",
      "Upload it again.",
    ],
  },
}

export function EmbroideryInstructions({
  issue,
  onClose,
  inDrawer = false,
}: {
  issue: EmbroideryDesignIssue
  onClose: () => void
  /** In the phone's bottom drawer, which has its own title and close. */
  inDrawer?: boolean
}) {
  const { intro, steps } = INSTRUCTIONS[issue]
  return (
    <div className="flex flex-col gap-4">
      {!inDrawer && (
        <div className="flex items-start justify-between gap-4">
          <h2 className="font-display text-[18px] leading-tight font-[800] text-black">
            Instructions
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 cursor-pointer text-neutral-500 outline-none hover:text-black"
          >
            <X size={20} />
          </button>
        </div>
      )}
      <p className="text-sm text-neutral-700">{intro}</p>
      <ol className="flex flex-col gap-3">
        {steps.map((step, i) => (
          <li key={step} className="flex items-start gap-3 text-sm text-black">
            <span
              aria-hidden="true"
              className="flex size-6 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-xs font-bold"
            >
              {i + 1}
            </span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
