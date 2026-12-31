import Link from 'next/link'
import { requireRole } from '@/lib/auth/guards'
import { getRegalosCliente } from '@/modules/regalos/queries'
import { getGiftCardsCliente, ESTADO_GIFTCARD_LABEL } from '@/modules/regalos/giftcards'
import { RegaloRecibidoCard, RegaloEnviadoCard } from '@/components/regalos/RegaloCards'
import { EmptyState } from '@/components/ui/empty-state'
import { Button } from '@/components/ui/button'
import { CreditCard, Gift, Send } from 'lucide-react'
import { SinEmpresaTodavia } from '@/components/cliente/SinEmpresaTodavia'
import { redisenoEncendido } from '@/modules/rediseno/interruptor'
import { RegalosNuevos } from '@/components/cliente/ganado/RegalosNuevos'
import { conEmpresa } from '@/lib/tenant'
import { ensureCodigoCorto } from '@/lib/referidos'
import { regalosPorAceptar } from '@/modules/cliente/ganado'
import { cosaRegalada, estadoDelRegalo, estadoDeTarjetaRegalo } from '@/modules/cliente/ganado-nucleo'
import { precioDePlan } from '@/modules/membresia/pantalla-nueva'

const fmtRD = (n: number) => `RD$${n.toLocaleString('es-DO', { minimumFractionDigits: 2 })}`

const GIFTCARD_CHIP: Record<string, string> = {
  PENDIENTE_PAGO: 'bg-warning/15 text-warning',
  ACTIVA: 'bg-success/15 text-success',
  AGOTADA: 'bg-muted text-muted-foreground',
  CANCELADA: 'bg-destructive/10 text-destructive',
}

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Regalos' }

/**
 * Regalos P2P · Fase R2 — centro de regalos del cliente: recibidos (aceptar/
 * rechazar antes de que expiren) y enviados (con cancelar si sigue pendiente).
 */
export default async function RegalosPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const user = await requireRole('CLIENTE')
  const clienteId = user.metadata.clienteId
  // Una cuenta de Membego que todavía no es cliente de ningún negocio. No
  // es un error ni una falta de permiso: es el primer día. Ver
  // `SinEmpresaTodavia`.
  if (!clienteId) {
    return <SinEmpresaTodavia que="regalos"
      detalle="Los regalos te los envían otros usuarios o los negocios a los que sigues." />
  }

  // La PERSONA, no la ficha activa: un regalo que le enviaron desde otro
  // negocio también es suyo, y si no aparece aquí expira sin que lo vea.
  const [{ recibidos, enviados }, { recibidas: gcRecibidas, compradas: gcCompradas }] =
    await Promise.all([
      getRegalosCliente(user.supabaseId).catch(() => ({
        recibidos: [],
        enviados: [],
        pendientesRecibidos: 0,
      })),
      getGiftCardsCliente(user.supabaseId).catch(() => ({ recibidas: [], compradas: [] })),
    ])
  const giftCards = [...gcRecibidas, ...gcCompradas]

  if (await redisenoEncendido(user.email)) {
    const { ver } = await searchParams
    const companyId = user.metadata.companyId
    const [codigo, empresa] = await Promise.all([
      ensureCodigoCorto(clienteId).catch(() => null),
      companyId ? conEmpresa(companyId, (tx) => tx.company.findUnique({ where: { id: companyId }, select: { name: true } })).catch(() => null) : null,
    ])
    const usables = gcRecibidas.filter((g) => g.estado === 'ACTIVA')
    return (
      <RegalosNuevos
        enviados={ver === 'enviados'}
        r={{
          porAceptar: regalosPorAceptar(recibidos),
          tarjetas: usables.map((g) => ({ id: g.id, de: g.contraparte, saldo: precioDePlan(g.saldo, 'DOP'), negocio: g.negocio, codigo: g.codigo, mensaje: g.mensaje })),
          recibidos: [
            ...gcRecibidas
              .filter((g) => g.estado !== 'ACTIVA')
              .map((g) => ({
                id: g.id,
                titulo: `Tarjeta de regalo de ${precioDePlan(g.monto, 'DOP')}`,
                linea: `De ${g.contraparte}, ${g.negocio}`,
                estado: estadoDeTarjetaRegalo(g.estado),
                comoPagar: null,
                pagar: null,
                cancelable: false,
              })),
            ...recibidos
              .filter((x) => x.estado !== 'PENDIENTE')
              .map((x) => ({ id: x.id, titulo: cosaRegalada(x), linea: `De ${x.contraparte}, ${x.negocio}`, estado: estadoDelRegalo(x), comoPagar: null, pagar: null, cancelable: false })),
          ],
          enviados: [
            ...gcCompradas.map((g) => ({
              id: g.id,
              titulo: `Tarjeta de regalo de ${precioDePlan(g.monto, 'DOP')}`,
              linea: `Para ${g.contraparte}, ${g.negocio}`,
              estado: estadoDeTarjetaRegalo(g.estado),
              comoPagar: g.estado === 'PENDIENTE_PAGO' ? { antes: `Di este código al pagar en ${g.negocio}:`, codigo: g.codigo } : g.estado === 'ACTIVA' ? { antes: 'Código', codigo: g.codigo, despues: `, le quedan ${precioDePlan(g.saldo, 'DOP')}` } : null,
              pagar: null,
              cancelable: false,
            })),
            ...enviados.map((x) => {
              const debe = x.espera === 'PAGO' && x.pago && !x.pago.pagado
              const enRevision = x.pago?.estado === 'EN_VALIDACION'
              return {
                id: x.id,
                titulo: cosaRegalada(x),
                linea: `Para ${x.contraparte}, ${x.negocio}`,
                estado: debe && enRevision ? { texto: 'Revisando tu pago', tono: 'va' as const } : estadoDelRegalo(x),
                comoPagar: debe && !enRevision && x.pago?.referencia ? { antes: `Di esta referencia al pagar en ${x.negocio}:`, codigo: x.pago.referencia } : null,
                pagar: debe && !enRevision ? (x.pago?.href ?? null) : null,
                cancelable: x.estado === 'PENDIENTE',
              }
            }),
          ],
          numero: codigo && empresa ? { codigo, negocio: empresa.name } : null,
        }}
      />
    )
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-h1 text-foreground">Regalos</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {/* "Lavados" era el vocabulario de un solo oficio en una pantalla
                que ve el cliente de cualquier negocio. */}
            Envía tus usos a tus amigos o acepta los que te enviaron.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="gap-2">
            <Link href="/cliente/regalos/giftcard">
              <CreditCard className="h-4 w-4" /> Gift card
            </Link>
          </Button>
          <Button asChild variant="outline" className="gap-2">
            <Link href="/cliente/regalos/regalar">
              <Gift className="h-4 w-4" /> Regalar promo o membresía
            </Link>
          </Button>
          <Button asChild className="gap-2">
            <Link href="/cliente/regalos/enviar">
              <Send className="h-4 w-4" /> Transferir mis usos
            </Link>
          </Button>
        </div>
      </header>

      {giftCards.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Gift cards
          </h2>
          {giftCards.map((g) => (
            <div
              key={g.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-card"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <CreditCard className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">
                  {g.rol === 'RECIBIDA' ? `De ${g.contraparte}` : `Para ${g.contraparte}`}
                  {' · '}
                  <span className="tabular-nums">{fmtRD(g.monto)}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {g.estado === 'ACTIVA'
                    ? `Saldo ${fmtRD(g.saldo)} · muestra el código al pagar`
                    : g.estado === 'PENDIENTE_PAGO' && g.rol === 'COMPRADA'
                      ? 'Paga citando el código para activarla'
                      : (ESTADO_GIFTCARD_LABEL[g.estado] ?? g.estado)}
                  {g.mensaje ? ` · “${g.mensaje}”` : ''}
                </p>
              </div>
              {(g.estado === 'ACTIVA' || (g.estado === 'PENDIENTE_PAGO' && g.rol === 'COMPRADA')) && (
                <code className="rounded-xl bg-muted px-3 py-1.5 font-mono text-sm font-bold tracking-widest text-foreground">
                  {g.codigo}
                </code>
              )}
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold uppercase ${GIFTCARD_CHIP[g.estado] ?? 'bg-muted text-muted-foreground'}`}
              >
                {ESTADO_GIFTCARD_LABEL[g.estado] ?? g.estado}
              </span>
            </div>
          ))}
        </section>
      )}

      {recibidos.length === 0 && enviados.length === 0 && giftCards.length === 0 ? (
        <EmptyState
          icon={<Gift className="h-7 w-7" />}
          title="Aún no tienes regalos"
          description="Comparte tu @ID MembeGo (está en tu perfil) para recibir, o envía tus usos a un amigo."
        />
      ) : (
        <>
          {recibidos.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Recibidos
              </h2>
              {recibidos.map((r) => (
                <RegaloRecibidoCard key={r.id} regalo={r} />
              ))}
            </section>
          )}
          {enviados.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Enviados
              </h2>
              {enviados.map((r) => (
                <RegaloEnviadoCard key={r.id} regalo={r} />
              ))}
            </section>
          )}
        </>
      )}
    </div>
  )
}
