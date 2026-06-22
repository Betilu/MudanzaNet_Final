import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import api from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { toastApiError, toastSuccess } from '../../utils/apiToast'
import { saveLastEmpresaLogin } from '../../utils/boliviaDepartamentos'
import { CheckCircle2, Loader2, Truck } from 'lucide-react'

export default function RegistroEmpresaExito() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { setSessionTokens } = useAuth()
  const [error, setError] = useState('')
  const sessionId = searchParams.get('session_id')

  useEffect(() => {
    if (!sessionId) {
      setError('No se recibió la sesión de pago.')
      return
    }
    api.post('/plataforma/stripe/verificar-sesion/', { session_id: sessionId })
      .then(async ({ data }) => {
        if (data.empresa_slug && data.empresa?.administrador_email) {
          saveLastEmpresaLogin(data.empresa.administrador_email, data.empresa_slug)
        }
        await setSessionTokens(data.tokens)
        toastSuccess(data.mensaje || 'Pago confirmado')
        navigate('/', { replace: true })
      })
      .catch((err) => {
        const msg = err.response?.data?.detail || 'No se pudo verificar el pago.'
        setError(typeof msg === 'string' ? msg : 'Error al verificar el pago.')
        toastApiError(err, 'Pago')
      })
  }, [sessionId, navigate, setSessionTokens])

  if (error) {
    return (
      <div className="relative min-h-screen flex items-center justify-center px-4 bg-gradient-to-br from-primary-50 via-white to-slate-100">
        <div className="rounded-2xl bg-white/90 backdrop-blur-sm p-8 shadow-soft-lg border border-slate-200/80 max-w-md text-center">
          <p className="text-rose-600 mb-4">{error}</p>
          <Link
            to="/registro-empresa/suscripcion"
            className="text-sm font-medium text-primary-600 hover:text-primary-700"
          >
            Volver a elegir plan
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center gap-4 px-4 bg-gradient-to-br from-primary-50 via-white to-slate-100">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-500 to-primary-700 text-white shadow-soft-lg">
        <Truck className="h-8 w-8" />
      </div>
      <Loader2 className="h-8 w-8 animate-spin text-primary-500" />
      <div className="flex items-center gap-2 text-slate-600">
        <CheckCircle2 className="h-5 w-5 text-emerald-500" />
        <span>Confirmando pago y abriendo su portal…</span>
      </div>
    </div>
  )
}
