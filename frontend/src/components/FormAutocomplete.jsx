import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { ChevronDown, Loader2, X } from 'lucide-react'
import api from '../api/client'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { filterOptions, optionLabel } from '../utils/autocomplete'
import { parsePagedResponse } from '../utils/paging'
import { cn } from '../lib/cn'

export default function FormAutocomplete({
  label,
  name,
  value,
  onChange,
  options = [],
  fetchUrl,
  fetchParams,
  valueKey = 'id',
  labelKey = 'nombre',
  getOptionLabel,
  minChars = 1,
  placeholder = 'Escriba para buscar…',
  required,
  error,
  disabled,
  className,
  emptyMessage = 'Sin coincidencias',
  hint,
}) {
  const inputId = useId()
  const listId = `${inputId}-list`
  const wrapRef = useRef(null)
  const inputRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [remote, setRemote] = useState([])
  const [loading, setLoading] = useState(false)
  const [activeIdx, setActiveIdx] = useState(-1)
  const debouncedQuery = useDebouncedValue(query, 280)

  const labelOpts = useMemo(
    () => ({ labelKey, getOptionLabel }),
    [labelKey, getOptionLabel],
  )
  const getLabel = useCallback((opt) => optionLabel(opt, labelOpts), [labelOpts])

  const selected = useMemo(() => {
    const pool = [...options, ...remote]
    return pool.find((o) => String(o[valueKey]) === String(value))
  }, [options, remote, value, valueKey])

  useEffect(() => {
    if (open) return
    if (selected) setQuery(getLabel(selected))
    else if (!value) setQuery('')
  }, [value, selected, open, getLabel])

  useEffect(() => {
    if (!fetchUrl) return undefined
    if (debouncedQuery.trim().length < minChars) {
      setRemote([])
      setLoading(false)
      return undefined
    }
    let cancelled = false
    setLoading(true)
    api
      .get(fetchUrl, {
        params: { search: debouncedQuery.trim(), page_size: 15, ...(fetchParams || {}) },
      })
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
  }, [fetchUrl, fetchParams, debouncedQuery, minChars])

  const suggestions = useMemo(() => {
    if (fetchUrl) {
      if (debouncedQuery.trim().length < minChars) return []
      return remote
    }
    if (query.trim().length < minChars) return filterOptions(options, '', { ...labelOpts, limit: 20 })
    return filterOptions(options, query, { ...labelOpts, limit: 20 })
  }, [fetchUrl, remote, options, query, debouncedQuery, minChars, labelOpts])

  const showDropdown =
    open &&
    !disabled &&
    (loading || suggestions.length > 0 || query.trim().length >= minChars)

  const pick = (opt) => {
    onChange({ target: { name, value: opt[valueKey] } })
    setQuery(getLabel(opt))
    setOpen(false)
    setActiveIdx(-1)
  }

  const clearValue = (e) => {
    e.preventDefault()
    e.stopPropagation()
    onChange({ target: { name, value: '' } })
    setQuery('')
    setOpen(true)
    inputRef.current?.focus()
  }

  useEffect(() => {
    const onDoc = (e) => {
      if (!wrapRef.current?.contains(e.target)) {
        setOpen(false)
        setActiveIdx(-1)
      }
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const onKeyDown = (e) => {
    if (!showDropdown && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true)
      return
    }
    if (e.key === 'Escape') {
      setOpen(false)
      setActiveIdx(-1)
      if (selected) setQuery(getLabel(selected))
      return
    }
    if (!showDropdown) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIdx((i) => Math.min(i + 1, suggestions.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIdx((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && activeIdx >= 0 && suggestions[activeIdx]) {
      e.preventDefault()
      pick(suggestions[activeIdx])
    }
  }

  return (
    <div className="space-y-1.5" ref={wrapRef}>
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-slate-600">
          {label}
          {required && <span className="text-error-400 ml-1">*</span>}
        </label>
      )}
      <div className="relative">
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
            setActiveIdx(-1)
            if (!e.target.value) onChange({ target: { name, value: '' } })
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className={cn(
            'w-full rounded-xl border bg-white py-2.5 pl-3 pr-16 text-slate-900 placeholder:text-slate-400 shadow-sm outline-none transition',
            'focus:ring-2 focus:ring-primary-500/20 focus:border-primary-400',
            error ? 'border-error-500/80' : 'border-slate-200',
            disabled && 'opacity-60 cursor-not-allowed',
            className,
          )}
        />
        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center gap-0.5 pr-2">
          {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
          {value && !disabled && (
            <button
              type="button"
              tabIndex={-1}
              className="pointer-events-auto rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              onClick={clearValue}
              aria-label="Limpiar"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <ChevronDown className="h-4 w-4 text-slate-400" />
        </div>

        {showDropdown && (
          <ul
            id={listId}
            role="listbox"
            className="absolute z-50 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-soft-lg"
          >
            {loading && suggestions.length === 0 && (
              <li className="px-3 py-2 text-sm text-slate-500">Buscando…</li>
            )}
            {!loading && suggestions.length === 0 && query.trim().length >= minChars && (
              <li className="px-3 py-2 text-sm text-slate-500">{emptyMessage}</li>
            )}
            {suggestions.map((opt, idx) => {
              const lbl = getLabel(opt)
              const active = idx === activeIdx
              return (
                <li key={String(opt[valueKey])} role="option" aria-selected={active}>
                  <button
                    type="button"
                    className={cn(
                      'w-full px-3 py-2 text-left text-sm text-slate-800 hover:bg-primary-50',
                      active && 'bg-primary-50 text-primary-900',
                      String(opt[valueKey]) === String(value) && 'font-medium',
                    )}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(opt)}
                  >
                    {lbl}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && <p className="text-sm text-error-400">{error}</p>}
    </div>
  )
}
