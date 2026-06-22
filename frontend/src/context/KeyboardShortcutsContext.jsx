import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { mergeUserShortcuts, catalogById } from '../config/keyboardShortcuts'
import { comboFromEvent, comboMatches } from '../utils/keyboard'

const KeyboardShortcutsContext = createContext(null)

export function KeyboardShortcutsProvider({ children, onToggleSidebar }) {
  const { user, updatePerfil } = useAuth()
  const navigate = useNavigate()
  const [helpOpen, setHelpOpen] = useState(false)
  const [recording, setRecording] = useState(false)

  const config = useMemo(
    () => mergeUserShortcuts(user?.preferencias_ui),
    [user?.preferencias_ui],
  )

  const ejecutarAtajo = useCallback(
    (atajo) => {
      if (!atajo?.habilitado) return
      switch (atajo.accion) {
        case 'navigate':
          if (atajo.path) navigate(atajo.path)
          break
        case 'toggle_sidebar':
          onToggleSidebar?.()
          break
        case 'logout':
          break
        case 'emit':
        default:
          if (atajo.evento === 'ayuda_atajos') {
            setHelpOpen(true)
            return
          }
          window.dispatchEvent(
            new CustomEvent('app:atajo', { detail: { evento: atajo.evento, id: atajo.id } }),
          )
          break
      }
    },
    [navigate, onToggleSidebar],
  )

  useEffect(() => {
    if (!user || config.habilitado === false) return undefined

    const onKeyDown = (e) => {
      if (recording) return
      const combo = comboFromEvent(e)
      if (!combo) return

      const match = config.atajos.find((a) => a.habilitado && comboMatches(a.combo, combo))
      if (!match) return

      const preventDefaults = ['guardar', 'buscar', 'nuevo', 'exportar', 'toggle_sidebar']
      if (match.id && (preventDefaults.includes(match.id) || match.accion === 'navigate' || match.accion === 'emit')) {
        e.preventDefault()
        e.stopPropagation()
      }
      ejecutarAtajo(match)
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [user, config, ejecutarAtajo, recording])

  const saveShortcuts = useCallback(
    async (preferenciasUi) => {
      const atajos = (preferenciasUi.atajos || []).map((a) => {
        const base = catalogById(a.id) || {}
        const row = {
          id: a.id,
          accion: a.accion || base.accion,
          habilitado: a.habilitado !== false,
          combo: a.combo,
        }
        if (row.accion === 'navigate') row.path = a.path || base.path
        if (row.accion === 'emit') row.evento = a.evento || base.evento
        row.etiqueta = a.etiqueta || base.etiqueta
        return row
      })
      return updatePerfil({
        preferencias_ui: { habilitado: preferenciasUi.habilitado !== false, atajos },
      })
    },
    [updatePerfil],
  )

  const resetShortcuts = useCallback(async () => {
    const { buildDefaultPreferenciasUi } = await import('../config/keyboardShortcuts')
    return saveShortcuts(buildDefaultPreferenciasUi())
  }, [saveShortcuts])

  return (
    <KeyboardShortcutsContext.Provider
      value={{
        config,
        helpOpen,
        setHelpOpen,
        recording,
        setRecording,
        saveShortcuts,
        resetShortcuts,
        ejecutarAtajo,
      }}
    >
      {children}
    </KeyboardShortcutsContext.Provider>
  )
}

export function useKeyboardShortcuts() {
  const ctx = useContext(KeyboardShortcutsContext)
  if (!ctx) throw new Error('useKeyboardShortcuts debe usarse dentro de KeyboardShortcutsProvider')
  return ctx
}

/** Escucha un evento de atajo emit (guardar, exportar, etc.) en la página actual. */
export function useShortcutHandler(evento, handler) {
  useEffect(() => {
    if (!evento || !handler) return undefined
    const fn = (e) => {
      if (e.detail?.evento === evento) handler(e)
    }
    window.addEventListener('app:atajo', fn)
    return () => window.removeEventListener('app:atajo', fn)
  }, [evento, handler])
}
