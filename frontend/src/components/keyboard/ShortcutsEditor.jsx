import { useEffect, useState } from 'react'
import { Plus, RotateCcw, Trash2, Keyboard } from 'lucide-react'
import { SHORTCUT_CATALOG } from '../../config/keyboardShortcuts'
import { comboFromEvent, comboSignature, formatCombo } from '../../utils/keyboard'
import { useKeyboardShortcuts } from '../../context/KeyboardShortcutsContext'
import { toastApiError, toastSuccess } from '../../utils/apiToast'

export default function ShortcutsEditor() {
  const { config, saveShortcuts, resetShortcuts, setRecording, recording } = useKeyboardShortcuts()
  const [local, setLocal] = useState(config)
  const [saving, setSaving] = useState(false)
  const [captureId, setCaptureId] = useState(null)

  useEffect(() => {
    setLocal(config)
  }, [config])

  useEffect(() => {
    setRecording(Boolean(captureId))
    if (!captureId) return undefined

    const onKeyDown = (e) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') {
        setCaptureId(null)
        return
      }
      const combo = comboFromEvent(e)
      if (!combo?.key) return
      const sig = comboSignature(combo)
      const dup = local.atajos.some((a) => a.id !== captureId && comboSignature(a.combo) === sig)
      if (dup) {
        toastApiError({ message: 'Esa combinación ya está en uso' }, 'Atajo')
        return
      }
      setLocal((prev) => ({
        ...prev,
        atajos: prev.atajos.map((a) => (a.id === captureId ? { ...a, combo } : a)),
      }))
      setCaptureId(null)
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [captureId, local.atajos, setRecording])

  const idsActivos = new Set(local.atajos.map((a) => a.id))
  const disponibles = SHORTCUT_CATALOG.filter((c) => !idsActivos.has(c.id))

  const addShortcut = (id) => {
    const t = SHORTCUT_CATALOG.find((c) => c.id === id)
    if (!t) return
    setLocal((prev) => ({
      ...prev,
      atajos: [
        ...prev.atajos,
        {
          id: t.id,
          accion: t.accion,
          evento: t.evento,
          path: t.path,
          etiqueta: t.etiqueta,
          habilitado: true,
          combo: { ...t.combo },
        },
      ],
    }))
  }

  const removeShortcut = (id) => {
    setLocal((prev) => ({ ...prev, atajos: prev.atajos.filter((a) => a.id !== id) }))
  }

  const toggleEnabled = (id) => {
    setLocal((prev) => ({
      ...prev,
      atajos: prev.atajos.map((a) => (a.id === id ? { ...a, habilitado: !a.habilitado } : a)),
    }))
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await saveShortcuts(local)
      toastSuccess('Atajos guardados')
    } catch (err) {
      toastApiError(err, 'No se pudieron guardar los atajos')
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async () => {
    if (!window.confirm('¿Restaurar atajos predeterminados?')) return
    setSaving(true)
    try {
      await resetShortcuts()
      toastSuccess('Atajos restaurados')
    } catch (err) {
      toastApiError(err, 'Error al restaurar')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            <Keyboard className="h-5 w-5 text-primary-600" />
            Acceso rápido (teclado)
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Ctrl+S guardar, Ctrl+E exportar, y navegación con Ctrl+Shift+letra. Pulse «Cambiar» y teclee la nueva combinación.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={local.habilitado !== false}
            onChange={(e) => setLocal((p) => ({ ...p, habilitado: e.target.checked }))}
          />
          Atajos activos
        </label>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-slate-500">
              <th className="py-2 pr-2">Acción</th>
              <th className="py-2 pr-2">Teclas</th>
              <th className="py-2 pr-2">Activo</th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody>
            {local.atajos.map((a) => (
              <tr key={a.id} className="border-b border-slate-100">
                <td className="py-2 pr-2 text-slate-800">{a.etiqueta || a.id}</td>
                <td className="py-2 pr-2">
                  <button
                    type="button"
                    onClick={() => setCaptureId(a.id)}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-xs hover:border-primary-400"
                  >
                    {captureId === a.id ? 'Pulse teclas… (Esc cancelar)' : formatCombo(a.combo)}
                  </button>
                </td>
                <td className="py-2 pr-2">
                  <input type="checkbox" checked={a.habilitado !== false} onChange={() => toggleEnabled(a.id)} />
                </td>
                <td className="py-2 text-right">
                  <button
                    type="button"
                    onClick={() => removeShortcut(a.id)}
                    className="rounded p-1 text-rose-600 hover:bg-rose-50"
                    title="Quitar atajo"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {disponibles.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-600">Agregar:</span>
          <select
            className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) addShortcut(e.target.value)
              e.target.value = ''
            }}
          >
            <option value="">Elegir acción…</option>
            {disponibles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.etiqueta}
              </option>
            ))}
          </select>
          <Plus className="h-4 w-4 text-slate-400" />
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-2">
        <button type="button" onClick={handleSave} disabled={saving || recording} className="btn-primary">
          {saving ? 'Guardando…' : 'Guardar atajos'}
        </button>
        <button
          type="button"
          onClick={handleReset}
          disabled={saving}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
        >
          <RotateCcw className="h-4 w-4" />
          Restaurar predeterminados
        </button>
      </div>
    </div>
  )
}
