export type ShippingId = "standard" | "premium" | "express"

// Order value from which shipping is free. create-omat keeps one of these per
// domain (FREE_SHIPPING_THRESHOLDS in src/lib/Constants.ts); the prototype only
// ever renders the German storefront, so the DE figure stands alone.
export const FREE_SHIPPING_THRESHOLD = 80

export const SHIPPING_OPTIONS: {
  id: ShippingId
  label: string
  price: number
  minDays: number
  maxDays: number
  color: string
}[] = [
  { id: "standard", label: "Standard", price: 3.99, minDays: 5, maxDays: 7, color: "text-neutral-500" },
  { id: "premium", label: "Premium", price: 7.99, minDays: 2, maxDays: 3, color: "text-indigo-500" },
  { id: "express", label: "Express", price: 15.99, minDays: 1, maxDays: 2, color: "text-green-500" },
]

// The default store's "Select country" list. create-omat fetches the countries
// and their dates from shipping-service; the prototype fakes both — Germany is
// home, neighbours take a day longer, the rest of Europe two, further away more.
export const DEFAULT_SHIPPING_COUNTRY = "DE"

export const SHIPPING_COUNTRIES: { code: string; name: string; extraDays: number }[] = [
  { code: "AT", name: "Austria", extraDays: 1 },
  { code: "BE", name: "Belgium", extraDays: 1 },
  { code: "DK", name: "Denmark", extraDays: 1 },
  { code: "FI", name: "Finland", extraDays: 2 },
  { code: "FR", name: "France", extraDays: 1 },
  { code: "DE", name: "Germany", extraDays: 0 },
  { code: "IE", name: "Ireland", extraDays: 2 },
  { code: "IT", name: "Italy", extraDays: 2 },
  { code: "LU", name: "Luxembourg", extraDays: 1 },
  { code: "NL", name: "Netherlands", extraDays: 1 },
  { code: "NO", name: "Norway", extraDays: 4 },
  { code: "PL", name: "Poland", extraDays: 1 },
  { code: "PT", name: "Portugal", extraDays: 2 },
  { code: "ES", name: "Spain", extraDays: 2 },
  { code: "SE", name: "Sweden", extraDays: 2 },
  { code: "CH", name: "Switzerland", extraDays: 3 },
  { code: "GB", name: "United Kingdom", extraDays: 3 },
  { code: "US", name: "United States", extraDays: 5 },
]

export const countryExtraDays = (code: string) =>
  SHIPPING_COUNTRIES.find(c => c.code === code)?.extraDays ?? 0

// Delivery window calculated from today + min/max days. Runs client-side.
// `extraDays` pushes the whole window out — the /us store's far states and
// territories (stateExtraDays in lib/us-states.ts).
export function deliveryDateRange(minDays: number, maxDays: number, extraDays = 0): string {
  const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
  const from = new Date()
  from.setDate(from.getDate() + minDays + extraDays)
  const to = new Date()
  to.setDate(to.getDate() + maxDays + extraDays)
  return from.getMonth() === to.getMonth()
    ? `${fmt(from)} – ${to.getDate()}`
    : `${fmt(from)} – ${fmt(to)}`
}
