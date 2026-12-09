"use client"

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react"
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
// While a page "loads", six skeleton cards pulse under the grid as in
// create-omat; the designs are local, so a short pause stands in for the fetch.

const PAGE_SIZE = 30
const LOADING_SKELETON_COUNT = 6
const SIMULATED_FETCH_MS = 600

type DesignGridProps = {
    designs: PanelDesign[]
    onPick: (design: PanelDesign) => void
    onDragStart?: (e: DragEvent, design: PanelDesign) => void
}

export function DesignGrid({ designs, onPick, onDragStart }: DesignGridProps) {
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
    const [isFetchingNextPage, setIsFetchingNextPage] = useState(false)
    const fetchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

    const cancelFetch = () => {
        if (fetchTimer.current) clearTimeout(fetchTimer.current)
        fetchTimer.current = null
        setIsFetchingNextPage(false)
    }

    // A new list (search, topic) starts over at the first page.
    useEffect(() => {
        cancelFetch()
        setVisibleCount(PAGE_SIZE)
    }, [designs])
    useEffect(() => () => cancelFetch(), [])

    const hasNextPage = visibleCount < designs.length
    const fetchNextPage = useCallback(() => {
        setIsFetchingNextPage(true)
        fetchTimer.current = setTimeout(() => {
            fetchTimer.current = null
            setVisibleCount(count => count + PAGE_SIZE)
            setIsFetchingNextPage(false)
        }, SIMULATED_FETCH_MS)
    }, [])
    const { sentinelRef } = useInfiniteScroll({ hasNextPage, isFetchingNextPage, fetchNextPage })

    if (designs.length === 0) return null
    return (
        <div className="grid grid-cols-3 gap-2">
            {designs.slice(0, visibleCount).map(design => (
                <DesignCard key={design.src} design={design} onPick={onPick} onDragStart={onDragStart} />
            ))}
            {isFetchingNextPage && <DesignCardSkeleton count={LOADING_SKELETON_COUNT} />}
            {hasNextPage && <div ref={sentinelRef} className="col-span-3 h-10" aria-hidden="true" />}
        </div>
    )
}

// create-omat's DesignCardSkeleton: a pulsing grey square per card.
function DesignCardSkeleton({ count }: { count: number }) {
    return (
        <>
            {Array.from({ length: count }, (_, index) => (
                <div key={index} className="animate-pulse">
                    <div className="aspect-square w-full rounded-lg bg-gray-200" />
                </div>
            ))}
        </>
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
