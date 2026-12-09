// Accounts with several brands (step 1.5a). Session.brands = the login first, then its brands.
// With ONE brand nothing brand-related is shown at all (multi = false).
import { useCallback, useMemo, useState } from 'react'
import { useSession } from './session'

const FILTER_KEY = 'painel_marca'

export function useBrands() {
  const { session } = useSession()
  const brands = useMemo(() => session?.brands || [], [session])
  const byKey = useMemo(() => Object.fromEntries(brands.map((b) => [b.key, b])), [brands])
  const multi = brands.length > 1

  // The chosen brand chip survives page changes and reloads; an unknown key = "Todas".
  const [stored, setStored] = useState(() => { try { return localStorage.getItem(FILTER_KEY) } catch { return null } })
  const filter = multi && stored && byKey[stored] ? stored : null
  const setFilter = useCallback((key) => {
    setStored(key)
    try { if (key) localStorage.setItem(FILTER_KEY, key); else localStorage.removeItem(FILTER_KEY) } catch { /* private mode */ }
  }, [])

  const visible = useCallback((items) => (filter ? items.filter((it) => it.brand === filter) : items), [filter])
  return { brands, byKey, multi, filter, setFilter, visible }
}

/** items → [{ brand, items }] in Session.brands order (unknown brand keys go last, together). */
export function groupByBrand(items, brands) {
  const order = new Map(brands.map((b, i) => [b.key, i]))
  const groups = new Map()
  for (const it of items) {
    if (!groups.has(it.brand)) groups.set(it.brand, [])
    groups.get(it.brand).push(it)
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (order.get(a) ?? 99) - (order.get(b) ?? 99))
    .map(([key, list]) => ({ brand: brands[order.get(key)] || null, items: list }))
}

// Old-style rows (one Notion page per story). A "stories of the day" row (it.stories) is already one row.
const isStory = (it) => it.kind === 'post' && !it.stories && !it.allDay && it.platforms.length === 1 && it.platforms[0] === 'ig_story'

/** Two or more timed story-only posts of the same list → one { kind: 'stories', items } row, placed at the first story. */
export function collapseStories(items) {
  const stories = items.filter(isStory)
  if (stories.length < 2) return items
  const out = []
  let placed = false
  for (const it of items) {
    if (!isStory(it)) out.push(it)
    else if (!placed) { out.push({ kind: 'stories', id: `stories-${it.id}`, items: stories }); placed = true }
  }
  return out
}
