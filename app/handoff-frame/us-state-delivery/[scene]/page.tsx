import type { Metadata } from "next"
import UsStateMobileFrame from "@/components/handoff/us-state-mobile-frame"

export const metadata: Metadata = {
  title: "US delivery handoff · mobile scene",
  // Only ever shown inside the handoff, in its frame.
  robots: { index: false, follow: false },
}

/**
 * The US-delivery handoff's phone, alone on the page — for the handoff's
 * iframe, which is narrow (under 1080px), so the designer's mobile components
 * lay out as they do on a phone and the sheets' modal behaviour stays inside.
 */
export default async function Page({ params }: { params: Promise<{ scene: string }> }) {
  const { scene } = await params
  return <UsStateMobileFrame scene={scene} />
}
