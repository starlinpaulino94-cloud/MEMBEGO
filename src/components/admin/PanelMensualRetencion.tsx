import Link from 'next/link'
import { ExternalLink, MessageCircle } from 'lucide-react'
import { formatDate, type RegionalPrefs } from '@/lib/format'
import { enlaceWhatsApp } from '@/lib/whatsapp'
import { DIAS_SIN_RENOVAR, type PanelMensual } from '@/modules/riesgo/panel-mensual'
import { SectionHeader } from '@/components/ui/section-header'
import { Tabla } from '@/components/ui/tabla'

const fmt = (n: number) => new Intl.NumberFormat('es-DO').format(n)

/** `2026-12` → «diciembre 2026». El día 15 evita que la zona horaria lo cambie de mes. */
const nombreDeMes = (mes: string) =>
  new Intl.DateTimeFormat('es-DO', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${mes}-15T12:00:00Z`))

function Cifra({ titulo, valor, nota, href }: { titulo: string; valor: number; nota: string; href?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 print:border-black">
      <p className="text-overline">{titulo}</p>
      <p className="mt-1 text-h1 tabular-nums text-foreground">{fmt(valor)}</p>
      <p className="mt-1 text-caption">{nota}</p>
      {href && valor > 0 && (
        <Link href={href} className="mt-2 inline-block text-small font-semibold text-primary underline print:hidden">
          Ver quiénes
        </Link>
      )}
    </div>
  )
}

export function PanelMensualRetencion({ panel, prefs, negocio }: { panel: PanelMensual; prefs: RegionalPrefs | null; negocio: string }) {
  const mostradas = panel.sinRenovar.length
  return (
    <>
      <section className="space-y-4">
        <SectionHeader title="Este mes" description="Cómo están tus membresías hoy." />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 print:grid-cols-3">
          <Cifra titulo="Membresías activas" valor={panel.activas} nota="Vigentes hoy" />
          <Cifra titulo="Vencen en 7 días" valor={panel.porVencer7} nota="Todavía a tiempo de renovar" href="/admin/riesgo?sinVisitas=0&vence=7" />
          <Cifra
            titulo="Se vencieron este mes"
            valor={panel.vencidasEsteMes}
            nota={panel.vencidasEsteMes === 1 ? 'Persona sin renovar' : 'Personas sin renovar'}
          />
        </div>
      </section>

      <section className="space-y-4">
        <SectionHeader
          title="A quién contactar"
          description={
            panel.totalSinRenovar > mostradas
              ? `Las ${fmt(mostradas)} más recientes de ${fmt(panel.totalSinRenovar)} personas que vencieron en los últimos ${DIAS_SIN_RENOVAR} días y no renovaron.`
              : `Personas cuya membresía venció en los últimos ${DIAS_SIN_RENOVAR} días y que no han renovado.`
          }
        />
        <Tabla
          caption="Membresías vencidas sin renovar"
          claveDe={(f) => f.clienteId}
          filas={panel.sinRenovar}
          vacio={{ titulo: 'Nadie por contactar', descripcion: `No hay membresías sin renovar en los últimos ${DIAS_SIN_RENOVAR} días.` }}
          columnas={[
            {
              clave: 'nombre',
              encabezado: 'Cliente',
              celda: (f) => (
                <div>
                  <p className="font-medium text-foreground">{f.nombre}</p>
                  <p className="text-caption">{f.telefono ?? 'Sin teléfono'}</p>
                  {f.pagoPorRevisar && <p className="text-caption font-semibold text-warning">Envió un pago: revísalo antes</p>}
                </div>
              ),
            },
            { clave: 'plan', encabezado: 'Plan', valor: (f) => f.plan, prioridad: 2 },
            { clave: 'vencio', encabezado: 'Venció', valor: (f) => formatDate(f.vencio, prefs) },
            {
              clave: 'acciones',
              encabezado: 'Acciones',
              alineacion: 'derecha',
              celda: (f) => {
                const wa = enlaceWhatsApp(
                  f.telefono,
                  `Hola ${f.nombre.split(' ')[0]}, te escribimos de ${negocio}. Tu membresía ${f.plan} venció y queremos verte de vuelta. ¿Te ayudamos a renovarla?`
                )
                return (
                  <div className="flex items-center justify-end gap-1">
                    {wa && (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Escribir a ${f.nombre} por WhatsApp`}
                        aria-label={`Escribir a ${f.nombre} por WhatsApp`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </a>
                    )}
                    <Link
                      href={`/admin/clientes/${f.clienteId}`}
                      title="Ver ficha"
                      aria-label={`Ver ficha de ${f.nombre}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </Link>
                  </div>
                )
              },
            },
          ]}
        />
      </section>

      <section className="space-y-4">
        <SectionHeader title="Mes a mes" description="Renovaciones y visitas con membresía de los últimos seis meses." />
        <Tabla
          caption="Renovaciones y visitas por mes"
          claveDe={(f) => f.mes}
          filas={panel.meses}
          formato={{ numero: fmt }}
          columnas={[
            { clave: 'mes', encabezado: 'Mes', valor: (f) => nombreDeMes(f.mes) },
            {
              clave: 'renovaciones',
              encabezado: 'Renovaciones',
              alineacion: 'derecha',
              // Antes del primer registro no hay dato: un 0 diría «nadie renovó».
              valor: (f) => (panel.renovacionesDesde && f.mes >= panel.renovacionesDesde ? fmt(f.renovaciones) : '—'),
            },
            { clave: 'visitas', encabezado: 'Visitas', tipo: 'numero', valor: (f) => f.visitas },
          ]}
        />
        <p className="text-caption">
          «—» significa que de ese mes no hay registro de renovaciones.
        </p>
      </section>
    </>
  )
}
