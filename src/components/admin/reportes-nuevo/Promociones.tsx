import { Tabla } from '@/components/ui/tabla'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { requireSection } from '@/lib/auth/guards'
import { getReportePromociones } from '@/modules/reportes/promociones'
import { direccion, type Parametros } from '@/modules/admin/diario/nucleo'
import { contextoDeReporte, permisosDeReportes } from '@/modules/admin/reportes/contexto'
import { promocionesDelPeriodo } from '@/modules/admin/reportes/extras'
import { cuantos, enPorcentaje, parte, uno } from '@/modules/admin/reportes/nucleo'
import { FilaDeLista } from '../diario/piezas'
import { AvisosDelReporte, Barras, CifrasConCambio, Datos, DiaADia, ExportarReporte, FiltroDelPeriodo, MarcoDeReporte, Ojo } from './piezas'

const RUTA = '/admin/reportes/promociones'

export async function Promociones({ companyId, sp }: { companyId: string; sp: Parametros }) {
  const ctx = await contextoDeReporte(companyId, sp)
  const puede = await permisosDeReportes()
  if (uno(sp, 'ver') === 'exportar' && puede.exportar) return <ExportarReporte ctx={ctx} ruta={RUTA} destino={`${RUTA}/export`} />

  const [promociones, pagos, r, lista] = await Promise.all([
    requireSection('promociones'),
    requireSection('pagos'),
    getReportePromociones(companyId, ctx.rango, ctx.timeZone, { verFinancieros: puede.dinero }),
    promocionesDelPeriodo(companyId, ctx.rango, puede.dinero),
  ])
  const movidas = lista?.filter((p) => p.obtenidas > 0) ?? []
  const porValidar = r.esperando.enValidacion
  return (
    <MarcoDeReporte ctx={ctx} titulo="Reporte de promociones" exportar={puede.exportar ? direccion(RUTA, { ...ctx.periodo, ver: 'exportar' }) : null}>
      <CifrasConCambio
        ctx={ctx}
        etiqueta="El camino de una promoción"
        datos={[
          ['Adquiridas', cuantos(r.adquiridas.valor), r.adquiridas],
          ['Entregadas', cuantos(r.entregadas.valor), r.entregadas],
          ['Usadas en el mostrador', cuantos(r.usadas.valor), r.usadas],
          r.ingresos ? ['Dinero de promociones', ctx.dinero(r.ingresos.valor), r.ingresos] : null,
          ['De pedida a entregada', enPorcentaje(r.tasaEntrega)],
        ]}
      />
      <FiltroDelPeriodo ctx={ctx} ruta={RUTA} sp={sp} />
      <AvisosDelReporte ctx={ctx} incompleto={r.incompleto} />
      {porValidar > 0 ? (
        <Ojo titulo={`${cuantos(porValidar)} ${porValidar === 1 ? 'comprobante espera' : 'comprobantes esperan'} tu validación`} href={pagos ? '/admin/pagos' : undefined} ver="Ver las compras pendientes">
          Son clientes que ya pagaron y todavía no tienen su beneficio. Es de ahora mismo, no del periodo.
        </Ojo>
      ) : null}
      <Barras id="canjes" titulo="Canjes por promoción" vacio="Nadie usó una promoción de este periodo." datos={movidas.map((p) => [p.titulo, p.usadas] as const)} />
      {lista?.length ? (
        <Tarjeta>
          <ul aria-label="Tus promociones">
            {lista.map((p) => (
              <FilaDeLista
                key={p.id}
                delante={<FotoProducto src={p.foto} nombre="" sizes="49px" className="emp-mini" />}
                titulo={p.titulo}
                href={promociones ? `/admin/promociones/${p.id}` : undefined}
                detalle={`${cuantos(p.vistas)} ${p.vistas === 1 ? 'vista' : 'vistas'}, ${cuantos(p.obtenidas)} ${p.obtenidas === 1 ? 'obtenida' : 'obtenidas'}`}
                dato={p.obtenidas > 0 ? `${parte(p.usadas, p.obtenidas)} % canje` : undefined}
                sello={p.viva ? { texto: 'Activa', tono: 'success' } : { texto: 'Terminada', tono: 'secondary' }}
              />
            ))}
          </ul>
        </Tarjeta>
      ) : null}
      <DiaADia ctx={ctx} id="dia-a-dia" titulo="Adquisiciones y usos, día a día" serie={r.serie} valor={(p) => p.adquiridas + p.usadas} detalle={(p) => `${cuantos(p.adquiridas)} adquiridas, ${cuantos(p.usadas)} usadas`} nota="Cada columna suma adquiridas y usadas. En «Ver los datos» van por separado." />
      {movidas.length ? (
        <Tarjeta id="tira-mas" titulo="Qué promoción tira más">
          <Tabla
            caption="Qué promoción tira más"
            filas={movidas}
            claveDe={(p) => p.id}
            columnas={[
              { clave: 'titulo', encabezado: 'Promoción' },
              { clave: 'obtenidas', encabezado: 'Adquiridas', alineacion: 'derecha', celda: (p) => cuantos(p.obtenidas) },
              { clave: 'usadas', encabezado: 'Usadas', alineacion: 'derecha', celda: (p) => cuantos(p.usadas) },
              ...(puede.dinero ? [{ clave: 'dinero', encabezado: 'Dinero', alineacion: 'derecha' as const, celda: (p: (typeof movidas)[number]) => <b>{ctx.dinero(p.dinero ?? 0)}</b> }] : []),
            ]}
          />
        </Tarjeta>
      ) : null}
      <div className="emp-cols">
        <Barras id="estados" titulo="Qué se movió, estado por estado" datos={r.porEstado.map((e) => [e.nombre, e.movimientos] as const)} />
        <Datos
          id="hoy"
          titulo="Foto de hoy"
          datos={[
            ['Publicadas', cuantos(r.catalogo.publicadas)],
            ['Comprables', cuantos(r.catalogo.comprables)],
            ['Vencen esta semana', cuantos(r.catalogo.vencenPronto)],
            ['Archivadas', cuantos(r.catalogo.archivadas)],
            ['Comprobantes por validar', cuantos(porValidar)],
            ['Esperando el pago del cliente', cuantos(r.esperando.pendientePago)],
          ]}
        >
          {pagos ? (
            <div className="emp-acciones print:hidden">
              <Ir href="/admin/pagos">Ver las compras pendientes</Ir>
            </div>
          ) : null}
        </Datos>
        <Datos
          id="vitrina"
          titulo="La vitrina pública"
          datos={[
            ['Vistas acumuladas', cuantos(r.vitrina.vistas)],
            ['Compartidos acumulados', cuantos(r.vitrina.compartidos)],
          ]}
        />
      </div>
      <Tarjeta id="limites" titulo="Límites">
        <p>Los usos respetan el límite total y el límite por cliente de cada promoción.</p>
      </Tarjeta>
    </MarcoDeReporte>
  )
}
