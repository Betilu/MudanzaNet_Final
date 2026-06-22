import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Loader2, Search } from 'lucide-react'
import api from '../api/client'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { filterOptions, optionLabel } from '../utils/autocomplete'
import { parsePagedResponse } from '../utils/paging'
import { cn } from '../lib/cn'

/**
 * Campo de búsqueda con sugerencias al escribir (local o remoto).
 * `onChange` recibe el texto; `onSelect` al elegir una fila del listado.
 */
export default function SearchInput({
  value,
  onChange,
  onSelect,
  fetchUrl,
  fetchParams,
  options,
  getOptionLabel,
  labelKey = 'nombre',
  valueKey = 'id',
  minChars = 1,
  placeholder = 'Buscar…',
  className,
  id,
  'aria-label': ariaLabel,
  emptyMessage = 'Sin coincidencias',
}) {
  const inputId = useId()
  const listId = `${inputId}-suggestions`
  const wrapRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [remote, setRemote] = useState([])
  const [loading, setLoading] = useState(false)
  const [activeIdx, setActiveIdx] = useState(-1)
  const debounced = useDebouncedValue(value, 280)

  const labelOpts = useMemo(() => ({ labelKey, getOptionLabel }), [labelKey, getOptionLabel])
  const getLabel = useCallback((opt) => optionLabel(opt, labelOpts), [labelOpts])

  useEffect(() => {
    if (!fetchUrl) return undefined
    if (debounced.trim().length < minChars) {
      setRemote([])
      setLoading(false)
      return undefined
    }
    let cancelled = false
    setLoading(true)
    api
      .get(fetchUrl, { params: { search: debounced.trim(), page_size: 12, ...(fetchParams || {}) } })
      .then(({ data }) => {
        if (cancelled) return
        const { results } = parsePagedResponse(data)
        setRemote(Array.isArray(results) && results.length ? results : Array.isArray(data) ? data : [])
      })
      .catch(() => {
        if (!cancelled) setRemote([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [fetchUrl, fetchParams, debounced, minChars])

  const suggestions = useMemo(() => {
    if (fetchUrl) {
      if (debounced.trim().length < minChars) return []
      return remote
    }
    if (!options?.length) return []
    if (value.trim().length < minChars) return filterOptions(options, '', { ...labelOpts, limit: 12 })
    return filterOptions(options, value, { ...labelOpts, limit: 12 })
  }, [fetchUrl, remote, options, value, debounced, minChars, labelOpts])

  const showList =
    open && (loading || suggestions.length > 0 || value.trim().length >= minChars)

  const pick = (opt) => {
    const lbl = getLabel(opt)
    onChange(lbl)
    onSelect?.(opt)
    setOpen(false)
    setActiveIdx(-1)
  }

  useEffect(() => {
    const fn = (e) => {
      if (!wrapRef.current?.contains(e.target)) {
        setOpen(false)
        setActiveIdx(-1)
      }
    }
    document.addEventListener('mousedown', fn)
    return () => document.removeEventListener('mousedown', fn)
  }, [])

  const onKeyDown = (e) => {
    if (!showList && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true)
      return
    }
    if (e.key === 'Escape') {
      setOpen(false)
      setActiveIdx(-1)
      return
    }
    if (!showList || !suggestions.length) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIdx((i) => Math.min(i + 1, suggestions.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIdx((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && activeIdx >= 0) {
      e.preventDefault()
      pick(suggestions[activeIdx])
    }
  }

  return (
    <div ref={wrapRef} className={cn('relative min-w-[14rem]', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        id={id}
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-label={ariaLabel}
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
          setActiveIdx(-1)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="input-search-toolbar w-full pl-9 pr-9"
      />
      {loading && (
        <Loader2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />
      )}

      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-50 mt-1 max-h-60 w-full min-w-[16rem] overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-soft-lg"
        >
          {loading && suggestions.length === 0 && (
            <li className="px-3 py-2 text-sm text-slate-500">Buscando…</li>
          )}
          {!loading && suggestions.length === 0 && value.trim().length >= minChars && (
            <li className="px-3 py-2 text-sm text-slate-500">{emptyMessage}</li>
          )}
          {suggestions.map((opt, idx) => (
            <li key={String(opt[valueKey] ?? idx)} role="option" aria-selected={idx === activeIdx}>
              <button
                type="button"
                className={cn(
                  'w-full px-3 py-2 text-left text-sm text-slate-800 hover:bg-primary-50',
                  idx === activeIdx && 'bg-primary-50 text-primary-900',
                )}
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(opt)}
              >
                {getLabel(opt)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
