import { formatCombo } from '../../utils/keyboard'
import { useKeyboardShortcuts } from '../../context/KeyboardShortcutsContext'
import Modal from '../Modal'
import { Keyboard } from 'lucide-react'

export default function ShortcutsHelpModal() {
  const { config, helpOpen, setHelpOpen } = useKeyboardShortcuts()
  const activos = (config.atajos || []).filter((a) => a.habilitado)

  return (
    <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title="Atajos de teclado">
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          Personalice sus atajos en <strong>Mi perfil → Acceso rápido</strong>. Los atajos con Ctrl funcionan
          también dentro de campos de texto.
        </p>
        <ul className="max-h-80 space-y-2 overflow-y-auto">
          {activos.map((a) => (
            <li
              key={a.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
            >
              <span className="text-slate-800">{a.etiqueta || a.id}</span>
              <kbd className="shrink-0 rounded-md border border-slate-300 bg-white px-2 py-0.5 font-mono text-xs text-slate-700">
                {formatCombo(a.combo)}
              </kbd>
            </li>
          ))}
        </ul>
        {activos.length === 0 && (
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <Keyboard className="h-4 w-4" />
            No hay atajos activos. Actívelos desde su perfil.
          </p>
        )}
      </div>
    </Modal>
  )
}
