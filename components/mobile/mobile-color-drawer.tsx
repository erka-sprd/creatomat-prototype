"use client"

import MobileDrawer from "@/components/mobile/mobile-drawer"
import SoldOutStrike from "@/components/sold-out-strike"

// Mobile product-color drawer — replica of create-omat's mobile appearance
// panel (DesignerActionHeader's ResponsiveDialog → AppearancePanelMobile →
// AppearanceGridBase → AppearanceItem), measured against the running app:
//   - sheet 32px short of the top (DRAWER_DEFAULT_HEIGHT), titled like the
//     header's pill
//   - the grid centred between two flex-1 spacers, max 500px wide, edge to
//     edge (the kit drawer body has no padding), 4 columns, 12px gaps — it
//     scrolls once the colours don't fit
//   - each colour a tile: the product's front view in that colour, square,
//     over its name (12px medium); 8px corners, 1px border, 6px/4px padding
//   - the chosen one framed black on the kit's neutral-100
//   - sold out: image at 60%, name in neutral-500, the kit-grey strike
// Picking a colour applies it and closes the sheet, as there.

export type MobileColorOption = {
    id: string
    name: string
    color: string
    /** The product's front view in this colour. */
    image: string
    /** Every size in this colour is gone — not selectable, struck through. */
    soldOut?: boolean
}

type MobileColorDrawerProps = {
    open: boolean
    onOpenChange: (open: boolean) => void
    options: MobileColorOption[]
    activeIndex: number
    onSelect: (index: number) => void
}

// create-omat's images pulse on neutral-200 until loaded (data-loaded).
const markLoaded = (e: React.SyntheticEvent<HTMLImageElement>) => {
    e.currentTarget.dataset.loaded = "true"
}

function ColorTile({
    option,
    selected,
    onClick,
}: {
    option: MobileColorOption
    selected: boolean
    onClick: () => void
}) {
    const soldOut = option.soldOut === true
    // The name is the tooltip and the accessible name; a sold-out tile adds the
    // reason, since the dimming and the strike mean nothing to a screen reader.
    const label = soldOut ? `${option.name}, out of stock` : option.name
    return (
        <button
            type="button"
            disabled={soldOut}
            onClick={onClick}
            title={label}
            aria-label={label}
            className={
                "group relative flex w-full flex-col items-center gap-1.5 rounded-[8px] border px-1 py-1.5 text-[#171717] transition-colors duration-200 " +
                // A disabled button still matches :hover/:active, so without this
                // guard a sold-out tile kept the pointer and the highlight.
                (soldOut
                    ? "cursor-not-allowed "
                    : "cursor-pointer hover:bg-[var(--sprd-neutral-200)] active:bg-[var(--sprd-neutral-200)] ") +
                (selected ? "border-black bg-[var(--sprd-neutral-100)]" : "border-transparent")
            }
        >
            <img
                src={option.image}
                alt={option.name}
                width={50}
                height={50}
                draggable={false}
                data-loaded="false"
                onLoad={markLoaded}
                onError={markLoaded}
                className={
                    "aspect-square w-full object-contain data-[loaded=false]:animate-pulse data-[loaded=false]:bg-[var(--sprd-neutral-200)] " +
                    // Only the image fades, so the frame and the strike stay crisp.
                    (soldOut ? "opacity-60" : "")
                }
            />
            <div
                className={
                    "block text-center text-xs font-medium " +
                    (soldOut
                        ? "text-[var(--sprd-neutral-500)]"
                        : selected
                          ? "text-black"
                          : "")
                }
            >
                {option.name}
            </div>
            {soldOut && (
                <SoldOutStrike className="border-[color:var(--sprd-neutral-300)] text-[color:var(--sprd-neutral-400)]" />
            )}
        </button>
    )
}

export default function MobileColorDrawer({
    open,
    onOpenChange,
    options,
    activeIndex,
    onSelect,
}: MobileColorDrawerProps) {
    return (
        <MobileDrawer
            open={open}
            onOpenChange={onOpenChange}
            title="Color"
            heightClassName="h-full max-h-[calc(100%-32px)]"
        >
            <div className="flex h-full w-full flex-col items-center justify-between gap-4 pb-[env(safe-area-inset-bottom)]">
                <div className="flex-1" />
                <div className="max-w-[500px]">
                    <div role="listbox" aria-label="Color" className="grid w-full grid-cols-4 justify-center gap-3">
                        {options.map((option, index) => (
                            <ColorTile
                                key={option.id}
                                option={option}
                                selected={index === activeIndex}
                                onClick={() => {
                                    onSelect(index)
                                    onOpenChange(false)
                                }}
                            />
                        ))}
                    </div>
                </div>
                <div className="flex-1" />
            </div>
        </MobileDrawer>
    )
}
