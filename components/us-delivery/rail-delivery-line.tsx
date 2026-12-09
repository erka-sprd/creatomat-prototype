"use client"

// The rail's delivery estimate, under "Add to basket": truck, date window and
// what follows it. One implementation for the designer and the handoff.
//
// Default store: "{date} or faster". The /us store follows create-omat's US
// keys (feat/DEV-236082-us-delivery-state): "{date} · <link>Enter state</link>"
// until a state is known, then "{date} to <link>{state}</link>" — the link
// opens "Delivery within the US" either way.

type RailDeliveryLineProps = {
    /** The formatted delivery window, e.g. "Dec. 14-16". */
    dateWindow: string
    /** Set on the /us store. */
    us?: { stateName: string | undefined; onOpen: () => void }
    /** Default store: "faster" opens the delivery dialog. */
    onFaster?: () => void
}

export default function RailDeliveryLine({ dateWindow, us, onFaster }: RailDeliveryLineProps) {
    return (
        <span className="flex items-center gap-1.5 text-[14px] text-black py-0.5 rounded-xs text-left px-0 font-medium">
            <RailTruckIcon />
            {/* Server and browser can straddle midnight in different zones, so
                the rendered date is allowed to differ from the SSR one rather
                than warning about it. */}
            {us ? (
                <span className="min-w-0">
                    <span suppressHydrationWarning>
                        {dateWindow}
                        {us.stateName ? " to " : " · "}
                    </span>
                    <button
                        type="button"
                        onClick={us.onOpen}
                        className="cursor-pointer text-[14px] font-medium text-black underline"
                    >
                        {us.stateName ?? "Enter state"}
                    </button>
                </span>
            ) : (
                <>
                    <span suppressHydrationWarning>{dateWindow} or</span>
                    {/* Opens "Delivery Information", as create-omat's link does. */}
                    <button
                        type="button"
                        onClick={onFaster}
                        className="cursor-pointer text-[14px] text-black font-regular underline px-0 py-0"
                    >
                        faster
                    </button>
                </>
            )}
        </span>
    )
}

/** The rail's 20px truck — also drawn by the handoff's thumbnail. */
export function RailTruckIcon() {
    return (
            <svg width="20" height="20" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M8.66602 2.66699C9.00787 2.66699 9.28957 2.92435 9.32812 3.25586L9.33301 3.33398H12C12.2048 3.33408 12.3961 3.42801 12.5215 3.58594L12.5713 3.65723L14.5713 6.99023L14.5957 7.03516L14.624 7.10059L14.6504 7.18848L14.6631 7.2666L14.666 7.33398V11.334C14.6659 11.6757 14.4086 11.9576 14.0771 11.9961L14 12H13.2168C12.9421 12.7766 12.2036 13.334 11.333 13.334C10.4624 13.334 9.72391 12.7766 9.44922 12H6.5498C6.27509 12.7765 5.53662 13.334 4.66602 13.334C3.79548 13.3338 3.05685 12.7765 2.78223 12H2C1.65811 12 1.3764 11.7427 1.33789 11.4111L1.33301 11.334V4C1.33318 3.29739 1.87682 2.722 2.56641 2.6709L2.66602 2.66699H8.66602ZM4.66602 10.667C4.30015 10.6672 4.00252 10.9621 3.99902 11.3271L4 11.334C4 11.3356 3.99904 11.3372 3.99902 11.3389C4.00182 11.7046 4.29971 12.0008 4.66602 12.001C5.0341 12.001 5.33283 11.702 5.33301 11.334C5.33301 10.9658 5.03421 10.667 4.66602 10.667ZM11.333 10.667C10.9648 10.667 10.666 10.9658 10.666 11.334C10.6662 11.702 10.9649 12.001 11.333 12.001C11.7011 12.001 11.9998 11.702 12 11.334C12 10.9658 11.7012 10.667 11.333 10.667ZM9.33301 10.667H9.44922C9.72399 9.89059 10.4625 9.33398 11.333 9.33398C12.2035 9.33398 12.942 9.89059 13.2168 10.667H13.333V8H9.33301V10.667ZM2.66602 10.667H2.78223C3.05693 9.89064 3.79559 9.33412 4.66602 9.33398C5.53651 9.33398 6.275 9.89065 6.5498 10.667H8V4H2.66602V10.667ZM9.33301 6.66699H12.8223L11.6221 4.66699H9.33301V6.66699Z" fill="#000000"/>
            </svg>
    )
}
