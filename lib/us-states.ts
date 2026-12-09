// US states for the /us storefront's "Enter state" delivery quote.
//
// Copied from create-omat's feat/DEV-236082-us-delivery-state branch
// (src/lib/UsStates.ts): the same list — the codes shipping-service accepts as
// `receiverStateCode`, territories and military addresses included — and the
// same fuzzy search, so typing behaves identically in both.

export type UsState = { code: string; name: string }

/** The delivery dialog's title — create-omat's shipping-calculator.title-us. */
export const US_DELIVERY_TITLE = "Delivery within the US"

export const US_STATES: UsState[] = [
    { code: "AL", name: "Alabama" },
    { code: "AK", name: "Alaska" },
    { code: "AS", name: "American Samoa" },
    { code: "AZ", name: "Arizona" },
    { code: "AR", name: "Arkansas" },
    { code: "AA", name: "Armed Forces Americas" },
    { code: "AE", name: "Armed Forces Europe" },
    { code: "AP", name: "Armed Forces Pacific" },
    { code: "CA", name: "California" },
    { code: "CO", name: "Colorado" },
    { code: "CT", name: "Connecticut" },
    { code: "DE", name: "Delaware" },
    { code: "DC", name: "District of Columbia" },
    { code: "FL", name: "Florida" },
    { code: "GA", name: "Georgia" },
    { code: "GU", name: "Guam" },
    { code: "HI", name: "Hawaii" },
    { code: "ID", name: "Idaho" },
    { code: "IL", name: "Illinois" },
    { code: "IN", name: "Indiana" },
    { code: "IA", name: "Iowa" },
    { code: "KS", name: "Kansas" },
    { code: "KY", name: "Kentucky" },
    { code: "LA", name: "Louisiana" },
    { code: "ME", name: "Maine" },
    { code: "MD", name: "Maryland" },
    { code: "MA", name: "Massachusetts" },
    { code: "MI", name: "Michigan" },
    { code: "MN", name: "Minnesota" },
    { code: "MS", name: "Mississippi" },
    { code: "MO", name: "Missouri" },
    { code: "MT", name: "Montana" },
    { code: "NE", name: "Nebraska" },
    { code: "NV", name: "Nevada" },
    { code: "NH", name: "New Hampshire" },
    { code: "NJ", name: "New Jersey" },
    { code: "NM", name: "New Mexico" },
    { code: "NY", name: "New York" },
    { code: "NC", name: "North Carolina" },
    { code: "ND", name: "North Dakota" },
    { code: "MP", name: "Northern Mariana Islands" },
    { code: "OH", name: "Ohio" },
    { code: "OK", name: "Oklahoma" },
    { code: "OR", name: "Oregon" },
    { code: "PA", name: "Pennsylvania" },
    { code: "PR", name: "Puerto Rico" },
    { code: "RI", name: "Rhode Island" },
    { code: "SC", name: "South Carolina" },
    { code: "SD", name: "South Dakota" },
    { code: "TN", name: "Tennessee" },
    { code: "TX", name: "Texas" },
    { code: "UT", name: "Utah" },
    { code: "VT", name: "Vermont" },
    { code: "VI", name: "Virgin Islands" },
    { code: "VA", name: "Virginia" },
    { code: "WA", name: "Washington" },
    { code: "WV", name: "West Virginia" },
    { code: "WI", name: "Wisconsin" },
    { code: "WY", name: "Wyoming" },
]

export const getUsStateName = (code: string | undefined) =>
    US_STATES.find(state => state.code === code)?.name

/** A known state code, upper-cased — or undefined for anything else. */
export function toUsStateCode(raw: string | null | undefined) {
    const code = raw?.trim().toUpperCase()
    return code && getUsStateName(code) ? code : undefined
}

// Extra transit days on top of the base quote. create-omat gets real dates per
// state from shipping-service; the proto only needs the shape: the far states,
// the territories and military mail visibly take longer than the mainland.
const FAR_STATES = new Set(["AK", "HI"])
const TERRITORIES = new Set(["AS", "GU", "MP", "PR", "VI"])
const MILITARY = new Set(["AA", "AE", "AP"])

export function stateExtraDays(code: string | undefined) {
    if (!code) return 0
    if (MILITARY.has(code)) return 7
    if (TERRITORIES.has(code)) return 5
    if (FAR_STATES.has(code)) return 3
    return 0
}

const MAX_SEARCH_RESULTS = 8
const MIN_SUBSEQUENCE_QUERY_LENGTH = 3
const MIN_TYPO_QUERY_LENGTH = 4

const normalize = (value: string) =>
    value
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9 ]/g, "")
        .trim()

// Edit distance that counts a swapped pair of letters as one edit ("calfiornia")
const editDistance = (a: string, b: string) => {
    const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)])
    for (let j = 1; j <= b.length; j++) rows[0][j] = j
    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1
            rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost)
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1)
            }
        }
    }
    return rows[a.length][b.length]
}

// Characters of the query appear in order in the name, e.g. "clfrn" in "california"
const isSubsequence = (query: string, name: string) => {
    let position = 0
    for (const char of name) if (char === query[position]) position++
    return position === query.length
}

// Lower is better, undefined means no match
const scoreState = (query: string, { code, name }: UsState) => {
    const normalizedName = normalize(name)
    if (query === code.toLowerCase()) return 0
    if (normalizedName.startsWith(query)) return 1
    if (normalizedName.split(" ").some(word => word.startsWith(query))) return 2
    // A single letter only matches where a name or word starts with it
    if (query.length < 2) return undefined
    if (normalizedName.includes(query)) return 3
    if (
        query.length >= MIN_SUBSEQUENCE_QUERY_LENGTH &&
        isSubsequence(query.replace(/ /g, ""), normalizedName.replace(/ /g, ""))
    ) {
        return 4
    }
    if (
        query.length >= MIN_TYPO_QUERY_LENGTH &&
        editDistance(query, normalizedName.slice(0, query.length)) <= 1
    ) {
        return 5
    }
    return undefined
}

// Fuzzy search by name or code: exact code first, then prefix, substring, skipped letters
// and one-typo matches. Ties keep the alphabetical order of US_STATES.
export function searchUsStates(rawQuery: string): UsState[] {
    const query = normalize(rawQuery)
    if (!query) return []
    return US_STATES.flatMap(state => {
        const score = scoreState(query, state)
        return score === undefined ? [] : [{ state, score }]
    })
        .sort((a, b) => a.score - b.score)
        .slice(0, MAX_SEARCH_RESULTS)
        .map(({ state }) => state)
}
