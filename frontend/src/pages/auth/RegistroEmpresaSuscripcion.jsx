import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CreditCard, Check, Sparkles } from 'lucide-react'
import api from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { toastApiError, toastSuccess } from '../../utils/apiToast'
import { saveLastEmpresaLogin } from '../../utils/boliviaDepartamentos'
import { cn } from '../../lib/cn'
import AuthEmpresaShell, {
  authBtnPrimaryClass,
  REGISTRO_EMPRESA_DRAFT_KEY,
} from './AuthEmpresaShell'

const PLAN_FALLBACK = [
  { codigo: 'prueba_7d', nombre: 'Prueba gratuita', precio_usd: 0, duracion_dias: 7, descripcion: '7 días de acceso completo' },
  { codigo: 'trimestral', nombre: 'Plan trimestral', precio_usd: 20, duracion_dias: 90, descripcion: '3 meses de operación' },
  { codigo: 'anual', nombre: 'Plan anual', precio_usd: 200, duracion_dias: 365, descripcion: '12 meses — mejor precio' },
]

export default function RegistroEmpresaSuscripcion() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { setSessionTokens } = useAuth()
  const [draft, setDraft] = useState(null)
  const [planes, setPlanes] = useState(PLAN_FALLBACK)
  const [planCodigo, setPlanCodigo] = useState('prueba_7d')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(REGISTRO_EMPRESA_DRAFT_KEY)
      if (!raw) {
        navigate('/registro-empresa', { replace: true })
        return
      }
      setDraft(JSON.parse(raw))
    } catch {
      navigate('/registro-empresa', { replace: true })
    }

    api.get('/plataforma/planes/')
      .then(({ data }) => {
        const list = data.results ?? data ?? []
        if (list.length) setPlanes(list)
      })
      .catch(() => {})

    if (searchParams.get('cancelado')) {
      toastApiError({ message: 'Pago cancelado. Puede elegir otro plan o reintentar.' }, 'Stripe')
    }
  }, [navigate, searchParams])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!draft) return
    setLoading(true)
    try {
      const { data } = await api.post('/plataforma/registro/', {
        plan_codigo: planCodigo,
        ...draft,
        empresa_latitud: draft.empresa_latitud,
        empresa_longitud: draft.empresa_longitud,
      })
      sessionStorage.removeItem(REGISTRO_EMPRESA_DRAFT_KEY)

      if (data.empresa_slug && draft.admin_email) {
        saveLastEmpresaLogin(draft.admin_email, data.empresa_slug)
      }

      if (data.requiere_pago && data.checkout_url) {
        toastSuccess('Redirigiendo a Stripe para completar el pago…')
        window.location.href = data.checkout_url
        return
      }
      if (data.tokens) {
        await setSessionTokens(data.tokens)
        toastSuccess(data.mensaje || 'Empresa registrada')
        navigate('/', { replace: true })
        return
      }
      toastSuccess(data.mensaje || 'Empresa registrada')
      navigate('/login', { state: { email: draft.admin_email, empresaSlug: data.empresa_slug } })
    } catch (err) {
      toastApiError(err, 'Error al registrar empresa')
    } finally {
      setLoading(false)
    }
  }

  if (!draft) return null

  const empresaNombre = draft.empresa_nombre || 'Su empresa'

  return (
    <AuthEmpresaShell
      icon={CreditCard}
      step={2}
      title="Elija su plan"
      subtitle={`Suscripción para ${empresaNombre}. Puede empezar gratis o activar un plan de pago.`}
      backTo="/registro-empresa"
      backLabel="Volver a datos de empresa"
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-xl border border-primary-100 bg-primary-50/80 px-4 py-3 text-sm text-primary-900">
          <span className="font-medium">{empresaNombre}</span>
          <span className="text-primary-700"> · {draft.admin_email}</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {planes.map((plan) => {
            const selected = planCodigo === plan.codigo
            const gratis = Number(plan.precio_usd) === 0
            return (
              <button
                key={plan.codigo}
                type="button"
                onClick={() => setPlanCodigo(plan.codigo)}
                className={cn(
                  'relative rounded-xl border p-4 text-left transition-all duration-200',
                  selected
                    ? 'border-primary-500 bg-primary-50 ring-2 ring-primary-500/30 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-primary-200 hover:shadow-sm'
                )}
              >
                {plan.es_destacado && (
                  <span className="absolute -top-2 right-3 inline-flex items-center gap-1 rounded-full bg-accent-500 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                    <Sparkles className="h-3 w-3" />
                    Popular
                  </span>
                )}
                <p className="font-semibold text-slate-900">{plan.nombre}</p>
                <p className="mt-2 text-2xl font-bold text-primary-700">
                  {gratis ? 'Gratis' : `$${plan.precio_usd}`}
                  {!gratis && <span className="text-sm font-normal text-slate-500"> USD</span>}
                </p>
                <p className="mt-1 text-xs text-slate-500">{plan.duracion_dias} días de acceso</p>
                {plan.descripcion && (
                  <p className="mt-2 text-xs text-slate-600 line-clamp-2">{plan.descripcion}</p>
                )}
                {selected && (
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary-600">
                    <Check className="h-4 w-4" />
                    Seleccionado
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <button type="submit" disabled={loading} className={authBtnPrimaryClass}>
          {loading
            ? 'Procesando…'
            : Number(planes.find((p) => p.codigo === planCodigo)?.precio_usd) === 0
              ? 'Activar prueba gratuita'
              : 'Continuar al pago con Stripe'}
        </button>

        <p className="text-center text-xs text-slate-500">
          Pagos seguros procesados por Stripe. Al activar la prueba gratuita accede de inmediato a su portal.
        </p>
      </form>
    </AuthEmpresaShell>
  )
}
