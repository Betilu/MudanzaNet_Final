import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { cn } from '../../lib/cn'

/**
 * Layout compartido para el flujo de registro de empresa (paso datos → suscripción).
 */
export default function AuthEmpresaShell({
  icon: Icon,
  title,
  subtitle,
  step,
  totalSteps = 2,
  backTo = '/login',
  backLabel = 'Volver al inicio de sesión',
  children,
  maxWidth = 'max-w-lg',
}) {
  return (
    <div className="relative min-h-screen flex items-center justify-center py-10 px-4 sm:px-6 lg:px-8 bg-gradient-to-br from-primary-50 via-white to-slate-100">
      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden>
        <div className="auth-blob -top-24 -right-16 w-72 h-72 bg-primary-300/45" />
        <div className="auth-blob bottom-0 -left-24 w-80 h-80 bg-accent-400/20" />
      </div>

      <div className={cn('relative w-full space-y-6 animate-fade-in', maxWidth)}>
        <div className="text-center">
          <Link
            to={backTo}
            className="inline-flex items-center text-sm font-medium text-primary-600 hover:text-primary-700 mb-5 transition-colors"
          >
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            {backLabel}
          </Link>

          {step != null && (
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-600 mb-3">
              Paso {step} de {totalSteps}
            </p>
          )}

          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-500 to-primary-700 text-white shadow-soft-lg">
            <Icon className="h-8 w-8" strokeWidth={2} />
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{title}</h1>
          {subtitle && (
            <p className="mt-2 text-slate-600 text-sm sm:text-base">{subtitle}</p>
          )}
        </div>

        <div className="rounded-2xl bg-white/90 backdrop-blur-sm p-6 sm:p-8 shadow-soft-lg border border-slate-200/80">
          {children}
        </div>
      </div>
    </div>
  )
}

export const authInputClass =
  'w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25 transition'

export const authBtnPrimaryClass =
  'w-full rounded-xl bg-gradient-to-r from-primary-500 to-primary-600 py-3.5 text-sm font-semibold text-white shadow-md transition hover:from-primary-600 hover:to-primary-700 hover:shadow-lg hover:shadow-primary-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-55'

export const REGISTRO_EMPRESA_DRAFT_KEY = 'registro_empresa_draft'
