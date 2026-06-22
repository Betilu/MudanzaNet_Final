import { useEffect, useState } from 'react'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'
import { toastApiError } from '../utils/apiToast'
import { CreditCard, RefreshCw } from 'lucide-react'

export default function Suscripcion() {
  const { user, hasEmpresa } = useAuth()
  const [planes, setPlanes] = useState([])
  const [planCodigo, setPlanCodigo] = useState('trimestral')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    api.get('/plataforma/planes/')
      .then(({ data }) => {
        const list = (data.results ?? data ?? []).filter((p) => Number(p.precio_usd) > 0)
        setPlanes(list)
        if (list.length) setPlanCodigo(list[0].codigo)
      })
      .catch(() => setPlanes([]))
  }, [])

  if (!hasEmpresa()) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">
        Esta sección es solo para administradores de empresas de mudanzas.
      </div>
    )
  }

  const renovar = async () => {
    setLoading(true)
    try {
      const { data } = await api.post('/plataforma/stripe/checkout-renovar/', { plan_codigo: planCodigo })
      if (data.checkout_url) {
        window.location.href = data.checkout_url
      }
    } catch (err) {
      toastApiError(err, 'No se pudo iniciar el pago')
      setLoading(false)
    }
  }

  const vigente = user?.suscripcion_vigente

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <CreditCard className="h-7 w-7 text-primary-600" />
          Suscripción de {user.empresa_nombre}
        </h1>
        <p className="mt-1 text-slate-600">
          {vigente
            ? 'Su plan está activo. Puede renovar antes del vencimiento.'
            : 'Su suscripción no está vigente. Renueve para recuperar el acceso completo al portal.'}
        </p>
      </div>

      {!vigente && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900 text-sm">
          El acceso operativo puede estar limitado hasta completar el pago.
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-sm">
        <h2 className="font-semibold text-slate-900">Elegir plan</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {planes.map((plan) => (
            <button
              key={plan.codigo}
              type="button"
              onClick={() => setPlanCodigo(plan.codigo)}
              className={`rounded-xl border p-4 text-left transition ${
                planCodigo === plan.codigo
                  ? 'border-primary-500 bg-primary-50 ring-2 ring-primary-500/30'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <p className="font-semibold text-slate-900">{plan.nombre}</p>
              <p className="text-xl font-bold text-primary-700">${plan.precio_usd} USD</p>
              <p className="text-sm text-slate-500">{plan.duracion_dias} días</p>
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={loading || !planes.length}
          onClick={renovar}
          className="btn-primary w-full flex items-center justify-center gap-2"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Redirigiendo a Stripe…' : 'Pagar con Stripe'}
        </button>
      </div>
    </div>
  )
}
