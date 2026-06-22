import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Building2,
  Mail,
  User,
  Phone,
  Lock,
  Eye,
  EyeOff,
  MapPin,
  Hash,
} from 'lucide-react'
import { toastApiError } from '../../utils/apiToast'
import { BOLIVIA_DEPARTAMENTOS, centroDepartamento } from '../../utils/boliviaDepartamentos'
import MapPicker, { DEFAULT_MAP_CENTER } from '../../components/maps/MapPicker'
import AuthEmpresaShell, {
  authInputClass,
  authBtnPrimaryClass,
  REGISTRO_EMPRESA_DRAFT_KEY,
} from './AuthEmpresaShell'

const emptyForm = {
  empresa_nombre: '',
  empresa_nit: '',
  empresa_email: '',
  empresa_telefono: '',
  empresa_direccion: '',
  empresa_departamento: '',
  empresa_latitud: null,
  empresa_longitud: null,
  admin_nombre: '',
  admin_apellido: '',
  admin_email: '',
  admin_telefono: '',
  admin_password: '',
  admin_password2: '',
}

export default function RegistroEmpresa() {
  const navigate = useNavigate()
  const [form, setForm] = useState(() => {
    try {
      const saved = sessionStorage.getItem(REGISTRO_EMPRESA_DRAFT_KEY)
      return saved ? { ...emptyForm, ...JSON.parse(saved) } : emptyForm
    } catch {
      return emptyForm
    }
  })
  const [showPassword, setShowPassword] = useState(false)
  const [showPassword2, setShowPassword2] = useState(false)
  const [mapCenter, setMapCenter] = useState(() => {
    const dep = form.empresa_departamento
    return dep ? centroDepartamento(dep) : DEFAULT_MAP_CENTER
  })

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const handleDepartamentoChange = (e) => {
    const departamento = e.target.value
    const center = centroDepartamento(departamento)
    setMapCenter(center)
    setForm((prev) => ({
      ...prev,
      empresa_departamento: departamento,
      empresa_latitud: null,
      empresa_longitud: null,
    }))
  }

  const handleMapPick = ({ lat, lng }) => {
    setForm((prev) => ({
      ...prev,
      empresa_latitud: lat,
      empresa_longitud: lng,
    }))
  }

  const mapValue =
    form.empresa_latitud != null && form.empresa_longitud != null
      ? { lat: Number(form.empresa_latitud), lng: Number(form.empresa_longitud) }
      : null

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!form.empresa_departamento) {
      toastApiError({ message: 'Seleccione un departamento' }, 'Validación')
      return
    }
    if (form.empresa_latitud == null || form.empresa_longitud == null) {
      toastApiError({ message: 'Marque la ubicación de la empresa en el mapa' }, 'Validación')
      return
    }
    if (form.admin_password !== form.admin_password2) {
      toastApiError({ message: 'Las contraseñas no coinciden' }, 'Validación')
      return
    }
    if (form.admin_password.length < 8) {
      toastApiError({ message: 'La contraseña debe tener al menos 8 caracteres' }, 'Validación')
      return
    }
    const { admin_password2, ...draft } = form
    sessionStorage.setItem(REGISTRO_EMPRESA_DRAFT_KEY, JSON.stringify(draft))
    navigate('/registro-empresa/suscripcion')
  }

  return (
    <AuthEmpresaShell
      icon={Building2}
      step={1}
      title="Registrar empresa de mudanzas"
      subtitle="Datos de su empresa y del administrador que gestionará el portal."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
            Datos de la empresa
          </h2>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Nombre comercial</label>
            <div className="relative">
              <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                name="empresa_nombre"
                value={form.empresa_nombre}
                onChange={handleChange}
                className={authInputClass}
                placeholder="Ej. Mudanzas Express S.R.L."
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">NIT</label>
              <div className="relative">
                <Hash className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input name="empresa_nit" value={form.empresa_nit} onChange={handleChange} className={authInputClass} placeholder="Opcional" />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Departamento</label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 z-10" />
                <select
                  name="empresa_departamento"
                  value={form.empresa_departamento}
                  onChange={handleDepartamentoChange}
                  className={authInputClass}
                  required
                >
                  <option value="">Seleccione departamento…</option>
                  {BOLIVIA_DEPARTAMENTOS.map((d) => (
                    <option key={d.nombre} value={d.nombre}>
                      {d.nombre}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">
              Ubicación en mapa (OpenStreetMap)
            </label>
            <p className="text-xs text-slate-500">
              Haga clic en el mapa para fijar la sede de su empresa. Se guardarán latitud y longitud.
            </p>
            <MapPicker
              value={mapValue}
              onChange={handleMapPick}
              center={mapCenter}
              zoom={form.empresa_departamento ? 10 : 6}
              heightClass="h-64"
              hint="Clic en el mapa para ubicar la empresa."
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Email de la empresa</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input name="empresa_email" type="email" value={form.empresa_email} onChange={handleChange} className={authInputClass} required />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Teléfono</label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input name="empresa_telefono" value={form.empresa_telefono} onChange={handleChange} className={authInputClass} />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Dirección</label>
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input name="empresa_direccion" value={form.empresa_direccion} onChange={handleChange} className={authInputClass} placeholder="Calle, zona, referencia" />
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
            Administrador del portal
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Nombre</label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input name="admin_nombre" value={form.admin_nombre} onChange={handleChange} className={authInputClass} required />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Apellido</label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input name="admin_apellido" value={form.admin_apellido} onChange={handleChange} className={authInputClass} required />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Email de acceso</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input name="admin_email" type="email" value={form.admin_email} onChange={handleChange} className={authInputClass} required />
            </div>
            <p className="text-xs text-slate-500">Use este correo y su contraseña para iniciar sesión en el portal.</p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">Teléfono</label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input name="admin_telefono" value={form.admin_telefono} onChange={handleChange} className={authInputClass} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Contraseña</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  name="admin_password"
                  type={showPassword ? 'text' : 'password'}
                  value={form.admin_password}
                  onChange={handleChange}
                  className={`${authInputClass} pr-12`}
                  required
                  minLength={8}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Confirmar contraseña</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  name="admin_password2"
                  type={showPassword2 ? 'text' : 'password'}
                  value={form.admin_password2}
                  onChange={handleChange}
                  className={`${authInputClass} pr-12`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword2((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                >
                  {showPassword2 ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>
          </div>
        </section>

        <button type="submit" className={authBtnPrimaryClass}>
          Continuar — elegir plan
        </button>
      </form>
    </AuthEmpresaShell>
  )
}
