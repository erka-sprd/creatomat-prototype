"use client"

import { useCallback, useEffect, useState, type DragEvent } from "react"
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll"
import type { PanelDesign } from "@/lib/graphics-library"
import { cn } from "@/lib/utils"

// create-omat's DesignGrid and DesignCard: three columns of bordered cards on
// the light grey, a light design on the dark one. A card drags onto the
// canvas as well as placing on click.
//
// Like create-omat, the grid shows designs a page of 30 at a time: a sentinel
// under the last card reveals the next page as it nears the viewport, and the
// card images load lazily. A new search starts again from the first page.

const PAGE_SIZE = 30

type DesignGridProps = {
    designs: PanelDesign[]
    onPick: (design: PanelDesign) => void
    onDragStart?: (e: DragEvent, design: PanelDesign) => void
}

export function DesignGrid({ designs, onPick, onDragStart }: DesignGridProps) {
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

    useEffect(() => setVisibleCount(PAGE_SIZE), [designs])

    const hasNextPage = visibleCount < designs.length
    const showNextPage = useCallback(() => setVisibleCount(count => count + PAGE_SIZE), [])
    const { sentinelRef } = useInfiniteScroll({ hasNextPage, fetchNextPage: showNextPage })

    if (designs.length === 0) return null
    return (
        <div className="grid grid-cols-3 gap-2">
            {designs.slice(0, visibleCount).map(design => (
                <DesignCard key={design.src} design={design} onPick={onPick} onDragStart={onDragStart} />
            ))}
            {/* Keyed by the page count: a new sentinel is observed afresh, so a page that
                still leaves it in view reveals the next one too (create-omat's isFetchingNextPage
                flip does this there). */}
            {hasNextPage && (
                <div key={visibleCount} ref={sentinelRef} className="col-span-3 h-10" aria-hidden="true" />
            )}
        </div>
    )
}

function DesignCard({
    design,
    onPick,
    onDragStart,
}: {
    design: PanelDesign
    onPick: (design: PanelDesign) => void
    onDragStart?: (e: DragEvent, design: PanelDesign) => void
}) {
    const isLight = Boolean(design.backgroundColor)
    return (
        <div
            onClick={() => onPick(design)}
            className={cn(
                "group cursor-pointer rounded-lg border p-3 transition-colors",
                isLight
                    ? "border-neutral-200 bg-neutral-900 hover:bg-black"
                    : "border-neutral-200 bg-neutral-100 hover:bg-neutral-200"
            )}
        >
            <div className="relative aspect-square w-full">
                <img
                    src={design.src}
                    alt={design.name}
                    loading="lazy"
                    draggable={!!onDragStart}
                    onDragStart={onDragStart ? e => onDragStart(e, design) : undefined}
                    className="absolute inset-0 size-full object-contain select-none"
                />
            </div>
        </div>
    )
}
