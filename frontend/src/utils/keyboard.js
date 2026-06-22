const KEY_ALIASES = {
  esc: 'escape',
  escape: 'escape',
  return: 'enter',
  enter: 'enter',
  space: ' ',
  ' ': ' ',
  arrowup: 'arrowup',
  arrowdown: 'arrowdown',
  arrowleft: 'arrowleft',
  arrowright: 'arrowright',
}

export function normalizeKey(key) {
  if (!key) return ''
  const k = String(key).toLowerCase()
  if (k === '?') return '?'
  if (k.length === 1) return k
  return KEY_ALIASES[k] || k
}

export function comboFromEvent(e) {
  const tag = (e.target?.tagName || '').toLowerCase()
  const editable = e.target?.isContentEditable
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || editable) {
    const allowInField = e.ctrlKey || e.metaKey
    if (!allowInField) return null
  }
  let key = normalizeKey(e.key)
  if (key === 'control' || key === 'shift' || key === 'alt' || key === 'meta') return null
  return {
    ctrl: e.ctrlKey,
    alt: e.altKey,
    shift: e.shiftKey,
    meta: e.metaKey,
    key,
  }
}

export function comboMatches(a, b) {
  if (!a || !b) return false
  return (
    !!a.ctrl === !!b.ctrl &&
    !!a.alt === !!b.alt &&
    !!a.shift === !!b.shift &&
    !!a.meta === !!b.meta &&
    normalizeKey(a.key) === normalizeKey(b.key)
  )
}

export function formatCombo(combo) {
  if (!combo?.key) return '—'
  const parts = []
  if (combo.ctrl) parts.push('Ctrl')
  if (combo.alt) parts.push('Alt')
  if (combo.shift) parts.push('Shift')
  if (combo.meta) parts.push('⌘')
  const k = combo.key === ' ' ? 'Espacio' : combo.key.length === 1 ? combo.key.toUpperCase() : combo.key
  parts.push(k)
  return parts.join('+')
}

export function comboSignature(combo) {
  if (!combo?.key) return ''
  const mods = ['ctrl', 'alt', 'shift', 'meta'].filter((m) => combo[m]).join('-')
  return `${mods}|${normalizeKey(combo.key)}`
}

export function isTypingTarget(el) {
  if (!el) return false
  const tag = (el.tagName || '').toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable
}
