import type { Metadata } from "next"

import DesignerClient from "@/components/designer-client"

// TEMPORARY — zoom tip alternative A: a "Check your stitches" to-do card with
// a close-up of the stitches, in place of the green "Preview is done" tip.

export const metadata: Metadata = {
    title: "Zoom tip A · Creatomat prototype",
}

export default function Page() {
    return <DesignerClient startOnEmbroidery zoomTipVariant="task" />
}
