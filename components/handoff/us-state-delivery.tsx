"use client"

/**
 * /handoff/us-state-delivery — the US store quotes delivery for the shopper's
 * own state: the rail asks for it or names it, and "Delivery within the US"
 * is where it is chosen. Replicates create-omat's
 * feat/DEV-236082-us-delivery-state; the prototype runs it at /us.
 *
 * Every demo is the shipping component — RailDeliveryLine, UsDeliveryBody,
 * UsDeliveryFooter and the size sheet's DeliveryStrip — on the
 * dates lib/delivery.ts and lib/shipping.ts compute.
 *
 * Faked: the dates per state. Production asks shipping-service for the chosen
 * state; the prototype only pushes far states and territories out
 * (stateExtraDays in lib/us-states.ts). The dialog is shown as a plain panel
 * rather than a modal, so it can sit in the page.
 */

import { useEffect, useState } from "react"
import { buildTiles } from "product-catalog-client"

import {
  Brief,
  BriefCard,
  Demo,
  HandoffEnd,
  HandoffHeader,
  HandoffShell,
  Kicker,
  Section,
  SectionHead,
  WinTable,
  type NavItem,
} from "@/components/handoff/handoff-ui"
import { DeliveryStrip } from "@/components/mobile/mobile-size-sheet"
import RailDeliveryLine from "@/components/us-delivery/rail-delivery-line"
import { UsDeliveryBody, UsDeliveryFooter } from "@/components/us-delivery/us-delivery-dialog"
import { loadCatalog } from "@/lib/catalog"
import { formatDeliveryWindow } from "@/lib/delivery"
import { PHONE_FRAME_H, PHONE_FRAME_W, PHONE_SCREEN_W } from "@/lib/handoff-phone"
import { US_DELIVERY_TITLE, getUsStateName, stateExtraDays } from "@/lib/us-states"

const PROTOTYPE = "https://creatomat-prototype.vercel.app/us"
const REPO = "https://github.com/erka-sprd/creatomat-prototype"

const PRODUCT_ID = "812" // Men's Premium Organic T-Shirt — the designer's default
// A mainland state and a far one, whose dates land later.
const NEAR_STATE = "TX"
const FAR_STATE = "AK"

const NAV: NavItem[] = [
  { id: "brief", mark: "◆", label: "Problem & Hypotheses" },
  { id: "s1", mark: "1", label: "Delivery line" },
  { id: "s2", mark: "2", label: "Delivery dialog" },
  { id: "s3", mark: "3", label: "Done" },
  { id: "s4", mark: "4", label: "Phone" },
]

const noop = () => {}

/** The product's price from the catalogue; 0 until loaded or if the host is unreachable. */
function useUnitPrice(id: string) {
  const [price, setPrice] = useState(0)
  useEffect(() => {
    let live = true
    loadCatalog()
      .then(catalog => {
        const tile = buildTiles(catalog.products).allTiles.find(t => t.id === id)
        if (live && tile) setPrice(tile.priceValue)
      })
      // A document should degrade, not break.
      .catch(() => {})
    return () => {
      live = false
    }
  }, [id])
  return price
}

/* ------------------------------------------------------------------ demos */

/** One state, labelled underneath. */
function StateCell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3">
      {children}
      <span className="font-[family-name:var(--ho-mono)] text-[12px] text-[var(--ho-muted)]">
        {label}
      </span>
    </div>
  )
}

/** §1 — the rail's line for a state (or none). */
function RailLine({ state }: { state?: string }) {
  return (
    <div className="rounded-[12px] bg-neutral-100 px-6 py-4 whitespace-nowrap">
      <RailDeliveryLine
        dateWindow={formatDeliveryWindow(new Date(), stateExtraDays(state))}
        us={{ stateName: getUsStateName(state), onOpen: noop }}
      />
    </div>
  )
}

/**
 * §2 — the dialog's own content, live, in a plain panel. Done closes the real
 * dialog; here it remounts the body, which is what reopening does: the chosen
 * state becomes the one it opened on, and Done rests again.
 */
function LiveDialog() {
  const unitPrice = useUnitPrice(PRODUCT_ID)
  const [state, setState] = useState<string | undefined>(undefined)
  const [opened, setOpened] = useState(0)
  return (
    <div className="flex w-[768px] max-w-full flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
      <div className="p-[24px] pb-0">
        <span className="font-display text-[18px] leading-tight font-[800] text-black">
          {US_DELIVERY_TITLE}
        </span>
      </div>
      <UsDeliveryBody
        key={opened}
        open
        onOpenChange={() => setOpened(n => n + 1)}
        mobile={false}
        shippingState={state}
        onShippingStateChange={setState}
        initialQuantity={1}
        unitPrice={unitPrice}
      />
    </div>
  )
}

/* -------------------------------------------------------------------- page */

export default function UsStateDelivery() {
  return (
    <HandoffShell
      slug="us-state-delivery"
      items={NAV}
      links={[
        { label: "Prototype", href: PROTOTYPE },
        { label: "Repo", href: REPO },
      ]}
    >
      <HandoffHeader
        title="US delivery, by state"
        actions={[
          { label: "See prototype", href: PROTOTYPE, live: true },
          { label: "See repo", href: REPO, ghost: true },
        ]}
      />

      {/* ----------------------------------------------------------- brief */}
      <Section id="brief" first>
        <Brief>
          <BriefCard tone="problem" label="Problem">
            <ul>
              <li>
                &ldquo;When will it get to me?&rdquo; — US shoppers see one delivery date for the
                whole country, though an order to Alaska, Hawaii or a territory takes longer.
              </li>
              <li>
                They can&rsquo;t tell us where they are, so the date they plan around may not be
                theirs.
              </li>
            </ul>
          </BriefCard>
          <BriefCard tone="hypothesis" label="Hypothesis">
            We believe a delivery date quoted for the shopper&rsquo;s own state — detected where
            we can, asked for where we can&rsquo;t — is one they trust, so more US shoppers order
            and fewer are surprised by when it arrives.
          </BriefCard>
          <BriefCard tone="win" label="What win looks like">
            <WinTable
              rows={[
                {
                  win: "US shoppers trust the delivery date they see.",
                  signals: "Conversion rate on the US store",
                },
                {
                  win: "Shoppers tell us their state when we don't know it.",
                  signals: "How often “Enter state” leads to a chosen state",
                },
                {
                  win: "Fewer orders arrive later than the date we showed.",
                  signals: "Fewer delivery-date complaints from US customers",
                },
              ]}
            />
          </BriefCard>
          <BriefCard tone="result" label="Result">
            Will follow.
          </BriefCard>
        </Brief>
      </Section>

      {/* -------------------------------------------------------------- §1 */}
      <Section id="s1">
        <Kicker>§1 · Delivery line</Kicker>
        <SectionHead title="The delivery line asks for the state, then names it" />
        <p>
          On the US store &ldquo;or faster&rdquo; gives way to &ldquo;Enter state&rdquo;; once a
          state is detected or chosen the line names it and shows that state&rsquo;s dates, and
          the link opens the dialog either way
        </p>
        <Demo padding="px-3.5 py-[46px]" className="overflow-x-auto">
          <div className="flex flex-col items-center gap-8">
            <StateCell label="no state known">
              <RailLine />
            </StateCell>
            <StateCell label="state detected or chosen">
              <RailLine state={NEAR_STATE} />
            </StateCell>
            <StateCell label="a far state, later dates">
              <RailLine state={FAR_STATE} />
            </StateCell>
          </div>
        </Demo>
      </Section>

      {/* -------------------------------------------------------------- §2 */}
      <Section id="s2">
        <Kicker>§2 · Delivery dialog</Kicker>
        <SectionHead title={`“${US_DELIVERY_TITLE}” replaces the country picker`} />
        <p>
          State on top, number of items under it; the options re-quote at once for both, and the
          chosen state applies everywhere on the page right away
        </p>
        <Demo padding="px-3.5 py-[46px]" className="overflow-x-auto">
          <div className="flex justify-center">
            <LiveDialog />
          </div>
        </Demo>
      </Section>

      {/* -------------------------------------------------------------- §3 */}
      <Section id="s3">
        <Kicker>§3 · Done</Kicker>
        <SectionHead title="Done wakes up on a change" />
        <p>
          Pinned under the scrolling content, Done rests until the state or the number of items
          differs from what the dialog opened on; the X still closes it at any time
        </p>
        <Demo padding="px-3.5 py-[46px]" className="overflow-x-auto">
          <div className="flex justify-center gap-10">
            <StateCell label="nothing changed">
              <div className="w-[300px] bg-white">
                <UsDeliveryFooter mobile={false} changed={false} onDone={noop} />
              </div>
            </StateCell>
            <StateCell label="state or items changed">
              <div className="w-[300px] bg-white">
                <UsDeliveryFooter mobile={false} changed onDone={noop} />
              </div>
            </StateCell>
          </div>
        </Demo>
        {/* The phone's Done, on its own: full-width, under a soft shadow. */}
        <Demo padding="px-3.5 py-[46px]" className="overflow-x-auto">
          <div className="flex flex-col items-center gap-8">
            <StateCell label="phone · nothing changed">
              <div style={{ width: PHONE_SCREEN_W }}>
                <UsDeliveryFooter mobile changed={false} onDone={noop} />
              </div>
            </StateCell>
            <StateCell label="phone · state or items changed">
              <div style={{ width: PHONE_SCREEN_W }}>
                <UsDeliveryFooter mobile changed onDone={noop} />
              </div>
            </StateCell>
          </div>
        </Demo>
      </Section>

      {/* -------------------------------------------------------------- §4 */}
      <Section id="s4">
        <Kicker>§4 · Phone</Kicker>
        <SectionHead title="On the phone the size sheet's delivery strip does the asking" />
        <p>
          The strip above the price carries the same link and opens the dialog as a sheet over
          the size sheet; More Actions names the state the same way
        </p>
        <Demo padding="px-3.5 py-[46px]" className="overflow-x-auto">
          <div className="flex flex-col items-center gap-8">
            <StateCell label="no state known">
              <div style={{ width: PHONE_SCREEN_W }} className="text-black">
                <DeliveryStrip extraDays={0} usDelivery={{ stateName: undefined, onOpen: noop }} />
              </div>
            </StateCell>
            <StateCell label="state detected or chosen">
              <div style={{ width: PHONE_SCREEN_W }} className="text-black">
                <DeliveryStrip
                  extraDays={stateExtraDays(FAR_STATE)}
                  usDelivery={{ stateName: getUsStateName(FAR_STATE), onOpen: noop }}
                />
              </div>
            </StateCell>
          </div>
        </Demo>
        {/* The real sheets, in their own narrow page: the size sheet, then the
            delivery sheet rising over it and a state chosen. */}
        <Demo padding="px-3.5 py-[34px]" className="overflow-x-auto">
          <iframe
            src="/handoff-frame/us-state-delivery/dialog"
            title="Delivery within the US, over the size sheet, on a phone"
            className="mx-auto block border-0"
            style={{ width: PHONE_FRAME_W + 40, height: PHONE_FRAME_H + 24 }}
          />
        </Demo>
      </Section>

      <HandoffEnd />
    </HandoffShell>
  )
}
