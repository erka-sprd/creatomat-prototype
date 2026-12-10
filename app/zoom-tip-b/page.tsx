import type { Metadata } from "next"

import DesignerClient from "@/components/designer-client"

// TEMPORARY — zoom tip alternative B: a magnifier on the design itself,
// showing the stitches bigger, in place of the green "Preview is done" tip.

export const metadata: Metadata = {
    title: "Zoom tip B · Creatomat prototype",
}

export default function Page() {
    return <DesignerClient startOnEmbroidery zoomTipVariant="loupe" />
}
