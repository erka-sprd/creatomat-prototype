"use client"

import * as SelectPrimitive from "@radix-ui/react-select"
import { useRef, useState } from "react"

import { ChevronIcon } from "@/components/kit-icons"
import MobileDrawer from "@/components/mobile/mobile-drawer"
import QuantitySelector from "@/components/quantity-selector"
import { ScopedDialog, ScopedDialogClose, ScopedDialogTitle } from "@/components/ui/scoped-dialog"
import { OptionsTable, SHIPPING_HINT } from "@/components/us-delivery/us-delivery-dialog"
import {
    DEFAULT_SHIPPING_COUNTRY,
    SHIPPING_COUNTRIES,
    countryExtraDays,
} from "@/lib/shipping"

// The default store's delivery dialog, opened by the rail's "or faster" and
// More Actions' "See prices and more" — replica of create-omat's
// ShippingAndDeliveryDialog + ShippingCalculator:
//   - titled "Delivery Information"
//   - desktop: a grey "Delivery times may vary… Calculate now ›" banner that,
//     once clicked, gives way to "Select country" and "Number of items"
//   - the options table (headed "Delivery details" on desktop only)
//   - desktop only: the tracking / import-fees hint
// Phone: the kit bottom sheet holding just the table, as there.
// Country and quantity are the dialog's own: nothing outside it follows them.

const TITLE = "Delivery Information"
const MAX_QUANTITY = 999

type DeliveryInfoDialogProps = {
    open: boolean
    onOpenChange: (open: boolean) => void
    mobile: boolean
    /** Desktop modal scope — the designer frame. */
    container?: HTMLElement | null
    /** Phone sheet scope; null = page-level. */
    mobileContainer?: HTMLElement | null
    /** Items in the order the dialog was opened from (starts the calculator at ≥ 1). */
    initialQuantity: number
    /** One item's price, so the quantity can cross the free-shipping threshold. */
    unitPrice: number
}

/** Kit v2 Select: bold title above, bordered trigger with a turning chevron, list under it. */
function CountrySelect({ value, onChange }: { value: string; onChange: (code: string) => void }) {
    const [open, setOpen] = useState(false)
    // The kit portals the list into its own wrapper, so it stays inside the dialog.
    const wrapper = useRef<HTMLDivElement>(null)
    return (
        <div ref={wrapper} className="flex flex-col gap-0.5">
            <span className="block text-sm font-semibold">Select country</span>
            <SelectPrimitive.Root open={open} onOpenChange={setOpen} value={value} onValueChange={onChange}>
                <SelectPrimitive.Trigger
                    aria-label="Select country"
                    className={
                        "inline-flex w-full cursor-pointer items-center justify-between gap-3 border px-3 py-3.5 text-sm focus:outline-none " +
                        (open ? "border-black ring" : "border-neutral-700")
                    }
                >
                    <SelectPrimitive.Value />
                    <SelectPrimitive.Icon>
                        <ChevronIcon
                            className={"size-5 transition-[rotate] duration-500 " + (open ? "rotate-180" : "rotate-0")}
                        />
                    </SelectPrimitive.Icon>
                </SelectPrimitive.Trigger>
                <SelectPrimitive.Portal container={wrapper.current}>
                    <SelectPrimitive.Content position="popper" className="z-50">
                        <SelectPrimitive.Viewport
                            className={
                                "flex max-h-[min(320px,var(--radix-select-content-available-height))] w-fit min-w-[var(--radix-select-trigger-width)] flex-col gap-3 bg-white py-3 text-sm " +
                                (open ? "mt-px ring" : "")
                            }
                        >
                            {SHIPPING_COUNTRIES.map(country => (
                                <SelectPrimitive.Item
                                    key={country.code}
                                    value={country.code}
                                    className="cursor-pointer px-3 py-1 font-normal hover:bg-neutral-100 focus:outline-none data-[highlighted]:bg-neutral-100"
                                >
                                    <SelectPrimitive.ItemText>{country.name}</SelectPrimitive.ItemText>
                                </SelectPrimitive.Item>
                            ))}
                        </SelectPrimitive.Viewport>
                    </SelectPrimitive.Content>
                </SelectPrimitive.Portal>
            </SelectPrimitive.Root>
        </div>
    )
}

function CalculateNowBanner({ onClick }: { onClick: () => void }) {
    return (
        <div className="flex bg-neutral-100 p-4 text-sm">
            Delivery times may vary for larger or international orders.
            <button
                type="button"
                className="ml-0.5 flex shrink-0 cursor-pointer items-center gap-1"
                onClick={onClick}
            >
                <span className="underline">Calculate now</span>
                <ChevronIcon className="size-5 -rotate-90" />
            </button>
        </div>
    )
}

// Mounted fresh on every open (the sheet and the dialog unmount their content
// when closed), so the calculator starts folded and at the order's quantity.
function DeliveryInfoBody({ mobile, initialQuantity, unitPrice }: DeliveryInfoDialogProps) {
    const [showCalculator, setShowCalculator] = useState(false)
    const [country, setCountry] = useState(DEFAULT_SHIPPING_COUNTRY)
    const [quantity, setQuantity] = useState(Math.max(initialQuantity, 1))
    return (
        <div className="flex flex-col gap-6">
            {!mobile &&
                (showCalculator ? (
                    <>
                        <CountrySelect value={country} onChange={setCountry} />
                        <div className="flex flex-col gap-1">
                            <span className="text-sm font-semibold">Number of items</span>
                            <QuantitySelector
                                quantity={quantity}
                                onChange={setQuantity}
                                min={1}
                                max={MAX_QUANTITY}
                            />
                        </div>
                    </>
                ) : (
                    <CalculateNowBanner onClick={() => setShowCalculator(true)} />
                ))}
            <OptionsTable
                extraDays={countryExtraDays(country)}
                orderValue={quantity * unitPrice}
                mobile={mobile}
            />
            {!mobile && <p className="bg-neutral-100 p-4 text-sm">{SHIPPING_HINT}</p>}
        </div>
    )
}

export default function DeliveryInfoDialog(props: DeliveryInfoDialogProps) {
    const { open, onOpenChange, mobile } = props
    if (mobile) {
        return (
            <MobileDrawer open={open} onOpenChange={onOpenChange} title={TITLE} container={props.mobileContainer}>
                <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-10">
                    <DeliveryInfoBody {...props} />
                </div>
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
            <div className="min-h-0 flex-1 overflow-y-auto px-10 pt-4 pb-10">
                <DeliveryInfoBody {...props} />
            </div>
        </ScopedDialog>
    )
}
