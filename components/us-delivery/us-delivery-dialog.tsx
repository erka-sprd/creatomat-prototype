"use client"

import { useState } from "react"

import { KitButton } from "@/components/kit-button"
import MobileDrawer from "@/components/mobile/mobile-drawer"
import QuantitySelector from "@/components/quantity-selector"
import { ScopedDialog, ScopedDialogClose, ScopedDialogTitle } from "@/components/ui/scoped-dialog"
import StateSearch from "@/components/us-delivery/state-search"
import { FREE_SHIPPING_THRESHOLD, SHIPPING_OPTIONS, deliveryDateRange } from "@/lib/shipping"
import { US_DELIVERY_TITLE, stateExtraDays } from "@/lib/us-states"

// The /us store's delivery dialog — replica of create-omat's
// ShippingAndDeliveryDialog + ShippingCalculator on a US locale
// (feat/DEV-236082-us-delivery-state):
//   - titled "Delivery within the US"; no country picker, the US is implied
//   - "State" search on top, then "Number of items", then the options table
//   - the table re-quotes for the chosen state (far states and territories
//     take longer — stateExtraDays) and the quantity (free standard shipping
//     from the threshold)
//   - the tracking / import-fees hint closes it on every screen size
// Desktop: a centred modal in the designer frame. Phone: the kit bottom sheet.

const TITLE = US_DELIVERY_TITLE
const MAX_QUANTITY = 999

export type UsDeliveryDialogProps = {
    open: boolean
    onOpenChange: (open: boolean) => void
    mobile: boolean
    /** Desktop modal scope — the designer frame. */
    container?: HTMLElement | null
    /** Phone sheet scope — the canvas section. */
    mobileContainer?: HTMLElement | null
    shippingState: string | undefined
    onShippingStateChange: (code: string | undefined) => void
    /** Items in the order the dialog was opened from (starts the calculator at ≥ 1). */
    initialQuantity: number
    /** One item's price, so the quantity can cross the free-shipping threshold. */
    unitPrice: number
}

export const SHIPPING_HINT =
    "Tracking number provided. Import taxes, customs duties and fees may apply upon delivery."

const formatPrice = (n: number) => `${n.toFixed(2).replace(".", ",")} €`

const OPTION_COLOR: Record<string, string> = {
    standard: "text-neutral-700",
    premium: "text-[#2b6cd6]",
    express: "text-[#007D38]",
}

/** The options and their dates, pushed out by `extraDays` — shared with the default store's dialog. */
export function OptionsTable({
    extraDays: extra,
    orderValue,
    mobile,
}: {
    extraDays: number
    orderValue: number
    mobile: boolean
}) {
    return (
        <table className="w-full border border-neutral-200">
            {!mobile && (
                <thead>
                    <tr className="font-display bg-neutral-100 text-left text-base font-medium *:py-2">
                        <th colSpan={2} className="px-4">
                            Delivery details
                        </th>
                    </tr>
                </thead>
            )}
            <tbody>
                {SHIPPING_OPTIONS.map((option, index) => {
                    const last = index === SHIPPING_OPTIONS.length - 1
                    const free = option.id === "standard" && orderValue >= FREE_SHIPPING_THRESHOLD
                    return (
                        <tr key={option.id} className="text-left text-sm *:pt-4">
                            <td className={"pl-4 font-medium " + OPTION_COLOR[option.id]}>
                                {option.label}
                                <p className="font-bold text-black">{free ? "Free" : formatPrice(option.price)}</p>
                                <div className="mt-4">{!last && <div className="h-px bg-neutral-200" />}</div>
                            </td>
                            <td className="pr-4 pt-7! text-right">
                                <span suppressHydrationWarning>
                                    {deliveryDateRange(option.minDays, option.maxDays, extra)}
                                </span>
                                <div className="mt-6">{!last && <div className="h-px bg-neutral-200" />}</div>
                            </td>
                        </tr>
                    )
                })}
            </tbody>
        </table>
    )
}

function Calculator({
    quantity,
    setQuantity,
    ...props
}: UsDeliveryDialogProps & { quantity: number; setQuantity: (q: number) => void }) {
    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-1">
                <span className="text-sm font-semibold">State</span>
                <StateSearch value={props.shippingState} onChange={props.onShippingStateChange} />
            </div>
            <div className="flex flex-col gap-1">
                <span className="text-sm font-semibold">Number of items</span>
                <QuantitySelector quantity={quantity} onChange={setQuantity} min={1} max={MAX_QUANTITY} />
            </div>
            <OptionsTable
                extraDays={stateExtraDays(props.shippingState)}
                orderValue={quantity * props.unitPrice}
                mobile={props.mobile}
            />
            <p className="bg-neutral-100 p-4 text-sm">{SHIPPING_HINT}</p>
        </div>
    )
}

// Pinned footers follow the proto's existing ones. Phone: the filter drawer's
// (mobile-filter-drawer.tsx) — white bar, soft upward shadow over the scrolling
// body, full-width kit button. Desktop: the filter popover's hairline over its
// buttons (filter-dropdown.tsx), on this dialog's own 40px gutters, with the
// single action at the right as dialog footers place their primary one.
const LAYOUT = {
    mobile: {
        body: "min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-6",
        footer: "relative z-10 flex shrink-0 bg-white px-4 pt-4 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-[0_-4px_8px_0_#25211f0d]",
        button: "w-full",
    },
    desktop: {
        body: "min-h-0 flex-1 overflow-y-auto px-10 pt-4 pb-6",
        footer: "flex shrink-0 justify-end border-t border-neutral-200 px-10 py-6",
        button: "min-w-40",
    },
}

// Mounted fresh on every open (the sheet and the dialog unmount their content
// when closed), so the values it starts with are the ones the shopper opened
// on. Done stays disabled — the kit's half-transparent, inert state — until
// the state or the number of items differs from those: until then there is
// nothing to confirm, and the X / swipe / overlay still dismiss.
export function UsDeliveryBody(props: UsDeliveryDialogProps) {
    const startQuantity = Math.max(props.initialQuantity, 1)
    const [startState] = useState(props.shippingState)
    const [quantity, setQuantity] = useState(startQuantity)
    const changed = props.shippingState !== startState || quantity !== startQuantity
    const layout = LAYOUT[props.mobile ? "mobile" : "desktop"]
    return (
        <>
            <div className={layout.body}>
                <Calculator {...props} quantity={quantity} setQuantity={setQuantity} />
            </div>
            <UsDeliveryFooter mobile={props.mobile} changed={changed} onDone={() => props.onOpenChange(false)} />
        </>
    )
}

/** The pinned Done bar — exported for the handoff, which shows both states. */
export function UsDeliveryFooter({
    mobile,
    changed,
    onDone,
}: {
    mobile: boolean
    changed: boolean
    onDone: () => void
}) {
    const layout = LAYOUT[mobile ? "mobile" : "desktop"]
    return (
        <div className={layout.footer}>
            {/* Default kit size (m), as both filter footers use. */}
            <KitButton className={layout.button} disabled={!changed} onClick={onDone}>
                Done
            </KitButton>
        </div>
    )
}

export default function UsDeliveryDialog(props: UsDeliveryDialogProps) {
    const { open, onOpenChange, mobile } = props
    if (mobile) {
        return (
            <MobileDrawer open={open} onOpenChange={onOpenChange} title={TITLE} container={props.mobileContainer}>
                <UsDeliveryBody {...props} />
            </MobileDrawer>
        )
    }
    return (
        <ScopedDialog
            open={open}
            onOpenChange={onOpenChange}
            container={props.container}
            overlayClassName="rounded-[12px]"
            className="flex max-h-[90%] w-[768px] max-w-[90%] flex-col gap-0 overflow-hidden rounded-2xl bg-white p-0 shadow-xl"
        >
            <div className="flex items-start justify-between gap-4 p-[24px] pb-0">
                <ScopedDialogTitle className="font-display min-w-0 text-[18px] leading-tight font-[800] text-black">
                    {TITLE}
                </ScopedDialogTitle>
                <ScopedDialogClose
                    aria-label="Close"
                    className="shrink-0 cursor-pointer outline-none focus:outline-none focus-visible:outline-none"
                >
                    <img src="/icons/icon-close-x.svg" alt="" className="h-6 w-6" />
                </ScopedDialogClose>
            </div>
            <UsDeliveryBody {...props} />
        </ScopedDialog>
    )
}
