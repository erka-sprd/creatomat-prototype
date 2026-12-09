import { useEffect, useState } from "react"

// create-omat's useInfiniteScroll: a sentinel under a list asks for the next
// page once it comes within `rootMargin` of the viewport, so the next page is
// in place before the user reaches the end.

type UseInfiniteScrollOptions = {
    hasNextPage: boolean
    isFetchingNextPage: boolean
    fetchNextPage: () => void
    rootMargin?: string
}

export const useInfiniteScroll = ({
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    rootMargin = "400px",
}: UseInfiniteScrollOptions) => {
    const [node, setNode] = useState<HTMLDivElement | null>(null)

    // Watching stops while a page loads and starts again after, so a sentinel
    // still in view once the page lands asks for the next one straight away.
    useEffect(() => {
        if (!node || !hasNextPage || isFetchingNextPage) return
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) fetchNextPage()
            },
            { rootMargin }
        )
        observer.observe(node)
        return () => observer.disconnect()
    }, [node, hasNextPage, isFetchingNextPage, fetchNextPage, rootMargin])

    return { sentinelRef: setNode }
}
