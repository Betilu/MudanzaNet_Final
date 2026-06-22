export function optionLabel(opt, { labelKey = 'nombre', getOptionLabel } = {}) {
  if (!opt) return ''
  if (typeof getOptionLabel === 'function') return String(getOptionLabel(opt) ?? '')
  if (typeof labelKey === 'function') return String(labelKey(opt) ?? '')
  if (typeof labelKey === 'string') return String(opt[labelKey] ?? '')
  return String(opt.id ?? '')
}

export function matchesQuery(label, query) {
  if (!query?.trim()) return true
  return String(label).toLowerCase().includes(String(query).trim().toLowerCase())
}

export function filterOptions(options, query, opts = {}) {
  const list = Array.isArray(options) ? options : []
  if (!query?.trim()) return list.slice(0, opts.limit ?? 50)
  return list
    .filter((item) => matchesQuery(optionLabel(item, opts), query))
    .slice(0, opts.limit ?? 50)
}
