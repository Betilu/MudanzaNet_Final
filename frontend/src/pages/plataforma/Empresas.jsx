import { useEffect, useState } from 'react'
import api from '../../api/client'
import DataTable from '../../components/DataTable'
import Modal from '../../components/Modal'
import { toastApiError, toastSuccess } from '../../utils/apiToast'
import { Building2, Play, Pause, RefreshCw } from 'lucide-react'

const estadoBadge = {
  activa: 'bg-emerald-100 text-emerald-800',
  prueba: 'bg-amber-100 text-amber-800',
  suspendida: 'bg-rose-100 text-rose-800',
  cancelada: 'bg-slate-100 text-slate-600',
}

export default function Empresas() {
  const [empresas, setEmpresas] = useState([])
  const [planes, setPlanes] = useState([])
  const [loading, setLoading] = useState(true)
  const [renovarModal, setRenovarModal] = useState({ open: false, empresa: null, plan_codigo: 'trimestral' })
  const [saving, setSaving] = useState(false)

  const fetchData = () => {
    setLoading(true)
    Promise.all([
      api.get('/plataforma/empresas/'),
      api.get('/plataforma/planes/'),
    ])
      .then(([empRes, planRes]) => {
        setEmpresas(empRes.data.results ?? empRes.data ?? [])
        setPlanes(planRes.data.results ?? planRes.data ?? [])
      })
      .catch((err) => toastApiError(err, 'Error al cargar empresas'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { fetchData() }, [])

  const accion = async (empresa, tipo) => {
    try {
      await api.post(`/plataforma/empresas/${empresa.id}/${tipo}/`)
      toastSuccess(tipo === 'activar' ? 'Empresa activada' : 'Empresa suspendida')
      fetchData()
    } catch (err) {
      toastApiError(err, 'Error en la operación')
    }
  }

  const renovar = async () => {
    if (!renovarModal.empresa) return
    setSaving(true)
    try {
      await api.post(`/plataforma/empresas/${renovarModal.empresa.id}/renovar_suscripcion/`, {
        plan_codigo: renovarModal.plan_codigo,
      })
      toastSuccess('Suscripción renovada')
      setRenovarModal({ open: false, empresa: null, plan_codigo: 'trimestral' })
      fetchData()
    } catch (err) {
      toastApiError(err, 'Error al renovar')
    } finally {
      setSaving(false)
    }
  }

  const columns = [
    {
      key: 'nombre',
      label: 'Empresa',
      render: (r) => (
        <>
          <p className="font-medium text-slate-900">{r.nombre}</p>
          <p className="text-xs text-slate-500">{r.slug}</p>
        </>
      ),
    },
    { key: 'email', label: 'Contacto' },
    { key: 'plan_nombre', label: 'Plan', render: (r) => r.plan_nombre || '—' },
    {
      key: 'dias_restantes',
      label: 'Días restantes',
      render: (r) => (
        <span className={r.dias_restantes <= 7 ? 'text-rose-600 font-semibold' : ''}>
          {r.dias_restantes ?? 0}
        </span>
      ),
    },
    {
      key: 'estado',
      label: 'Estado',
      render: (r) => (
        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${estadoBadge[r.estado] || estadoBadge.cancelada}`}>
          {r.estado}
        </span>
      ),
    },
    {
      key: 'acciones',
      label: '',
      render: (r) => (
        <div className="flex gap-1 justify-end">
          <button
            type="button"
            onClick={() => setRenovarModal({ open: true, empresa: r, plan_codigo: 'trimestral' })}
            className="p-2 rounded-lg text-primary-600 hover:bg-primary-50"
            title="Renovar suscripción"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          {r.es_activa ? (
            <button type="button" onClick={() => accion(r, 'suspender')} className="p-2 rounded-lg text-amber-600 hover:bg-amber-50" title="Suspender">
              <Pause className="h-4 w-4" />
            </button>
          ) : (
            <button type="button" onClick={() => accion(r, 'activar')} className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50" title="Activar">
              <Play className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Building2 className="h-7 w-7 text-primary-600" />
          Empresas de mudanzas
        </h1>
        <p className="mt-1 text-slate-600">Inquilinos registrados en la plataforma.</p>
      </div>

      <DataTable columns={columns} data={empresas} loading={loading} emptyMessage="No hay empresas registradas" />

      <Modal
        open={renovarModal.open}
        onClose={() => setRenovarModal({ open: false, empresa: null, plan_codigo: 'trimestral' })}
        title={`Renovar suscripción — ${renovarModal.empresa?.nombre || ''}`}
      >
        <div className="space-y-4">
          <label className="block text-sm font-medium text-slate-700">Plan</label>
          <select
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5"
            value={renovarModal.plan_codigo}
            onChange={(e) => setRenovarModal((m) => ({ ...m, plan_codigo: e.target.value }))}
          >
            {planes.map((p) => (
              <option key={p.codigo} value={p.codigo}>
                {p.nombre} — {Number(p.precio_usd) === 0 ? 'Gratis' : `$${p.precio_usd} USD`} ({p.duracion_dias}d)
              </option>
            ))}
          </select>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setRenovarModal({ open: false, empresa: null, plan_codigo: 'trimestral' })}>
              Cancelar
            </button>
            <button type="button" className="btn-primary" disabled={saving} onClick={renovar}>
              {saving ? 'Guardando…' : 'Renovar'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
