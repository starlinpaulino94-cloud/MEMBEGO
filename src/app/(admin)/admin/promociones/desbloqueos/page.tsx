import Link from 'next/link'
import { ADMIN_ROLES } from '@/types'
import { requireRole } from '@/lib/auth/guards'
import { requireCompanyContext } from '@/lib/auth/company-context'
import { listarReglas } from '@/modules/desbloqueos/queries'
import { alternarRegla, eliminarRegla } from '@/modules/desbloqueos/actions'
import { describirRegla } from '@/modules/desbloqueos/reglas'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { EmptyState } from '@/components/system/EmptyState'
import { EstadoChip } from '@/components/ui/estado-chip'
import { Unlock, Plus, ArrowLeft } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function DesbloqueosPage() {
  const user = await requireRole(ADMIN_ROLES)
  const companyId = await requireCompanyContext(user)
  const reglas = await listarReglas(companyId)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Desbloqueos"
        description="Cuando un cliente adquiere o usa una promoción, otra se le desbloquea sola. Sirve con promociones de cualquier tipo."
        back={
          <Link
            href="/admin/promociones"
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Promociones
          </Link>
        }
        action={
          <Link href="/admin/promociones/desbloqueos/nueva">
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Nueva regla
            </Button>
          </Link>
        }
      />

      {reglas.length === 0 ? (
        <EmptyState
          icon={Unlock}
          title="Crea tu primera regla de desbloqueo"
          description="Por ejemplo: quien canjea su primer lavado recibe un segundo lavado con descuento."
          action={
            <Link href="/admin/promociones/desbloqueos/nueva">
              <Button>Nueva regla</Button>
            </Link>
          }
        />
      ) : (
        <ul className="space-y-3">
          {reglas.map((r) => {
            const e = r.embudo
            const total = Object.values(e).reduce((a, b) => a + b, 0)
            const habilita = r.accion === 'HABILITAR'
            const entregados = e.ENTREGADO ?? 0
            const habilitados = (e.HABILITADO ?? 0) + (e.USADO ?? 0)
            const adquirieron = e.USADO ?? 0
            return (
              <li key={r.id}>
                <Card className={r.activo ? '' : 'opacity-70'}>
                  <CardContent className="space-y-3 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground">{r.nombre}</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {describirRegla({
                            origenTitulo: r.origenPromocion.titulo,
                            destinoTitulo: r.destinoPromocion.titulo,
                            evento: r.evento,
                            eventoN: r.eventoN,
                            accion: r.accion,
                            retrasoDias: r.retrasoDias,
                            plazoDias: r.plazoDias,
                          })}
                        </p>
                      </div>
                      <EstadoChip tono={r.activo ? 'exito' : 'neutro'}>
                        {r.activo ? 'Activa' : 'Pausada'}
                      </EstadoChip>
                    </div>

                    <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
                      <div>
                        <dt className="inline">Clientes alcanzados: </dt>
                        <dd className="inline font-medium text-foreground">{total}</dd>
                      </div>
                      {habilita ? (
                        <>
                          <div>
                            <dt className="inline">La desbloquearon: </dt>
                            <dd className="inline font-medium text-foreground">{habilitados}</dd>
                          </div>
                          <div>
                            <dt className="inline">La adquirieron: </dt>
                            <dd className="inline font-medium text-foreground">{adquirieron}</dd>
                          </div>
                          {(e.VENCIDO ?? 0) > 0 && (
                            <div>
                              <dt className="inline">Dejaron vencer: </dt>
                              <dd className="inline font-medium text-foreground">{e.VENCIDO}</dd>
                            </div>
                          )}
                        </>
                      ) : (
                        <div>
                          <dt className="inline">Beneficio entregado: </dt>
                          <dd className="inline font-medium text-foreground">{entregados}</dd>
                        </div>
                      )}
                      {(e.PENDIENTE ?? 0) > 0 && (
                        <div>
                          <dt className="inline">Esperando su fecha: </dt>
                          <dd className="inline font-medium text-foreground">{e.PENDIENTE}</dd>
                        </div>
                      )}
                      {(e.ERROR ?? 0) > 0 && (
                        <div>
                          <dt className="inline">Con error: </dt>
                          <dd className="inline font-medium text-foreground">{e.ERROR}</dd>
                        </div>
                      )}
                      {r.cupoMaximo !== null && (
                        <div>
                          <dt className="inline">Tope: </dt>
                          <dd className="inline font-medium text-foreground">{r.cupoMaximo}</dd>
                        </div>
                      )}
                    </dl>

                    <div className="flex gap-2">
                      <form action={alternarRegla}>
                        <input type="hidden" name="id" value={r.id} />
                        <Button type="submit" variant="outline" size="sm">
                          {r.activo ? 'Pausar' : 'Reanudar'}
                        </Button>
                      </form>
                      <form action={eliminarRegla}>
                        <input type="hidden" name="id" value={r.id} />
                        <Button type="submit" variant="ghost" size="sm">
                          Eliminar
                        </Button>
                      </form>
                    </div>
                  </CardContent>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
