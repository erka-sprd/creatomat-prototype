"use client"

import MobileDrawer from "@/components/mobile/mobile-drawer"
import { TruckAltIcon } from "@/components/mobile/mobile-more-menu"
import QuantitySelector from "@/components/quantity-selector"
import { SHIPPING_OPTIONS, deliveryDateRange } from "@/lib/shipping"

// Mobile "Select size and quantity" sheet — replica of create-omat's
// SizeSelectionDialog (src/components/ui/size-selection-dialog), opened by the
// dock's Add to basket, measured against the running app at 390px:
//   - sheet 32px short of the top, kit drawer header
//   - "Customer feedback <fit>" + "Size Guide" row over a hairline
//   - one row per size (QuantitySelection): 16px gutters, bold name, kit
//     QuantitySelector with 16px digits; out of stock = grey name, red label,
//     stepper at 60% and inert; no divider under the last row
//   - pinned footer: the grey "<dates> or faster" strip
//     (DeliveryInfoForSizeSelection), then PricingOverview — "Product price"
//     with its discount line and "Price details ›" over a hairline, then the
//     total with "incl. VAT excl. shipping" beside the kit's large black
//     Add to basket button (half-transparent until a size is picked)
// State is the same sizeQuantities record the desktop right panel uses.

type Tier = { from: number; percentage: number }

type MobileSizeSheetProps = {
    open: boolean
    onOpenChange: (open: boolean) => void
    sizes: string[]
    quantities: Record<string, number>
    outOfStock: string[]
    onQuantityChange: (size: string, qty: number) => void
    totalSelected: number
    /** One item's price before any volume discount. */
    unitPrice: number
    /** Volume discount reached by totalSelected, as a fraction (0.1 = 10%). */
    discountPercent: number
    /** First tier still ahead — create-omat's upsellDiscount line. */
    nextTier: Tier | null
    /** The product's fit ("normal fit"), shown as customer feedback. */
    fitHint?: string
    /** Days added to the delivery window (the /us store's far states). */
    deliveryExtraDays?: number
    /**
     * The /us store: the strip asks for the state ("· Enter state") or names it
     * ("to Alaska"), as the desktop rail does, and opens "Delivery within the US".
     */
    usDelivery?: { stateName: string | undefined; onOpen: () => void }
    addingToBasket: boolean
    onAddToBasket: () => void
    /** Portal host; given one, the sheet anchors to it instead of the viewport. */
    container?: HTMLElement | null
}

const RED = "text-[var(--sprd-red-600)]"
const MUTED = "text-[var(--sprd-neutral-700)]"
const HAIRLINE = "border-[var(--sprd-neutral-200)]"
const STANDARD = SHIPPING_OPTIONS.find(o => o.id === "standard")!

const price = (n: number) => `${n.toFixed(2).replace(".", ",")} €`

// Kit v2 Chevron, turned to point right like create-omat's rotate-[270deg].
const ChevronRight = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden className="inline-block -rotate-90 align-middle">
        <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M5.29289 8.29289C5.65338 7.93241 6.22061 7.90468 6.6129 8.2097L6.70711 8.29289L12 13.585L17.2929 8.29289C17.6534 7.93241 18.2206 7.90468 18.6129 8.2097L18.7071 8.29289C19.0676 8.65338 19.0953 9.22061 18.7903 9.6129L18.7071 9.70711L12.7071 15.7071C12.3466 16.0676 11.7794 16.0953 11.3871 15.7903L11.2929 15.7071L5.29289 9.70711C4.90237 9.31658 4.90237 8.68342 5.29289 8.29289Z"
            fill="currentColor"
        />
    </svg>
)

function SizeRow({
    label,
    quantity,
    outOfStock,
    onChange,
}: {
    label: string
    quantity: number
    outOfStock: boolean
    onChange: (qty: number) => void
}) {
    return (
        <div className={`flex items-center justify-between gap-2 border-b py-3 pr-4 pl-4 last:border-b-0 ${HAIRLINE}`}>
            <span className={"text-base font-bold " + (outOfStock ? "text-[var(--sprd-neutral-500)]" : "text-black")}>
                {label}
            </span>
            <div className="flex items-center gap-4">
                {outOfStock && <span className={`text-sm ${RED}`}>Out of stock</span>}
                <div className={outOfStock ? "pointer-events-none opacity-60" : ""}>
                    <QuantitySelector
                        quantity={quantity}
                        onChange={onChange}
                        min={0}
                        max={outOfStock ? 0 : undefined}
                        inputClassName="text-base"
                        labels={{
                            input: `${label} quantity`,
                            decrease: `Decrease ${label} quantity`,
                            increase: `Increase ${label} quantity`,
                        }}
                    />
                </div>
            </div>
        </div>
    )
}

export function DeliveryStrip({
    extraDays,
    usDelivery,
}: {
    extraDays: number
    usDelivery?: MobileSizeSheetProps["usDelivery"]
}) {
    return (
        <div className="flex w-full items-center justify-center gap-1 bg-[var(--sprd-neutral-200)] text-xs shadow-[0_-4px_8px_0px_rgba(37,33,31,0.09)]">
            <TruckAltIcon />
            <span className="font-bold" suppressHydrationWarning>
                {deliveryDateRange(STANDARD.minDays, STANDARD.maxDays, extraDays)}
            </span>
            {usDelivery ? (
                // The rail's US keys: "{date} · Enter state" / "{date} to {state}".
                <span className="flex items-center gap-1">
                    {usDelivery.stateName ? <span>to</span> : <span className="mx-1.5">·</span>}
                    <button
                        type="button"
                        onClick={usDelivery.onOpen}
                        // Taller hit area for a thumb without growing the 24px strip.
                        className="-my-2 cursor-pointer py-2 underline underline-offset-2"
                    >
                        {usDelivery.stateName ?? "Enter state"}
                    </button>
                </span>
            ) : (
                <span>or faster</span>
            )}
        </div>
    )
}

function PricingOverview(props: MobileSizeSheetProps) {
    const { totalSelected, unitPrice, discountPercent, nextTier, addingToBasket } = props
    const discounted = discountPercent > 0
    const unitNow = unitPrice * (1 - discountPercent)
    const totalOrigin = unitPrice * totalSelected
    const totalNow = totalOrigin * (1 - discountPercent)
    const enabled = totalSelected > 0 && !addingToBasket
    return (
        <div className="flex flex-col gap-2.5 px-4 pt-4 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-[0_-4px_8px_0_rgba(37,33,31,0.05)]">
            <div className={`flex items-center justify-between gap-4 border-b ${HAIRLINE}`}>
                <div className="shrink pb-2">
                    <p className="text-xs">
                        Product price:{" "}
                        {discounted ? (
                            <>
                                <span className={`pr-1 ${RED}`}>{price(unitNow)}</span>
                                <span className={`${MUTED} line-through`}>{price(unitPrice)}</span>
                            </>
                        ) : (
                            price(unitPrice)
                        )}
                    </p>
                    {/* create-omat's en-GB copy, verbatim — "-%10" included. */}
                    {discounted ? (
                        <p className={`text-xs ${RED}`}>
                            +{totalSelected} articles, -%{Math.round(discountPercent * 100)} off
                        </p>
                    ) : nextTier ? (
                        <p className={`text-xs ${RED}`}>
                            From {nextTier.from} products - {nextTier.percentage}% discount
                        </p>
                    ) : null}
                </div>
                {/* No price breakdown on mobile in the proto yet — the link is
                    here for the layout, like the Size Guide one. */}
                <button
                    type="button"
                    className="shrink-0 cursor-pointer pb-2 text-right text-xs underline underline-offset-4"
                >
                    Price details
                    <ChevronRight />
                </button>
            </div>
            <div className="flex items-center justify-between gap-4">
                <div className="shrink">
                    {discounted && totalSelected > 0 ? (
                        <>
                            <span className={`pr-1 text-lg font-bold ${RED}`}>{price(totalNow)}</span>
                            <span className={`text-xs ${MUTED} line-through`}>{price(totalOrigin)}</span>
                        </>
                    ) : (
                        <span className="text-lg font-bold">{price(totalNow)}</span>
                    )}
                    <p className={`text-xs ${MUTED}`}>
                        incl. VAT excl. <span className="underline">shipping</span>
                    </p>
                </div>
                <button
                    type="button"
                    aria-disabled={!enabled}
                    onClick={() => enabled && props.onAddToBasket()}
                    className="inline-flex min-h-12 shrink-0 cursor-pointer items-center justify-center bg-black px-6 py-3 text-sm font-semibold text-white hover:bg-neutral-900 aria-disabled:pointer-events-none aria-disabled:opacity-50"
                >
                    {addingToBasket ? "Adding…" : "Add to basket"}
                </button>
            </div>
        </div>
    )
}

export default function MobileSizeSheet(props: MobileSizeSheetProps) {
    const { open, onOpenChange, sizes, quantities, outOfStock, onQuantityChange, fitHint } = props
    return (
        <MobileDrawer
            open={open}
            onOpenChange={onOpenChange}
            title="Select size and quantity"
            container={props.container}
            heightClassName="h-full max-h-[calc(100%-32px)]"
        >
            <div className={`flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3 ${HAIRLINE}`}>
                <p className="shrink text-sm text-black">
                    Customer feedback <span className="font-bold capitalize">{fitHint}</span>
                </p>
                <button
                    type="button"
                    className="shrink-0 cursor-pointer text-right text-sm text-black underline underline-offset-4"
                >
                    Size Guide
                </button>
            </div>
            <div
                className={
                    "flex-1 overflow-y-auto " + (props.addingToBasket ? "pointer-events-none opacity-50" : "")
                }
            >
                {sizes.map(label => (
                    <SizeRow
                        key={label}
                        label={label}
                        quantity={quantities[label] ?? 0}
                        outOfStock={outOfStock.includes(label)}
                        onChange={qty => onQuantityChange(label, qty)}
                    />
                ))}
            </div>
            <div className="mt-auto flex shrink-0 flex-col">
                <DeliveryStrip extraDays={props.deliveryExtraDays ?? 0} usDelivery={props.usDelivery} />
                <PricingOverview {...props} />
            </div>
        </MobileDrawer>
    )
}
