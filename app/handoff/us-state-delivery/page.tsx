import type { Metadata } from "next"
import UsStateDelivery from "@/components/handoff/us-state-delivery"

export const metadata: Metadata = {
  title: "US delivery, by state · Handoff",
  description:
    "Handoff for the US store's state selection — the delivery date is quoted for the shopper's own state, detected or entered.",
}

export default function Page() {
  return <UsStateDelivery />
}
