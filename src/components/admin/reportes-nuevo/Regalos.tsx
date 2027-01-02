import { Tabla } from '@/components/ui/tabla'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { requireSection } from '@/lib/auth/guards'
import { getReporteRegalos } from '@/modules/reportes/regalos'
import { direccion, type Parametros } from '@/modules/admin/diario/nucleo'
import { contextoDeReporte, permisosDeReportes } from '@/modules/admin/reportes/contexto'
import { tarjetasDeRegalo } from '@/modules/admin/reportes/extras'
import { cuantos, enPorcentaje, uno } from '@/modules/admin/reportes/nucleo'
import { FilaDeLista, Opciones, SinNada } from '../diario/piezas'
import { AvisosDelReporte, Barras, CifrasConCambio, Datos, DiaADia, ExportarReporte, FiltroDelPeriodo, MarcoDeReporte, Ojo } from './piezas'

const RUTA = '/admin/reportes/regalos'
const ESTADOS = [
  ['', 'Todo'],
  ['ACTIVA', 'Activa'],
  ['AGOTADA', 'Agotada'],
] as const

export async function Regalos({ companyId, sp }: { companyId: string; sp: Parametros }) {
  const ctx = await contextoDeReporte(companyId, sp)
  const puede = await permisosDeReportes()
  if (uno(sp, 'ver') === 'exportar' && puede.exportar) return <ExportarReporte ctx={ctx} ruta={RUTA} destino={`${RUTA}/export`} />

  const estado = ESTADOS.find(([clave]) => clave === uno(sp, 'estado'))?.[0] ?? ''
  const [regalos, r, tarjetas] = await Promise.all([
    requireSection('regalos'),
    getReporteRegalos(companyId, ctx.rango, ctx.timeZone, { verFinancieros: puede.dinero, verDatosPersonales: puede.datos }),
    tarjetasDeRegalo(companyId, estado, puede.datos),
  ])
  const vencen = r.esperando.regalosVencenPronto
  return (
    <MarcoDeReporte ctx={ctx} titulo="Códigos y regalos" exportar={puede.exportar ? direccion(RUTA, { ...ctx.periodo, ver: 'exportar' }) : null}>
      <CifrasConCambio
        ctx={ctx}
        etiqueta="Regalos y tarjetas"
        datos={[
          ['Tarjetas activas', cuantos(r.saldoVivo.tarjetas)],
          r.saldoVivo.monto !== null ? ['Saldo sin usar', ctx.dinero(r.saldoVivo.monto)] : null,
          ['Enviados', cuantos(r.enviados.valor), r.enviados],
          ['Aceptados', cuantos(r.aceptados.valor), r.aceptados],
          ['Tasa de aceptación', enPorcentaje(r.tasaAceptacion)],
          ['A quien no tiene cuenta', cuantos(r.aQuienNoTieneCuenta)],
        ]}
      />
      <FiltroDelPeriodo ctx={ctx} ruta={RUTA} sp={sp} />
      <AvisosDelReporte ctx={ctx} incompleto={r.incompleto} />
      {vencen > 0 ? (
        <Ojo titulo={`${cuantos(vencen)} ${vencen === 1 ? 'regalo vence' : 'regalos vencen'} esta semana`} href={regalos ? '/admin/regalos' : undefined} ver="Ver los regalos pendientes">
          Nadie los ha aceptado todavía y se van a perder.
        </Ojo>
      ) : null}
      {tarjetas && (tarjetas.length || estado) ? (
        <Tarjeta id="tarjetas" titulo="Gift cards del negocio">
          <Opciones etiqueta="Qué tarjetas ver" opciones={ESTADOS.map(([clave, texto]) => ({ texto, href: direccion(RUTA, { ...ctx.periodo, estado: clave || undefined }), activa: clave === estado }))} />
          {tarjetas.length ? (
            <ul>
              {tarjetas.map((t) => (
                <FilaDeLista
                  key={t.id}
                  titulo={t.codigo}
                  detalle={t.de ? `De ${t.de}${t.para ? ` para ${t.para}` : ''}` : undefined}
                  dato={puede.dinero ? ctx.dinero(t.saldo) : undefined}
                  sello={t.activa ? { texto: 'Activa', tono: 'success' } : { texto: 'Agotada', tono: 'secondary' }}
                />
              ))}
            </ul>
          ) : (
            <SinNada>No hay ninguna tarjeta así.</SinNada>
          )}
        </Tarjeta>
      ) : null}
      <DiaADia ctx={ctx} id="dia-a-dia" titulo="Enviados y aceptados, día a día" serie={r.serie} valor={(p) => p.enviados} detalle={(p) => `${cuantos(p.enviados)} enviados, ${cuantos(p.aceptados)} aceptados`} nota="La altura es la cantidad de enviados. En «Ver los datos» están también los aceptados." />
      <div className="emp-cols">
        <Barras id="que" titulo="Qué se regala" vacio="Nadie regaló nada en este periodo." datos={r.porTipo.map((f) => [f.nombre, f.total] as const)} />
        <Barras id="como" titulo="Cómo acabaron" vacio="Nadie regaló nada en este periodo." datos={r.desenlaces.map((f) => [f.nombre, f.total] as const)} />
      </div>
      <div className="emp-cols">
        <Datos
          id="gift-cards"
          titulo="Gift cards"
          datos={[
            ['Emitidas', cuantos(r.emitidas.valor)],
            ['Activadas', cuantos(r.activadas.valor)],
            r.vendido ? ['Vendido en gift cards', ctx.dinero(r.vendido.valor)] : null,
            ['Esperando el pago', cuantos(r.esperando.giftCardsPorPagar)],
            ['Activas', cuantos(r.saldoVivo.tarjetas)],
            r.saldoVivo.monto !== null ? ['Saldo pendiente de entregar', ctx.dinero(r.saldoVivo.monto)] : null,
            r.consumidoAcumulado !== null ? ['Consumido acumulado', ctx.dinero(r.consumidoAcumulado)] : null,
          ]}
        />
        <Datos
          id="esperando"
          titulo="Lo que está esperando ahora mismo"
          datos={[
            ['Regalos sin responder', cuantos(r.esperando.regalosPendientes)],
            ['Vencen esta semana', cuantos(vencen)],
            ['Gift cards por pagar', cuantos(r.esperando.giftCardsPorPagar)],
          ]}
        >
          {regalos ? (
            <div className="emp-acciones print:hidden">
              <Ir href="/admin/regalos">Ver los regalos pendientes</Ir>
            </div>
          ) : null}
        </Datos>
      </div>
      <Tarjeta id="quien" titulo="Quién más regala">
        {r.topRemitentes?.length ? (
          <Tabla
            caption="Quién más regala"
            filas={r.topRemitentes}
            claveDe={(c) => c.id}
            columnas={[
              { clave: 'nombre', encabezado: 'Cliente' },
              { clave: 'enviados', encabezado: 'Regalos', alineacion: 'derecha', celda: (c) => cuantos(c.enviados) },
            ]}
          />
        ) : (
          <SinNada>{r.topRemitentes ? 'Nadie regaló nada en este periodo.' : 'Son nombres de personas: hace falta el permiso de ver datos personales.'}</SinNada>
        )}
      </Tarjeta>
    </MarcoDeReporte>
  )
}
