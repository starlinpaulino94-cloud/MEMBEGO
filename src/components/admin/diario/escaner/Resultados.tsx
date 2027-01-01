'use client'

import Link from 'next/link'
import { startTransition, useActionState, useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { PonerPlaca } from '@/components/membresia/PonerPlaca'
import { confirmarOEncolar, serviciosSugeridos, type EncolarVisita, type EstadoConCola } from '@/components/scanner/visita'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Textarea } from '@/components/ui/textarea'
import { confirmarCanjeRegalo } from '@/modules/ofertas/canjeActions'
import { completarPedidoPorQr } from '@/modules/orders/escaner-actions'
import type { PedidoQrLookup } from '@/modules/orders/escaner'
import { ETIQUETA_NIVEL, formatearMonto } from '@/modules/orders/formato'
import { confirmarCanjePromocion } from '@/modules/promociones/canjeActions'
import { TEXTO_DE_ERROR, type CodigoDeError } from '@/modules/scanner/errores'
import { ESTADO_DE_OPERACION, SELLO_DE_ERROR, quedan, usosDelRegalo } from '@/modules/scanner/resultado-nuevo'
import type { TransaccionScanInfo } from '@/modules/transacciones/actions'
import { registrarImpresion, type ClienteLookup, type PromoCompraLookup, type RegaloLookup } from '@/modules/visitas/actions'
import { Aviso, Datos, Resultado, Seguir, Terminado, useImpresion } from './piezas'

export interface Sucursal {
  id: string
  nombre: string
}
interface Salidas {
  alSeguir: () => void
  alVolver: () => void
}

const dia = (iso: string | null) => (iso ? new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)) : null)
const diaYHora = (iso: string) => new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

/** Manda el formulario a mano: con `action` a secas, React borra lo escrito aunque la acción haya fallado. */
const alEnviar = (enviar: (datos: FormData) => void) => (e: React.FormEvent<HTMLFormElement>) => {
  e.preventDefault()
  const datos = new FormData(e.currentTarget)
  startTransition(() => enviar(datos))
}

function Confirmar({ enviando, children }: { enviando: boolean; children: string }) {
  return (
    <Button type="submit" className="emp-cta" disabled={enviando} aria-busy={enviando}>
      {enviando ? <Loader2 className="animate-spin" aria-hidden /> : null}
      {children}
    </Button>
  )
}

function ElegirSucursal({ sucursales }: { sucursales: Sucursal[] }) {
  if (sucursales.length === 0) return null
  return (
    <label className="emp-fl">
      Sucursal
      <SelectNativo name="sucursalId" defaultValue={sucursales.length === 1 ? sucursales[0].id : ''}>
        <option value="">Sin indicar</option>
        {sucursales.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nombre}
          </option>
        ))}
      </SelectNativo>
    </label>
  )
}

/** Un código que existe pero no sirve ahora, o que no existe. */
export function NoSePuede({ codigo, mensaje, alSeguir, alVolver }: { codigo: CodigoDeError | null; mensaje: string } & Salidas) {
  const clave = codigo ?? 'INTERNAL'
  const { titulo, queHacer } = TEXTO_DE_ERROR[clave]
  return (
    <Resultado titulo="No se puede usar" alVolver={alVolver} acciones={<Seguir alSeguir={alSeguir} alVolver={alVolver} />}>
      <Datos titulo={titulo} sello={SELLO_DE_ERROR[clave]} datos={[]}>
        <p role="alert">{mensaje}</p>
        <p className="emp-mut">{queHacer}</p>
      </Datos>
    </Resultado>
  )
}

export function ResultadoDeVisita({ cliente, sucursales, encolar, puedeVerClientes, alSeguir, alVolver }: { cliente: ClienteLookup; sucursales: Sucursal[]; encolar: EncolarVisita; puedeVerClientes: boolean } & Salidas) {
  const accion = useCallback((previo: EstadoConCola, datos: FormData) => confirmarOEncolar(previo, datos, encolar, cliente.nombre), [encolar, cliente.nombre])
  const [estado, enviar, enviando] = useActionState(accion, {} as EstadoConCola)
  const [conPlaca, setConPlaca] = useState(!cliente.faltaPlaca)
  const placaGuardada = useCallback(() => setConPlaca(true), [])
  const atendido = useRef(false)

  useEffect(() => {
    if (atendido.current) return
    if (estado.visitId) {
      atendido.current = true
      void registrarImpresion(estado.visitId).catch(() => undefined)
    }
    // Nunca «registrada»: esa visita todavía no existe en el servidor.
    if (estado.encolada) {
      atendido.current = true
      toast.info('Sin conexión. La visita se enviará sola en cuanto vuelva la red.')
      alSeguir()
    }
  }, [estado, alSeguir])

  const usos = (n: number) => (cliente.esIlimitado ? 'Sin límite' : `${n} de ${cliente.lavadosIncluidos}`)
  if (estado.success) {
    const hecho = estado.restantes ?? 0
    return (
      <Terminado
        titulo="Uso registrado"
        texto={cliente.esIlimitado ? 'Su plan no tiene límite de usos.' : quedan(hecho)}
        datos={[
          ['Cliente', cliente.nombre],
          ['Plan', cliente.planNombre],
          ['Servicio', estado.servicio],
          ['Número de transacción', estado.codigo],
          ['Ticket', estado.ticketNumero],
          ['Usos restantes', usos(hecho)],
        ]}
        transaccionId={estado.transaccionId}
        ticket={estado.ticket}
        alSeguir={alSeguir}
        alVolver={alVolver}
      />
    )
  }

  const suyos = cliente.vehiculosMembresia ?? []
  const vehiculos = cliente.vehiculos ?? []
  const visitas = cliente.visitasRecientes ?? []
  const vencida = cliente.estado === 'VENCIDA'
  return (
    <Resultado titulo={cliente.puedeUsar ? 'Membresía válida' : 'No se puede usar'} alVolver={alVolver} acciones={cliente.puedeUsar ? null : <Seguir alSeguir={alSeguir} alVolver={alVolver} />}>
      {cliente.puedeUsar ? null : <Aviso tono="mal">{cliente.mensaje ?? 'No se puede registrar esta visita.'}</Aviso>}
      {(cliente.alertas ?? []).map((a) => (
        <Aviso key={a} tono="ojo">
          {a}
        </Aviso>
      ))}
      <div className="emp-cols">
        <Datos
          titulo={cliente.nombre}
          sello={cliente.puedeUsar ? undefined : vencida ? SELLO_DE_ERROR.MEMBERSHIP_EXPIRED : undefined}
          datos={[
            ['Plan', cliente.planNombre ?? 'Sin plan'],
            ['Usos restantes', usos(cliente.lavadosRestantes)],
            ['Vence', dia(cliente.fechaVencimiento)],
            ['Total visitas', cliente.totalVisitas],
            ['Último uso', dia(cliente.ultimoUso) ?? 'Primera vez'],
            ['Beneficios incluidos', (cliente.planBeneficios ?? []).join(', ')],
            ['Vehículo de la membresía', suyos.map((v) => v.label).join(', ')],
          ]}
        >
          {vencida && puedeVerClientes ? (
            <div className="emp-acciones">
              <Button asChild variant="secondary">
                <Link href={`/admin/clientes/${cliente.clienteId}`}>Renovar</Link>
              </Button>
            </div>
          ) : null}
        </Datos>
        <section className="emp-k">
          <h2>Últimas visitas</h2>
          {visitas.length === 0 ? (
            <p className="emp-mut">Todavía no tiene visitas.</p>
          ) : (
            <ul>
              {visitas.map((v) => (
                <li key={v.id} className="emp-li">
                  <span>
                    <b>{v.servicio}</b>
                    <small>{diaYHora(v.fecha)}</small>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {!cliente.puedeUsar ? null : !conPlaca ? (
        <PonerPlaca membershipId={cliente.membershipId ?? ''} ayuda="Falta la placa de este vehículo. Escríbela antes del primer lavado." alGuardar={placaGuardada} />
      ) : (
        <form className="emp-form-suelto" onSubmit={alEnviar(enviar)}>
          <input type="hidden" name="membershipId" value={cliente.membershipId ?? ''} />
          <input type="hidden" name="qrTokenId" value={cliente.qrTokenId ?? ''} />
          <section className="emp-k emp-form">
            <h2>Registrar visita</h2>
            <div className="emp-dos">
              <label className="emp-fl">
                Servicio
                <SelectNativo name="servicio" defaultValue="" required>
                  <option value="" disabled>
                    Elige el servicio
                  </option>
                  {serviciosSugeridos(cliente).map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </SelectNativo>
              </label>
              {vehiculos.length > 0 ? (
                <label className="emp-fl">
                  Vehículo
                  <SelectNativo name="vehiculoId" defaultValue={suyos.length === 1 ? suyos[0].id : ''}>
                    <option value="">Sin indicar</option>
                    {vehiculos.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                        {suyos.length > 0 && !suyos.some((s) => s.id === v.id) ? ', no es el de la membresía' : ''}
                      </option>
                    ))}
                  </SelectNativo>
                </label>
              ) : null}
              <ElegirSucursal sucursales={sucursales} />
            </div>
            <label className="emp-fl">
              Observaciones
              <Textarea name="notas" rows={2} placeholder="Opcional" />
            </label>
          </section>
          {estado.error ? <Aviso tono="mal">{estado.error}</Aviso> : null}
          <Confirmar enviando={enviando}>Confirmar uso</Confirmar>
        </form>
      )}
    </Resultado>
  )
}

export function ResultadoDePromocion({ compra, sucursales, alSeguir, alVolver }: { compra: PromoCompraLookup; sucursales: Sucursal[] } & Salidas) {
  const [estado, enviar, enviando] = useActionState(confirmarCanjePromocion, {})
  if (estado.success) {
    const otra = estado.siguientePaso
    return (
      <Terminado
        titulo="Canje registrado"
        texto={`${estado.consumida ? 'Era el último uso: la promoción quedó consumida.' : `${quedan(estado.restantes ?? 0)} El cliente recibió un código nuevo.`}${otra ? ` Se desbloqueó «${otra.titulo}» en ${otra.companyName}: avísale, ya está en su app.` : ''}`}
        datos={[
          ['Promoción', compra.promoTitulo],
          ['Cliente', compra.nombre],
          ['Número de transacción', estado.codigo],
          ['Ticket', estado.ticketNumero],
        ]}
        transaccionId={estado.transaccionId}
        ticket={estado.ticket}
        alSeguir={alSeguir}
        alVolver={alVolver}
      />
    )
  }
  return (
    <Resultado titulo={compra.puedeUsar ? 'Promoción válida para canje' : 'No se puede usar'} alVolver={alVolver} acciones={compra.puedeUsar ? null : <Seguir alSeguir={alSeguir} alVolver={alVolver} />}>
      {compra.puedeUsar ? null : <Aviso tono="mal">{compra.mensaje ?? 'No se puede canjear esta promoción.'}</Aviso>}
      {compra.alertas.map((a) => (
        <Aviso key={a} tono="ojo">
          {a}
        </Aviso>
      ))}
      <Datos
        titulo={compra.promoTitulo}
        datos={[
          ['Cliente', compra.nombre],
          ['Usos restantes', `${compra.usosRestantes} de ${compra.usosIncluidos}`],
          ['Vence', dia(compra.fechaVencimiento) ?? 'No vence'],
          ['Cupón', compra.codigo],
        ]}
      />
      {compra.puedeUsar ? (
        <form className="emp-form-suelto" onSubmit={alEnviar(enviar)}>
          <input type="hidden" name="compraId" value={compra.compraId} />
          <input type="hidden" name="qrTokenId" value={compra.qrTokenId} />
          <section className="emp-k emp-form">
            <h2>Confirmar canje</h2>
            <div className="emp-dos">
              <ElegirSucursal sucursales={sucursales} />
              <label className="emp-fl">
                Observaciones
                <Input name="notas" placeholder="Opcional" autoComplete="off" />
              </label>
            </div>
          </section>
          {estado.error ? <Aviso tono="mal">{estado.error}</Aviso> : null}
          <Confirmar enviando={enviando}>Registrar canje</Confirmar>
        </form>
      ) : null}
    </Resultado>
  )
}

export function ResultadoDeRegalo({ regalo, alSeguir, alVolver }: { regalo: RegaloLookup } & Salidas) {
  const [estado, enviar, enviando] = useActionState(confirmarCanjeRegalo, {})
  if (estado.success) {
    return (
      <Terminado
        titulo="Canje registrado"
        texto={`${quedan(estado.restantes ?? 0)} El cliente recibió un código nuevo.`}
        datos={[
          ['Regalo', regalo.titulo],
          ['Cliente', regalo.nombre],
          ['Usos', usosDelRegalo(estado.restantes ?? 0, regalo.usosPorPeriodo, regalo.periodo)],
          ['Ticket', estado.ticketNumero],
        ]}
        transaccionId={estado.transaccionId}
        alSeguir={alSeguir}
        alVolver={alVolver}
      />
    )
  }
  return (
    <Resultado titulo={regalo.puedeUsar ? 'Regalo válido para canje' : 'No se puede usar'} alVolver={alVolver} acciones={regalo.puedeUsar ? null : <Seguir alSeguir={alSeguir} alVolver={alVolver} />}>
      {regalo.puedeUsar ? null : <Aviso tono="mal">{regalo.mensaje ?? 'No se puede canjear este regalo.'}</Aviso>}
      <Datos
        titulo="Regalo VIP"
        datos={[
          ['Regalo', regalo.titulo],
          ['Cliente', regalo.nombre],
          ['Usos', usosDelRegalo(regalo.restantesPeriodo, regalo.usosPorPeriodo, regalo.periodo)],
          ['Válido hasta', dia(regalo.vigenciaHasta) ?? 'No vence'],
        ]}
      />
      {regalo.puedeUsar ? (
        <form className="emp-form-suelto" onSubmit={alEnviar(enviar)}>
          <input type="hidden" name="invitadoId" value={regalo.invitadoId} />
          <input type="hidden" name="qrTokenId" value={regalo.qrTokenId} />
          {estado.error ? <Aviso tono="mal">{estado.error}</Aviso> : null}
          <Confirmar enviando={enviando}>Registrar canje</Confirmar>
        </form>
      ) : null}
    </Resultado>
  )
}

export function ResultadoDePedido({ pedido, alSeguir, alVolver }: { pedido: PedidoQrLookup } & Salidas) {
  const [enviando, empezar] = useTransition()
  const [error, setError] = useState<string>()
  const [hecho, setHecho] = useState<{ code: string; nivel: string }>()
  const monto = formatearMonto(pedido.total, pedido.currency)

  if (hecho) {
    return (
      <Terminado
        titulo="Pedido entregado"
        texto="El pedido quedó cerrado."
        datos={[
          ['Pedido', hecho.code],
          ['Cliente', pedido.clienteNombre],
          ['Monto', monto],
          ['Verificación', ETIQUETA_NIVEL[hecho.nivel as keyof typeof ETIQUETA_NIVEL] ?? hecho.nivel],
        ]}
        alSeguir={alSeguir}
        alVolver={alVolver}
      />
    )
  }
  return (
    <Resultado titulo={pedido.puedeCerrar ? 'Pedido listo para entregar' : 'No se puede entregar'} alVolver={alVolver} acciones={pedido.puedeCerrar ? null : <Seguir alSeguir={alSeguir} alVolver={alVolver} />}>
      {pedido.puedeCerrar || !pedido.mensaje ? null : <Aviso tono="mal">{pedido.mensaje}</Aviso>}
      <Datos
        titulo={`Pedido Membego ${pedido.code}`}
        datos={[
          ['Cliente', pedido.clienteNombre],
          ['Oferta', pedido.oferta],
          ['Incluye un ajuste de', pedido.ajuste ? formatearMonto(pedido.ajuste, pedido.currency) : null],
          ['Monto', `${monto}, ${pedido.confirmado ? 'el cliente confirmó este monto' : 'el cliente todavía no lo confirmó'}`],
        ]}
      />
      <section className="emp-k">
        <h2>Lo que se entrega</h2>
        <ul aria-label="Lo que se entrega">
          {pedido.lineas.map((l, i) => (
            <li key={i} className="emp-li">
              <span>
                <b>{l.description}</b>
                <small>Cantidad: {l.quantity}</small>
              </span>
              <b>{formatearMonto(l.total, pedido.currency)}</b>
            </li>
          ))}
        </ul>
      </section>
      {error ? <Aviso tono="mal">{error}</Aviso> : null}
      {pedido.puedeCerrar ? (
        <section className="emp-k" aria-label="Entregar">
          <div className="emp-acciones">
            <Button
              disabled={enviando}
              aria-busy={enviando}
              onClick={() => {
                setError(undefined)
                empezar(async () => {
                  const r = await completarPedidoPorQr(pedido.token)
                  if (r.ok) setHecho({ code: r.code, nivel: r.nivel })
                  else setError(r.error)
                })
              }}
            >
              {enviando ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Entregar y cerrar pedido
            </Button>
          </div>
        </section>
      ) : null}
    </Resultado>
  )
}

/** Un código ya usado, o el del ticket: la operación tal como quedó, y su copia. */
export function ResultadoDeOperacion({ tx, esQrUsado, alSeguir, alVolver }: { tx: TransaccionScanInfo; esQrUsado: boolean } & Salidas) {
  const [motivo, setMotivo] = useState('')
  const { imprimir, imprimiendo, papel } = useImpresion(tx.id)
  const estado = ESTADO_DE_OPERACION[tx.estado] ?? ESTADO_DE_OPERACION.PENDING
  const cambio = tx.reversion ? (['Revertida', tx.reversion] as const) : tx.cancelacion ? (['Cancelada', tx.cancelacion] as const) : null
  return (
    <Resultado titulo={esQrUsado ? 'Código QR ya utilizado' : 'Consulta de transacción'} alVolver={alVolver} acciones={<Seguir alSeguir={alSeguir} alVolver={alVolver} />}>
      <Datos
        titulo={estado.texto}
        sello={{ texto: estado.sello, tono: estado.tono }}
        datos={[
          ['Número de transacción', tx.codigo],
          ['Ticket', tx.ticketNumero],
          ['Servicio aplicado', tx.servicio ?? tx.promocion ?? tx.beneficio],
          ['Membresía', tx.membresia],
          ['Cliente', tx.cliente],
          ['Vehículo', tx.vehiculo],
          ['Sucursal', tx.sucursal],
          ['Empleado que procesó', tx.empleado],
          ['Caja o dispositivo', tx.caja],
          ['Fecha', diaYHora(tx.fecha)],
          ['Impresiones del comprobante', tx.impresiones],
          ['Observaciones', tx.observaciones ?? 'Ninguna'],
        ]}
      >
        {cambio ? (
          <Aviso tono="mal">
            {cambio[0]} el {diaYHora(cambio[1].fecha)}
            {cambio[1].motivo ? `. Motivo: ${cambio[1].motivo}` : ''}
          </Aviso>
        ) : null}
        {tx.errorDetalle ? <Aviso tono="mal">{tx.errorDetalle}</Aviso> : null}
      </Datos>
      <section className="emp-k emp-form">
        <h2>Reimprimir comprobante (copia)</h2>
        <label className="emp-fl">
          Motivo de la reimpresión
          <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} placeholder="Opcional" autoComplete="off" />
        </label>
      </section>
      <Button className="emp-cta" disabled={imprimiendo} aria-busy={imprimiendo} onClick={() => imprimir(motivo.trim() || 'Reimpresión desde historial del QR')}>
        Reimprimir
      </Button>
      {papel}
    </Resultado>
  )
}
