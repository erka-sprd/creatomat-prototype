"use client"

/**
 * The page inside the US-delivery handoff's phone: the designer's real size
 * sheet with the real "Delivery within the US" sheet open over it, on an
 * iPhone 12 mini (PhoneFrame). Only ever shown in the handoff's narrow iframe,
 * so the sheets' modal behaviour (scroll lock, focus) stays in here.
 *
 * `scene`: "enter-state" — the size sheet alone, its strip asking for the
 * state; "dialog" — the delivery sheet opened from it, a state chosen, Done
 * awake.
 *
 * Faked: what is behind the sheets (the product on the canvas grey, no header
 * or dock — the overlay covers them), and the opening itself: the sheets are
 * simply open, nothing is tapped.
 */

import { useEffect, useMemo, useState } from "react"
import { buildOutOfStockMap, getProductType, type StaticProduct } from "product-catalog-client"

import { PhoneFrame } from "@/components/handoff/phone-frame"
import MobileSizeSheet from "@/components/mobile/mobile-size-sheet"
import UsDeliveryDialog from "@/components/us-delivery/us-delivery-dialog"
import { loadCatalog } from "@/lib/catalog"
import { PHONE_VIEWPORT_H } from "@/lib/handoff-phone"
import { getUsStateName, stateExtraDays } from "@/lib/us-states"
import { nextVolumeDiscountTier, volumeDiscountPercentage } from "@/lib/volume-discount"

const PRODUCT_ID = "812" // Men's Premium Organic T-Shirt — the designer's default
// The far state the "dialog" scene has just chosen: its dates visibly move.
const CHOSEN_STATE = "AK"
// Lets the size sheet settle before the second sheet rises over it.
const DIALOG_DELAY_MS = 900

const noop = () => {}

export default function UsStateMobileFrame({ scene }: { scene: string }) {
  const [products, setProducts] = useState<StaticProduct[]>([])
  useEffect(() => {
    // A document should degrade, not break: the sheet just stays empty.
    loadCatalog()
      .then(c => setProducts(c.products))
      .catch(() => {})
  }, [])
  const product = useMemo(() => getProductType(products, PRODUCT_ID), [products])
  const appearance = product?.appearances[0]
  const sizes = useMemo(() => (product?.sizes ?? []).map(s => s.name), [product])
  const outOfStock = useMemo(
    () =>
      product && appearance
        ? (buildOutOfStockMap(product.id, product.appearances, product.sizes)[appearance.id] ?? [])
        : [],
    [product, appearance]
  )

  const withDialog = scene === "dialog"
  // The state the page knew when the dialog opened (none), and the one chosen in it.
  const [state, setState] = useState<string | undefined>(undefined)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [page, setPage] = useState<HTMLDivElement | null>(null)
  // The script starts only once the sheets are mounted (catalogue loaded, page
  // measured), and the state is chosen only after the dialog is open. Timed
  // from page load instead, a slow catalogue let the dialog open with the
  // state already set — nothing had "changed", and Done stayed asleep.
  const ready = !!page && !!product
  useEffect(() => {
    if (!withDialog || !ready) return
    const open = window.setTimeout(() => setDialogOpen(true), DIALOG_DELAY_MS)
    return () => window.clearTimeout(open)
  }, [withDialog, ready])
  useEffect(() => {
    if (!dialogOpen) return
    const choose = window.setTimeout(() => setState(CHOSEN_STATE), DIALOG_DELAY_MS)
    return () => window.clearTimeout(choose)
  }, [dialogOpen])

  const unitPrice = product?.price ?? 0

  return (
    <div className="flex justify-center bg-white py-3">
      <PhoneFrame on>
        <div
          ref={setPage}
          className="relative overflow-hidden bg-[#F4F4F4]"
          style={{ height: PHONE_VIEWPORT_H }}
        >
          {appearance && (
            <img
              src={appearance.views[0]?.image ?? appearance.image}
              alt=""
              className="absolute inset-x-0 top-1/2 mx-auto w-[86%] -translate-y-1/2"
            />
          )}
          {page && product && (
            <>
              <MobileSizeSheet
                open
                onOpenChange={noop}
                container={page}
                sizes={sizes}
                quantities={{}}
                outOfStock={outOfStock}
                onQuantityChange={noop}
                totalSelected={0}
                unitPrice={unitPrice}
                discountPercent={volumeDiscountPercentage(0, PRODUCT_ID) / 100}
                nextTier={nextVolumeDiscountTier(0, PRODUCT_ID)}
                fitHint={product.details?.sizeFitHint}
                deliveryExtraDays={stateExtraDays(state)}
                usDelivery={{ stateName: getUsStateName(state), onOpen: noop }}
                addingToBasket={false}
                onAddToBasket={noop}
              />
              <UsDeliveryDialog
                open={dialogOpen}
                onOpenChange={noop}
                mobile
                mobileContainer={page}
                shippingState={state}
                onShippingStateChange={setState}
                initialQuantity={1}
                unitPrice={unitPrice}
              />
            </>
          )}
        </div>
      </PhoneFrame>
    </div>
  )
}
