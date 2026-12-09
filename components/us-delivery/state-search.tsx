"use client"

import { useEffect, useId, useMemo, useState } from "react"

import { CloseIcon, SearchIcon } from "@/components/kit-icons"
import { US_STATES, getUsStateName, searchUsStates } from "@/lib/us-states"

// Replica of create-omat's StateSearch (feat/DEV-236082-us-delivery-state),
// which renders the kit's v2 ComboBox (downshift useCombobox):
//   - a search input, 1px neutral-700 border, p-2, black outline on focus
//   - an X that clears it while it holds text, and a search icon that submits
//   - suggestions in a bordered white list under it: name left, code right in
//     neutral-700, p-3 rows, neutral-100 on hover / keyboard highlight
//   - Enter with nothing highlighted takes the best match for the typed text
// The input shows the chosen state's name; clearing it un-sets the state.

type StateSearchProps = {
    value: string | undefined
    onChange: (code: string | undefined) => void
}

export default function StateSearch({ value, onChange }: StateSearchProps) {
    const listId = useId()
    const [text, setText] = useState(getUsStateName(value) ?? "")
    const [open, setOpen] = useState(false)
    const [highlighted, setHighlighted] = useState(-1)
    const suggestions = useMemo(() => searchUsStates(text), [text])
    const showList = open && suggestions.length > 0

    // The field follows the state when it changes from outside (create-omat
    // remounts its uncontrolled input for the same reason). Typing never
    // changes `value`, so this cannot fight the shopper's own text.
    useEffect(() => {
        setText(getUsStateName(value) ?? "")
    }, [value])

    // Also called with the raw text when Enter is pressed without a highlighted suggestion
    const choose = (raw: string) => {
        const match = US_STATES.find(({ name }) => name === raw) ?? searchUsStates(raw)[0]
        if (!match) return
        setText(match.name)
        setOpen(false)
        setHighlighted(-1)
        onChange(match.code)
    }

    const clear = () => {
        setText("")
        setOpen(false)
        setHighlighted(-1)
        onChange(undefined)
    }

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault()
            setOpen(true)
            const step = e.key === "ArrowDown" ? 1 : -1
            const count = suggestions.length
            if (count) setHighlighted(i => (i + step + count) % count)
        } else if (e.key === "Enter") {
            e.preventDefault()
            const picked = showList && highlighted >= 0 ? suggestions[highlighted] : undefined
            choose(picked ? picked.name : e.currentTarget.value)
        } else if (e.key === "Escape" && showList) {
            e.stopPropagation()
            setOpen(false)
        }
    }

    return (
        <div className="relative z-20 w-full">
            <form role="search" className="w-full" onSubmit={e => e.preventDefault()}>
                <label htmlFor={`${listId}-input`} className="sr-only">
                    Select state
                </label>
                <input
                    id={`${listId}-input`}
                    type="search"
                    inputMode="search"
                    autoComplete="off"
                    role="combobox"
                    aria-expanded={showList}
                    aria-controls={`${listId}-list`}
                    aria-activedescendant={
                        showList && highlighted >= 0 ? `${listId}-${highlighted}` : undefined
                    }
                    placeholder="Search state"
                    value={text}
                    onChange={e => {
                        setText(e.target.value)
                        setOpen(true)
                        setHighlighted(-1)
                    }}
                    onKeyDown={onKeyDown}
                    onBlur={() => setOpen(false)}
                    className="flex w-full appearance-none items-center gap-3 rounded-none border border-neutral-700 bg-white p-2 pr-16 text-base outline-none placeholder:text-neutral-700 focus-visible:border-black focus-visible:outline-1 focus-visible:outline-black focus-visible:outline-solid [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
                />
                {text && (
                    <button
                        type="button"
                        aria-label="Clear state"
                        onClick={clear}
                        className="absolute top-1/2 right-10 z-10 -translate-y-1/2 cursor-pointer border-none bg-transparent text-neutral-700 hover:text-black"
                    >
                        <CloseIcon className="size-5" />
                    </button>
                )}
                <button
                    type="button"
                    aria-label="Search"
                    onClick={() => choose(text)}
                    className="absolute top-1/2 right-2 z-10 -translate-y-1/2 cursor-pointer border-none bg-transparent"
                >
                    <SearchIcon className="size-5 text-neutral-700" />
                </button>
            </form>
            <ul
                id={`${listId}-list`}
                role="listbox"
                aria-label="States"
                className={"absolute w-full border border-neutral-700 bg-white " + (showList ? "" : "hidden")}
            >
                {showList &&
                    suggestions.map((state, index) => (
                        <li
                            key={state.code}
                            id={`${listId}-${index}`}
                            role="option"
                            aria-selected={index === highlighted}
                            // mousedown, not click: the input's blur would close
                            // the list before a click could land on it.
                            onMouseDown={e => {
                                e.preventDefault()
                                choose(state.name)
                            }}
                            onMouseEnter={() => setHighlighted(index)}
                            className={
                                "cursor-pointer p-3 hover:bg-neutral-100 " +
                                (index === highlighted ? "bg-neutral-100" : "")
                            }
                        >
                            <span className="flex justify-between gap-2">
                                {state.name}
                                <span className="text-neutral-700">{state.code}</span>
                            </span>
                        </li>
                    ))}
            </ul>
        </div>
    )
}
