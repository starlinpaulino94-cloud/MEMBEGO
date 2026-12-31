import Link from 'next/link'
import { Lista, Pantalla } from '@/components/cliente/cuenta/piezas'
import { Vacio } from '@/components/cliente/descubrir/ExplorarNuevo'
import { cuandoFue, destinoDelPago, SELLO_DE_PAGO, type PagoMio } from '@/modules/cliente/actividad-nucleo'
import { Datos, NegocioConLogo, Sello } from './piezas'

export interface AvisoDelBanco {
  readonly titulo: string
  readonly texto: string
  readonly bien: boolean
}

/** «Pagos y comprobantes» de la demo. `tarjetas` y `pagos` en `null` = no se pudieron leer: no se dice que no hay. */
export function PagosNuevos({ pagos, tarjetas, aviso }: { pagos: readonly PagoMio[] | null; tarjetas: number | null; aviso: AvisoDelBanco | null }) {
  const ahora = new Date()
  return (
    <Pantalla clave="pagos" titulo="Pagos y comprobantes" volver="/cliente/menu/opciones">
      {aviso ? (
        <div role="status" className={`des-aviso ${aviso.bien ? 'des-bien' : 'des-amarillo'}`}>
          <h2>{aviso.titulo}</h2>
          <p>{aviso.texto}</p>
        </div>
      ) : null}
      <Lista filas={[{ href: '/cliente/ajustes/tarjetas', titulo: 'Mis tarjetas', nota: tarjetas === null ? null : `${tarjetas} ${tarjetas === 1 ? 'guardada' : 'guardadas'}` }]} />
      <h2 className="des-sec">Tus pagos</h2>
      {pagos === null ? <p className="des-aviso des-amarillo">No pudimos cargar tus pagos. Vuelve a abrir esta pantalla en un momento.</p> : null}
      {pagos?.length === 0 ? <Vacio texto="Todavía no tienes pagos" /> : null}
      {pagos && pagos.length > 0 ? (
        <ul className="des-c act-lista" aria-label="Tus pagos">
          {pagos.map((p) => (
            <li key={p.ref}>
              <Link href={destinoDelPago(p)} className="act-fila" data-testid="mi-pago">
                <span className="des-x">
                  <b>{p.concepto}</b>
                  <span className="ini-mut">
                    {p.negocio.nombre}, {cuandoFue(p.fecha, ahora)}
                  </span>
                </span>
                <span className="act-monto">
                  {p.monto ? <b>{p.monto}</b> : null}
                  <Sello estado={SELLO_DE_PAGO[p.estado]} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </Pantalla>
  )
}

/** «Detalle del pago». */
export function PagoNuevo({ p }: { p: PagoMio }) {
  const rechazado = p.estado === 'RECHAZADO'
  return (
    <Pantalla clave="pago" titulo="Detalle del pago" volver="/cliente/pagos">
      <div className="act-papel">
        <div className="des-entre-filas">
          <NegocioConLogo negocio={p.negocio} />
          <Sello estado={SELLO_DE_PAGO[p.estado]} />
        </div>
        {p.monto ? <b className="des-precio">{p.monto}</b> : null}
        <Datos
          filas={[
            ['Pagaste', p.concepto],
            ['Fecha', cuandoFue(p.fecha, new Date())],
            ['Con', p.con],
            ['Recibo', p.recibo],
          ]}
        />
      </div>
      {rechazado ? <p className="des-aviso act-fuerte">{p.motivo?.trim() || 'No pudimos confirmar tu pago.'}</p> : null}
      {p.otro ? (
        <Link href={p.otro} className="des-cta">
          Enviar otro comprobante
        </Link>
      ) : null}
      {p.documento ? (
        <Link href={p.documento.href} className="des-cta">
          {p.documento.tipo === 'factura' ? 'Ver factura' : 'Ver comprobante'}
        </Link>
      ) : null}
      {p.estado === 'EN_REVISION' ? <p className="ini-mut">Te avisamos cuando {p.ref.startsWith('s-') ? 'Membego' : 'el negocio'} lo confirme.</p> : null}
    </Pantalla>
  )
}
