import { useEffect, useState } from "react"

// create-omat's useInfiniteScroll: a sentinel under a list asks for the next
// page once it comes within `rootMargin` of the viewport, so the next page is
// in place before the user reaches the end.

type UseInfiniteScrollOptions = {
    hasNextPage: boolean
    fetchNextPage: () => void
    rootMargin?: string
}

export const useInfiniteScroll = ({
    hasNextPage,
    fetchNextPage,
    rootMargin = "400px",
}: UseInfiniteScrollOptions) => {
    const [node, setNode] = useState<HTMLDivElement | null>(null)

    useEffect(() => {
        if (!node || !hasNextPage) return
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) fetchNextPage()
            },
            { rootMargin }
        )
        observer.observe(node)
        return () => observer.disconnect()
    }, [node, hasNextPage, fetchNextPage, rootMargin])

    return { sentinelRef: setNode }
}
