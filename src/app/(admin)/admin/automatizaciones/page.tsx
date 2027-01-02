import Link from 'next/link'
import { Cake, Clock, UserX, ShieldCheck, LayoutTemplate } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ADMIN_ROLES } from '@/types'
import { requireRole, puedeSeccion } from '@/lib/auth/guards'
import { EjecutarAutomatizaciones } from '@/components/admin/EjecutarAutomatizaciones'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { SinEmpresaActiva } from '@/components/admin/SinEmpresaActiva'
import { StatusBanner } from '@/components/ui/status-banner'
import { canalesDeEmpresa } from '@/modules/connect/canales'
import { ConexionIntegracion } from '@/components/connect/ConexionIntegracion'
import { AutomatizacionesNuevas, EjecutarAhora, FichaDeRegla, type FilaDeAutomatizacion } from '@/components/admin/marketing/Automatizaciones'
import { POR_PAGINA } from '@/components/admin/diario/piezas'
import { leerPaginacion } from '@/lib/paginacion'
import { zonaSegura } from '@/lib/zona-horaria'
import { texto } from '@/modules/admin/diario/nucleo'
import { getActividadDeReglas, getInstaladas, plantillasDisponibles } from '@/modules/admin/marketing/automatizaciones'
import { esDelEstado, inicioDelMes, reglaFija, REGLAS_FIJAS } from '@/modules/admin/marketing/nucleo'
import { CATEGORIA_LABELS } from '@/modules/admin/estrategiasUi'
import { normalizarBusqueda } from '@/modules/busqueda/normalizar'
import { entradaDeCatalogo } from '@/modules/connect/catalogo'
import { getRegionalPrefs } from '@/modules/empresas/regional'
import { getPlaybook } from '@/lib/automation'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'

export const dynamic = 'force-dynamic'

const REGLAS: {
  icon: LucideIcon
  chip: string
  titulo: string
  cuando: string
  accion: string
}[] = [
  {
    icon: Cake,
    chip: 'bg-pink-500/10 text-pink-600 dark:text-pink-400',
    titulo: 'Cumpleaños',
    cuando: 'El día del cumpleaños del cliente',
    accion: 'Le envía una felicitación invitándolo a revisar tus promociones (una vez al año).',
  },
  {
    icon: Clock,
    chip: 'bg-warning-soft text-warning-ink',
    titulo: 'Membresía por vencer',
    cuando: 'Cuando faltan 7 días o menos para el vencimiento',
    accion: 'Le recuerda renovar para no perder sus beneficios (una vez por vencimiento).',
  },
  {
    icon: UserX,
    chip: 'bg-muted text-foreground',
    titulo: 'Cliente inactivo',
    cuando: 'Cuando un cliente con membresía activa lleva 30 días sin visitas',
    accion: 'Le envía un incentivo para volver (máximo una vez al mes).',
  },
]

export default async function AutomatizacionesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireRole(ADMIN_ROLES)
  const companyId = user.metadata.companyId

  if (!companyId) {
    return <SinEmpresaActiva seccion="tus automatizaciones" />
  }
  if (await redisenoEncendido(user.email)) return <DisenoNuevo companyId={companyId} sp={await searchParams} />

  // Los canales los responde la MISMA función que consulta el motor en el
  // momento de actuar. Si un día las dos respuestas se separaran, esta
  // pantalla mentiría — por eso comparten la función, no la lógica copiada.
  const canales = await canalesDeEmpresa(companyId)
  const apagados = canales.filter((c) => c.estado === 'no_configurado')

  return (
    <div className="space-y-6">
      <PageHeader
        title="Automatizaciones"
        description="Avisos automáticos a tus clientes según su actividad. Son idempotentes: nunca se envían dos veces."
        action={
          <div className="flex items-center gap-2">
            <Button asChild variant="outline">
              <Link href="/admin/automatizaciones/plantillas">
                <LayoutTemplate className="mr-2 h-4 w-4" />
                Plantillas
              </Link>
            </Button>
            <EjecutarAutomatizaciones />
          </div>
        }
      />

      {/* ANTES QUE LAS REGLAS, LO QUE DE VERDAD SALE.
          Las acciones del motor DEGRADAN en silencio: una regla que manda un
          WhatsApp sin conector conectado se marca como correcta y registra la
          intención. Ese comportamiento es el bueno —una regla publicada no
          puede empezar a fallar porque falte una conexión— pero tiene un
          coste: quien la configuró cree que sus clientes reciben mensajes.
          Esto pone esa verdad delante, ANTES de configurar nada. */}
      {apagados.length > 0 && (
        <StatusBanner
          variant="warning"
          title={
            apagados.length === 1
              ? 'Hay un canal que no está enviando'
              : `Hay ${apagados.length} canales que no están enviando`
          }
        >
          Las reglas que usen {apagados.map((c) => c.nombre).join(', ')} se registrarán como
          hechas, pero tus clientes no recibirán nada hasta que los conectes.
        </StatusBanner>
      )}

      <ConexionIntegracion
        companyId={companyId}
        slug="whatsapp"
        volver="/admin/automatizaciones"
        proposito="Lo que hace que tus reglas envíen mensajes de verdad y no solo los anoten."
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {REGLAS.map((r) => (
          <Card key={r.titulo}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <span className={`rounded-lg p-2 ${r.chip}`}>
                  <r.icon className="h-4 w-4" />
                </span>
                {r.titulo}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="text-muted-foreground">
                <span className="font-medium text-foreground">Cuándo:</span>{' '}
                {r.cuando}
              </p>
              <p className="text-muted-foreground">
                <span className="font-medium text-foreground">Qué hace:</span>{' '}
                {r.accion}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <StatusBanner
        variant="success"
        icon={ShieldCheck}
        title="También corren solas todos los días"
      >
        Las reglas se ejecutan automáticamente una vez al día. El botón
        &quot;Ejecutar ahora&quot; solo adelanta el envío de los avisos pendientes.
      </StatusBanner>
    </div>
  )
}

async function DisenoNuevo({ companyId, sp }: { companyId: string; sp: Record<string, string | undefined> }) {
  if (sp.ver === 'ejecutar') return <EjecutarAhora />
  const fallo = (que: string) => (e: unknown) => {
    console.error(`[admin-automatizaciones] ${que}`, e)
    return null
  }
  const zona = zonaSegura((await getRegionalPrefs(companyId))?.zonaHoraria)
  const mes = inicioDelMes(new Date(), zona)
  const regla = reglaFija(sp.regla)
  if (regla) {
    const actividad = await getActividadDeReglas(companyId, mes).catch(fallo('actividad'))
    return <FichaDeRegla r={regla} actividad={actividad?.[regla.clave] ?? null} cuando={(d) => d.toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short', timeZone: zona })} />
  }
  const [actividad, instaladas, canales, whatsapp, abreIntegraciones] = await Promise.all([
    getActividadDeReglas(companyId, mes).catch(fallo('actividad')),
    getInstaladas(companyId, mes).catch(fallo('instaladas')),
    canalesDeEmpresa(companyId).catch(fallo('canales')),
    entradaDeCatalogo(companyId, 'whatsapp').catch(fallo('whatsapp')),
    puedeSeccion('integraciones'),
  ])
  const filtros = { q: texto(sp.q) || undefined, estado: texto(sp.estado) || undefined }
  const busca = normalizarBusqueda(filtros.q ?? '')
  const filas: FilaDeAutomatizacion[] = [
    ...REGLAS_FIJAS.map((r) => ({ clave: r.clave, nombre: r.nombre, detalle: r.detalle, estado: 'PUBLISHED', esteMes: actividad?.[r.clave].esteMes ?? null })),
    ...(instaladas ?? []).map((i) => ({ clave: i.id, nombre: i.nombre, detalle: getPlaybook(i.plantilla)?.objective ?? '', estado: i.estado, esteMes: i.estado === 'DRAFT' ? null : i.esteMes, plantilla: i.plantilla })),
    // Sin saber cuáles están instaladas no se ofrece instalar ninguna.
    ...(instaladas ? plantillasDisponibles(instaladas).map((p) => ({ clave: p.id, nombre: p.name, detalle: CATEGORIA_LABELS[p.category], estado: 'DISPONIBLE', esteMes: null, plantilla: p.id })) : []),
  ]
  return (
    <AutomatizacionesNuevas
      filas={filas.filter((f) => esDelEstado(f.estado, filtros.estado) && normalizarBusqueda(f.nombre).includes(busca))}
      filtros={filtros}
      paginacion={leerPaginacion(sp, POR_PAGINA)}
      pendientes={(canales ?? [])
        .filter((c) => c.estado === 'no_configurado')
        .map((c) => ({
          nombre: c.nombre,
          // El texto de `canales.ts` dice «más abajo»: es de la pantalla de Integraciones y aquí no hay nada debajo.
          detalle: c.clave === 'email' && c.comoEncenderlo ? c.comoEncenderlo : 'Las reglas que lo usan se anotan, pero no llegan a nadie.',
          href: !abreIntegraciones
            ? null
            : c.clave === 'whatsapp' && whatsapp?.accion
              ? `${whatsapp.ruta}?volver=${encodeURIComponent('/admin/automatizaciones')}`
              : c.clave === 'webhook'
                ? '/admin/integraciones/desarrolladores'
                : null,
        }))}
    />
  )
}
