import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Tabla } from '@/components/ui/tabla'
import { Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { conEmpresa } from '@/lib/tenant'
import type { Parametros } from '@/modules/admin/diario/nucleo'
import { contextoDeReporte } from '@/modules/admin/reportes/contexto'
import { comoSeCobra, cuantos, uno } from '@/modules/admin/reportes/nucleo'
import { AYUDA_ESTADO, BADGE_ESTADO_CUENTA, ETIQUETA_CICLO, ETIQUETA_ESTADO, ETIQUETA_MODELO, ETIQUETA_TIPO_ASIENTO, etiquetaDePeriodo } from '@/modules/billing/formato'
import { listarAsientosEnTx, listarCortesEnTx, resumenDeCuentaEnTx } from '@/modules/billing/queries'
import { Cabecera, Cifras, Paginas, SinNada } from '../diario/piezas'
import { Datos, Ojo } from './piezas'

const RUTA = '/admin/facturacion-membego'

/** «Dinero»: lo que el negocio le debe a Membego, cómo se le cobra y cada movimiento. La tarifa es la guardada en su cuenta. */
export async function Cuenta({ companyId, sp }: { companyId: string; sp: Parametros }) {
  const pagina = Math.max(1, Math.trunc(Number(uno(sp, 'pagina'))) || 1)
  const ctx = await contextoDeReporte(companyId, {})
  const d = await conEmpresa(companyId, async (tx) => ({ c: await resumenDeCuentaEnTx(tx, companyId), libro: await listarAsientosEnTx(tx, companyId, { pagina }), cortes: await listarCortesEnTx(tx, companyId, 12) })).catch((e) => {
    console.error('[admin-facturacion-membego]', e)
    return null
  })
  if (!d) {
    return (
      <div className="emp-pantalla">
        <Cabecera titulo="Dinero" />
        <SinNada>No se pudo cargar tu cuenta. Intenta de nuevo en un momento.</SinNada>
      </div>
    )
  }
  const { c, libro, cortes } = d
  const rd = (v: string | number) => ctx.dinero(Number(v))
  const saldo = Number(c.saldo)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Dinero" />
      <Cifras
        etiqueta="Tu cuenta en cifras"
        datos={[
          ['Estado', ETIQUETA_ESTADO[c.status]],
          [saldo < 0 ? 'Saldo a tu favor' : 'Debes a Membego', rd(Math.abs(saldo))],
          ...(c.usoDelLimite === null
            ? []
            : ([
                ['Límite de crédito', rd(c.creditLimit)],
                ['Usado del límite', `${c.usoDelLimite} %`],
              ] as const)),
          ...(c.graceUntil ? [['Plazo hasta el', ctx.fecha(c.graceUntil)] as const] : []),
        ]}
      />
      <Tarjeta id="tu-cuenta" titulo="Tu cuenta con Membego" accion={saldo <= 0 && c.status === 'ACTIVE' ? <Badge variant="success">Al día</Badge> : <Badge variant={BADGE_ESTADO_CUENTA[c.status]}>{ETIQUETA_ESTADO[c.status]}</Badge>}>
        <p>{comoSeCobra(c.feeModel, Number(c.percentageRate), rd(c.cpaAmount))} Cobras tú directamente al cliente.</p>
        {c.status === 'ACTIVE' ? null : <Ojo titulo={AYUDA_ESTADO[c.status]}>{c.holdManual && c.statusReason ? `Motivo: ${c.statusReason}` : null}</Ojo>}
      </Tarjeta>
      <div className="emp-cols">
        <Datos
          id="como-se-cobra"
          titulo="Cómo se te cobra"
          datos={[
            ['Modelo', ETIQUETA_MODELO[c.feeModel as keyof typeof ETIQUETA_MODELO]],
            c.feeModel === 'PERCENTAGE' ? null : ['Por pedido', rd(c.cpaAmount)],
            c.feeModel === 'CPA_FIXED' ? null : ['Porcentaje', `${Number(c.percentageRate)} %`],
            ['Ciclo', ETIQUETA_CICLO[c.billingCycle as keyof typeof ETIQUETA_CICLO]],
          ]}
        >
          <p className="emp-mut">Se cobra por pedido completado. Si dudas de un cobro, escríbenos con el código del pedido.</p>
        </Datos>
      </div>
      <Tarjeta id="estados" titulo="Estados de cuenta">
        {cortes.length ? (
          <Tabla
            caption="Estados de cuenta por periodo"
            filas={cortes}
            claveDe={(x) => x.id}
            columnas={[
              { clave: 'periodo', encabezado: 'Período', celda: (x) => etiquetaDePeriodo(x.periodStart, x.periodEnd) },
              { clave: 'abrio', encabezado: 'Abrió con', alineacion: 'derecha', celda: (x) => rd(x.openingBalance) },
              { clave: 'pedidos', encabezado: 'Pedidos', alineacion: 'derecha', celda: (x) => cuantos(x.totalOrders) },
              { clave: 'ventas', encabezado: 'Ventas', alineacion: 'derecha', celda: (x) => rd(x.totalGmv) },
              { clave: 'comisiones', encabezado: 'Comisiones', alineacion: 'derecha', celda: (x) => rd(Number(x.totalCommissions) + Number(x.reversals) + Number(x.adjustments)) },
              { clave: 'pagos', encabezado: 'Pagos y créditos', alineacion: 'derecha', celda: (x) => rd(Number(x.payments) + Number(x.credits)) },
              { clave: 'debe', encabezado: 'Debe al cierre', alineacion: 'derecha', celda: (x) => <b>{rd(x.amountDue)}</b> },
              { clave: 'estado', encabezado: 'Estado', celda: (x) => (Number(x.amountDue) <= 0 ? <Badge variant="success">Al día</Badge> : <Badge variant="warning">Con saldo</Badge>) },
            ]}
          />
        ) : (
          <SinNada>Todavía no hay estados de cuenta. Se emiten al cerrar cada período.</SinNada>
        )}
      </Tarjeta>
      <Tarjeta id="movimientos" titulo="Movimientos de la cuenta">
        {libro.filas.length ? (
          <Tabla
            caption="Movimientos de la cuenta, del más reciente al más antiguo"
            filas={libro.filas}
            claveDe={(a) => a.id}
            columnas={[
              { clave: 'movimiento', encabezado: 'Movimiento', celda: (a) => ETIQUETA_TIPO_ASIENTO[a.type] },
              { clave: 'fecha', encabezado: 'Fecha', celda: (a) => ctx.fechaHora(a.createdAt) },
              {
                clave: 'referencia',
                encabezado: 'Referencia',
                celda: (a) =>
                  a.pedidoCodigo && a.pedidoId ? <Link href={`/admin/pedidos-membego/${a.pedidoId}`}>{a.pedidoCodigo}</Link> : [a.pedidoCodigo, a.referenceType === 'PAYMENT' ? a.referenceId : null, a.reason].filter(Boolean).join(', '),
              },
              { clave: 'monto', encabezado: 'Monto', alineacion: 'derecha', celda: (a) => <b>{rd(a.amount)}</b> },
              { clave: 'saldo', encabezado: 'Saldo', alineacion: 'derecha', celda: (a) => rd(a.balance) },
            ]}
          />
        ) : (
          <SinNada>Todavía no hay movimientos en la cuenta.</SinNada>
        )}
      </Tarjeta>
      <Paginas ruta={RUTA} parametros={{}} paginacion={{ pagina: libro.pagina, tamano: 25, saltar: (libro.pagina - 1) * 25, tomar: 25 }} total={libro.total} que="movimientos" />
    </div>
  )
}
