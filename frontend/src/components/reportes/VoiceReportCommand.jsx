import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, Mic, MicOff, Send, Sparkles } from 'lucide-react'
import api from '../../api/client'
import { toastApiError, toastSuccess } from '../../utils/apiToast'
import { cn } from '../../lib/cn'

export default function VoiceReportCommand({ onResult }) {
  const [texto, setTexto] = useState('')
  const [grabando, setGrabando] = useState(false)
  const [procesando, setProcesando] = useState(false)
  const [ultimo, setUltimo] = useState(null)
  const recorderRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])

  const detenerStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  useEffect(() => () => detenerStream(), [detenerStream])

  const enviar = async (formData) => {
    setProcesando(true)
    try {
      const { data } = await api.post('/reportes/voz/', formData)
      setUltimo(data)
      setTexto(data.texto || '')
      onResult?.(data)
      toastSuccess(`Consulta lista: ${data.resultado?.total ?? 0} registros`)
    } catch (err) {
      toastApiError(err, 'No se pudo procesar el comando')
    } finally {
      setProcesando(false)
    }
  }

  const enviarTexto = () => {
    const t = texto.trim()
    if (!t) return
    const fd = new FormData()
    fd.append('texto', t)
    return enviar(fd)
  }

  const iniciarGrabacion = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' })
      chunksRef.current = []
      recorder.ondataavailable = (e) => {
        if (e.data?.size) chunksRef.current.push(e.data)
      }
      recorder.onstop = async () => {
        detenerStream()
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
        if (!blob.size) return
        const fd = new FormData()
        fd.append('audio', blob, 'comando.webm')
        await enviar(fd)
      }
      recorder.start()
      recorderRef.current = recorder
      setGrabando(true)
    } catch {
      toastApiError(null, 'No se pudo acceder al micrófono')
    }
  }

  const detenerGrabacion = () => {
    const rec = recorderRef.current
    if (rec && rec.state !== 'inactive') rec.stop()
    recorderRef.current = null
    setGrabando(false)
  }

  return (
    <section className="rounded-2xl border border-primary-200/80 bg-gradient-to-br from-primary-50/80 to-white p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Sparkles className="h-5 w-5 text-primary-600" />
            Comando de voz
          </h2>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Graba tu pregunta o escríbela. El audio se transcribe con OpenAI Whisper, se interpreta y se consulta la
            base de datos de tu empresa. Ejemplo: «Muéstrame las reservas confirmadas de este mes».
          </p>
        </div>
        <button
          type="button"
          disabled={procesando}
          onClick={grabando ? detenerGrabacion : iniciarGrabacion}
          className={cn(
            'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm transition',
            grabando
              ? 'bg-rose-600 text-white hover:bg-rose-700 animate-pulse'
              : 'bg-primary-600 text-white hover:bg-primary-700',
            procesando && 'opacity-60 cursor-not-allowed',
          )}
        >
          {procesando ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : grabando ? (
            <MicOff className="h-4 w-4" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
          {procesando ? 'Procesando…' : grabando ? 'Detener y consultar' : 'Hablar'}
        </button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && enviarTexto()}
          placeholder="O escribe tu consulta aquí…"
          disabled={procesando || grabando}
          className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-primary-400 focus:ring-2 focus:ring-primary-500/20 outline-none"
        />
        <button
          type="button"
          onClick={enviarTexto}
          disabled={procesando || grabando || !texto.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          Consultar
        </button>
      </div>

      {ultimo?.interpretacion && (
        <p className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          <span className="font-medium text-slate-900">Interpretación: </span>
          {ultimo.interpretacion}
        </p>
      )}

      {ultimo?.resultado?.filas?.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <p className="border-b border-slate-100 px-3 py-2 text-xs font-medium text-slate-500">
            Resultado ({ultimo.resultado.filas.length} de {ultimo.resultado.total})
          </p>
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-600">
                {ultimo.resultado.columnas?.map((c) => (
                  <th key={c.key} className="px-3 py-2 font-medium whitespace-nowrap">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ultimo.resultado.filas.map((row, i) => (
                <tr key={i} className="border-b border-slate-50 hover:bg-slate-50/80">
                  {ultimo.resultado.columnas?.map((c) => (
                    <td key={c.key} className="px-3 py-2 text-slate-800 whitespace-nowrap">
                      {row[c.key] == null || row[c.key] === '' ? '—' : String(row[c.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {ultimo?.resultado && ultimo.resultado.filas?.length === 0 && (
        <p className="text-sm text-slate-500">La consulta no devolvió registros.</p>
      )}
    </section>
  )
}
