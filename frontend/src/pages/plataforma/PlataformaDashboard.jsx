import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/client'
import { Building2, Users, Clock, AlertTriangle, CreditCard } from 'lucide-react'
import { toastApiError } from '../../utils/apiToast'

function KpiCard({ icon: Icon, label, value, tone = 'primary' }) {
  const tones = {
    primary: 'from-primary-500/15 to-primary-600/5 text-primary-700',
    emerald: 'from-emerald-500/15 to-emerald-600/5 text-emerald-700',
    amber: 'from-amber-500/15 to-amber-600/5 text-amber-700',
    rose: 'from-rose-500/15 to-rose-600/5 text-rose-700',
  }
  return (
    <div className={`rounded-2xl border border-slate-200/80 bg-gradient-to-br ${tones[tone]} p-5 shadow-sm`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-600">{label}</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{value}</p>
        </div>
        <div className="rounded-xl bg-white/80 p-2.5 shadow-sm">
          <Icon className="h-6 w-6" />
        </div>
      </div>
    </div>
  )
}

export default function PlataformaDashboard() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/plataforma/dashboard/')
      .then(({ data: d }) => setData(d))
      .catch((err) => toastApiError(err, 'Error al cargar panel'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary-500 border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Panel de plataforma</h1>
        <p className="mt-1 text-slate-600">Gestión de empresas de mudanzas suscritas al sistema.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard icon={Building2} label="Total empresas" value={data?.total_empresas ?? 0} />
        <KpiCard icon={Users} label="Empresas activas" value={data?.empresas_activas ?? 0} tone="emerald" />
        <KpiCard icon={Clock} label="En período de prueba" value={data?.empresas_en_prueba ?? 0} tone="amber" />
        <KpiCard icon={AlertTriangle} label="Suscripción vencida" value={data?.empresas_suscripcion_vencida ?? 0} tone="rose" />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="text-lg font-semibold text-slate-900">Planes disponibles</h2>
          <Link to="/plataforma/empresas" className="text-sm font-medium text-primary-600 hover:text-primary-700">
            Ver empresas →
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {(data?.planes_disponibles ?? []).map((plan) => (
            <div key={plan.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-2 text-primary-600 mb-2">
                <CreditCard className="h-4 w-4" />
                <span className="text-xs font-semibold uppercase tracking-wide">{plan.codigo}</span>
              </div>
              <p className="font-semibold text-slate-900">{plan.nombre}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {Number(plan.precio_usd) === 0 ? 'Gratis' : `$${plan.precio_usd} USD`}
              </p>
              <p className="mt-1 text-sm text-slate-500">{plan.duracion_dias} días</p>
              <p className="mt-2 text-sm text-slate-600">{plan.descripcion}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
