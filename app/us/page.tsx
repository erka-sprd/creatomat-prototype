import { headers } from "next/headers"

import DesignerClient from "@/components/designer-client"
import { toUsStateCode } from "@/lib/us-states"

export const dynamic = "force-dynamic"

// The US storefront: same designer as "/", with delivery quoted per state —
// create-omat's "Enter state" (feat/DEV-236082-us-delivery-state).
//
// The state starts as the visitor's own when it can be told: create-omat reads
// its CDN's x-sprd-geo-state header; on Vercel the equivalent is
// x-vercel-ip-country-region, trusted only for a US visitor. ?state=CA
// overrides it, for testing a detected state from anywhere. Otherwise the
// rail asks for one ("Enter state").
export default async function Page({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
    const { state } = await searchParams
    const h = await headers()
    const geoState =
        h.get("x-vercel-ip-country") === "US" ? h.get("x-vercel-ip-country-region") : undefined
    const detectedShippingState = toUsStateCode(typeof state === "string" ? state : geoState)
    return <DesignerClient usStore detectedShippingState={detectedShippingState} />
}
