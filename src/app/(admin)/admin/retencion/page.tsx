import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { ADMIN_ROLES } from '@/types'
import { requireRole } from '@/lib/auth/guards'
import { requireCompanyContext } from '@/lib/auth/company-context'
import { getRegionalPrefs } from '@/modules/empresas/regional'
import { formatDateTime, formatMoney } from '@/lib/format'
import { getRetencion } from '@/modules/riesgo/retencion'
import { ReporteImprimible } from '@/components/ui/reporte-imprimible'
import { BotonImprimir } from '@/components/ui/boton-imprimir'
import { SectionHeader } from '@/components/ui/section-header'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { BotonExportar } from '@/components/ui/boton-exportar'
import { SinEmpresaActiva } from '@/components/admin/SinEmpresaActiva'
import { UmbralesRetencionForm } from '@/components/admin/UmbralesRetencionForm'
import { getUmbralesRetencion } from '@/modules/riesgo/umbrales'
import { Tabla } from '@/components/ui/tabla'
import { conEmpresa } from '@/lib/tenant'
import { getPanelMensual } from '@/modules/riesgo/panel-mensual'
import { PanelMensualRetencion } from '@/components/admin/PanelMensualRetencion'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { Retencion } from '@/components/admin/reportes-nuevo/Retencion'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Retención',
  description: 'Quién se está enfriando, cuántos renuevan y cuánto servicio se debe',
}

const fmt = (n: number) => new Intl.NumberFormat('es-DO').format(n)

/** A dónde lleva cada tramo del reparto: la lista de esas personas, ya filtrada. */
const ENLACE_TRAMO: Record<string, string | null> = {
  '0-7': null,
  '8-15': null,
  '16-30': '/admin/riesgo?sinVisitas=15&vence=0',
  '31-60': '/admin/riesgo?sinVisitas=30&vence=0',
  '60+': '/admin/riesgo?sinVisitas=60&vence=0',
  nunca: '/admin/riesgo?sinVisitas=90&vence=0',
}

/**
 * RETENCIÓN Y CONSUMO (auditoría · C-12 y bloque 2 §12-13).
 *
 * Reportes contaba lo que ENTRA: ingresos, operaciones, clientes nuevos. Nada
 * contaba lo que se va, ni lo que se debe. Esta pantalla responde las tres
 * preguntas que faltaban, y cada número lleva a la lista de personas que hay
 * detrás — un porcentaje del que no se puede salir es un dato para mirar, no
 * para trabajar.
 */
export default async function RetencionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireRole(ADMIN_ROLES)
  const companyId = await requireCompanyContext(user)
  if (!companyId) return <SinEmpresaActiva seccion="el reporte de retención" />
  if (await redisenoEncendido(user.email)) return <Retencion companyId={companyId} sp={await searchParams} />

  const [r, prefs, umbrales, empresa] = await Promise.all([
    getRetencion(companyId),
    getRegionalPrefs(companyId),
    getUmbralesRetencion(companyId),
    conEmpresa(companyId, (tx) => tx.company.findUnique({ where: { id: companyId }, select: { name: true } })),
  ])
  const panel = await getPanelMensual(companyId, prefs?.zonaHoraria ?? null)
  const dinero = (n: number) => formatMoney(n, prefs)

  const tasaRenovacion =
    r.vencidas > 0 ? Math.round((r.renovadas / r.vencidas) * 100) : null
  const maxTramo = Math.max(1, ...r.inactividad.map((t) => t.clientes))

  return (
    <ReporteImprimible
      titulo="Retención y consumo"
      subtitulo="Tu mes de un vistazo, a quién contactar, quién se está enfriando, cuántos vuelven al vencer, y cuánto servicio pagado sigue sin prestarse."
      generadoEn={formatDateTime(new Date(), prefs)}
      
      controles={
        <>
          <BotonExportar href="/admin/retencion/export" />
          <BotonImprimir />
        </>
      }
      pie="Los usos pagados sin consumir son un PASIVO: servicio ya cobrado que el negocio todavía tiene que prestar."
    >

      <PanelMensualRetencion panel={panel} prefs={prefs} negocio={empresa?.name ?? 'tu negocio'} />

      {/* ── Enfriamiento ────────────────────────────────────────────────── */}
      <section className="space-y-4">
        <SectionHeader
          title="Hace cuánto que no vienen"
          description={`Los ${fmt(r.totalVigentes)} clientes con membresía vigente, repartidos por su última visita.`}
        />
        <div className="overflow-hidden rounded-2xl border border-border/70 bg-card">
          <ul className="divide-y divide-border/50">
            {r.inactividad.map((t) => {
              const enlace = ENLACE_TRAMO[t.clave]
              const pct = Math.round((t.clientes / maxTramo) * 100)
              const frio = t.clave === '60+' || t.clave === 'nunca'
              return (
                <li key={t.clave} className="flex items-center gap-4 px-4 py-3">
                  <span className="w-44 shrink-0 text-sm text-foreground">{t.label}</span>
                  {/* La barra es comparativa dentro de la propia tabla: importa
                      ver dónde se acumula la gente, no el porcentaje exacto. */}
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <span
                      className={`block h-full rounded-full ${frio ? 'bg-destructive' : 'bg-primary'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                  <span className="w-16 shrink-0 text-right text-h4 tabular-nums text-foreground">
                    {fmt(t.clientes)}
                  </span>
                  <span className="w-8 shrink-0">
                    {enlace && t.clientes > 0 && (
                      <Link
                        href={enlace}
                        title={`Ver los ${t.clientes} clientes de este tramo`}
                        aria-label={`Ver los ${t.clientes} clientes de ${t.label}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      </section>

      {/* ── Renovación y pasivo ─────────────────────────────────────────── */}
      <section className="space-y-4">
        <SectionHeader title="Lo que decide si el negocio crece" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-h4">Renovación</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {r.vencidas === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No ha tocado renovar ninguna membresía en los últimos {r.ventanaDias} días.
                </p>
              ) : (
                <>
                  <p className="text-h1 tabular-nums text-foreground">{tasaRenovacion}%</p>
                  <p className="text-sm text-muted-foreground">
                    {fmt(r.renovadas)} de {fmt(r.vencidas)} membresías que tocaba renovar en los últimos {r.ventanaDias} días se
                    renovaron.
                  </p>
                  <p className="text-caption">
                    Las demás vencieron y siguen sin renovar: son las de «A quién contactar».
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-h4">Servicio pagado sin prestar</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="text-h1 tabular-nums text-foreground">{fmt(r.usosPendientes)}</p>
              <p className="text-sm text-muted-foreground">
                usos vivos, que valen <strong className="text-foreground">{dinero(r.valorPendiente)}</strong>.
              </p>
              {/* Esto es lo que más sorprende de esta pantalla, así que se dice
                  con todas las letras en vez de dejarlo a interpretación. */}
              <p className="text-caption">
                No es dinero por ganar: es un <strong>pasivo</strong>. Son servicios ya
                cobrados que el negocio todavía debe. Si vencen sin consumirse no se
                convierten en ingreso extra — se convierten en un cliente molesto.
              </p>
              <Button asChild variant="outline" size="sm">
                <Link href="/admin/riesgo?usos=con&sinVisitas=30&vence=0">
                  Ver quién los tiene y no viene
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* ── Umbrales ────────────────────────────────────────────────────── */}
      {/* Fuera del papel: es un formulario de configuración, no un dato del
          reporte. En una hoja impresa sería una caja de campos vacíos. */}
      <section className="print:hidden space-y-4">
        <SectionHeader
          title="Cuándo se considera que un cliente se está yendo"
          description="Estos números definen el semáforo que verás en la tabla de clientes, en su ficha y en el reporte de riesgo. También son los que usan los avisos automáticos."
        />
        <div className="rounded-2xl border border-border/70 bg-card p-5">
          <UmbralesRetencionForm umbrales={umbrales} />
        </div>
      </section>

      {/* ── Consumo por plan ────────────────────────────────────────────── */}
      {r.porPlan.length > 0 && (
        <section className="space-y-4">
          <SectionHeader
            title="Qué planes se usan"
            description="Un plan que casi no se consume no es un buen negocio: es un cliente que no vuelve y una renovación que no llega."
          />
          <Tabla
            caption="Consumo por plan"
            claveDe={(p) => p.plan}
            filas={r.porPlan}
            formato={{ numero: fmt }}
            columnas={[
              { clave: 'plan', encabezado: 'Plan', valor: (p) => p.plan },
              { clave: 'membresias', encabezado: 'Membresías', tipo: 'numero', valor: (p) => p.membresias },
              { clave: 'usosIncluidos', encabezado: 'Usos vendidos', tipo: 'numero', valor: (p) => p.usosIncluidos },
              { clave: 'usosRestantes', encabezado: 'Sin consumir', tipo: 'numero', valor: (p) => p.usosRestantes },
              {
                clave: 'consumido',
                encabezado: 'Consumido',
                alineacion: 'derecha',
                celda: (p) => <span className={`font-semibold ${p.consumido < 40 ? 'text-warning' : 'text-foreground'}`}>{p.consumido}%</span>,
              },
            ]}
          />
        </section>
      )}
    </ReporteImprimible>
  )
}

