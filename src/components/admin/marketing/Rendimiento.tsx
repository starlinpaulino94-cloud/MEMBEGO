import { Badge } from '@/components/ui/badge'
import { Tabla } from '@/components/ui/tabla'
import { Dato, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { referidoEstadoUi } from '@/lib/estados'
import { canalDeCompartir, hechoDelReferido, tasa } from '@/modules/admin/marketing/nucleo'
import type { EmpresaReferidosDashboard } from '@/modules/referidos/actions'
import { Cabecera, Cifras, FilaDeLista, SinNada } from '../diario/piezas'
import { Columnas, Tramos } from './piezas'
import { RUTA_INVITACIONES } from './rutas'

const n = (x: number) => x.toLocaleString('en-US')

export function RendimientoNuevo({ d, dinero, cuando, dias, puedeVerDinero }: { d: EmpresaReferidosDashboard; dinero: (x: number) => string; cuando: (x: Date) => string; dias: { texto: string; pie: string; n: number }[]; puedeVerDinero: boolean }) {
  const k = d.kpis
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Invita y gana, rendimiento" volver={RUTA_INVITACIONES} />
      <Cifras
        etiqueta="Rendimiento en cifras"
        datos={[
          ['Clics totales', n(k.clicks)],
          ['Visitantes únicos', n(k.visitantesUnicos)],
          ['Compartidos', n(k.compartidos)],
          ['Referidos válidos', n(k.membresias)],
          ['Verificados', n(k.verificados)],
          ['Clientes activos', n(k.activos)],
          ['Conversión de registro a compra', `${k.conversionPct} %`],
          ...(puedeVerDinero
            ? ([
                ['Ingresos por referidos', dinero(k.ingresosReferidos)],
                ['Valor promedio por referido', dinero(k.valorPromedioPorReferido)],
              ] as const)
            : []),
          ...(k.tiempoPromedioConversionDias == null ? [] : ([['Tiempo promedio', `${k.tiempoPromedioConversionDias} ${k.tiempoPromedioConversionDias === 1 ? 'día' : 'días'}`]] as const)),
        ]}
      />
      <div className="emp-cols" data-dos>
        <Tarjeta id="ren-recompensas" titulo="Recompensas">
          <dl className="emp-lineas">
            <Dato etiqueta="Entregadas">{n(k.recompensasEntregadas)}</Dato>
            <Dato etiqueta="Pendientes">{n(k.recompensasPendientes)}</Dato>
            <Dato etiqueta="Sospechosos o fraudes">{n(k.sospechosos + k.fraudes)}</Dato>
          </dl>
        </Tarjeta>
        <Tarjeta id="ren-canal" titulo="Rendimiento por canal">
          {d.porCanal.length === 0 ? (
            <SinNada>Todavía nadie ha compartido ni abierto un enlace.</SinNada>
          ) : (
            <>
              <Tramos datos={d.porCanal.map((c): [string, number] => [canalDeCompartir(c.canal), c.clicks + c.compartidos]).sort((a, b) => b[1] - a[1])} />
              <details className="emp-datos">
                <summary>Ver los datos</summary>
                <dl>
                  {d.porCanal.map((c) => (
                    <Dato key={c.canal} etiqueta={canalDeCompartir(c.canal)}>
                      {n(c.compartidos)} compartidos, {n(c.clicks)} clics, {n(c.registros)} registros
                    </Dato>
                  ))}
                </dl>
              </details>
            </>
          )}
        </Tarjeta>
        <Tarjeta id="ren-meses" titulo="Evolución mensual">
          {d.evolucionMensual.length === 0 ? <SinNada>Todavía no hay registros.</SinNada> : <Columnas datos={d.evolucionMensual.map((m) => ({ texto: m.mes, pie: m.mes.slice(0, 3), n: m.registros, detalle: `${n(m.registros)} registros, ${n(m.membresias)} membresías` }))} />}
        </Tarjeta>
        <Tarjeta id="ren-dias" titulo="Registros diarios, últimos 30 días">
          {dias.every((x) => x.n === 0) ? <SinNada>Sin registros en los últimos 30 días.</SinNada> : <Columnas datos={dias} />}
        </Tarjeta>
      </div>
      <Tarjeta id="ren-embajadores" titulo="Embajadores con más conversiones">
        {d.topEmbajadores.length === 0 ? (
          <SinNada>Todavía nadie ha traído a otra persona.</SinNada>
        ) : (
          <Tabla
            caption="Embajadores con más conversiones"
            claveDe={(t) => String(t.puesto)}
            filas={d.topEmbajadores.map((t, puesto) => ({ ...t, puesto }))}
            columnas={[
              { clave: 'cliente', encabezado: 'Cliente', valor: (t) => t.nombre },
              { clave: 'conversiones', encabezado: 'Conversiones', tipo: 'numero', valor: (t) => t.membresias },
              { clave: 'tasa', encabezado: 'Tasa', alineacion: 'derecha', celda: (t) => tasa(t.membresias, t.registros) },
            ]}
          />
        )}
      </Tarjeta>
      <Tarjeta id="ren-recientes" titulo="Referidos recientes">
        {d.referidosRecientes.length === 0 ? (
          <SinNada>Todavía no hay referidos.</SinNada>
        ) : (
          <Tabla
            caption="Referidos recientes"
            claveDe={(r) => r.id}
            filas={d.referidosRecientes.slice(0, 10)}
            columnas={[
              { clave: 'invitado', encabezado: 'Invitado', valor: (r) => r.nombre },
              { clave: 'invito', encabezado: 'Quién invitó', valor: (r) => r.referente },
              {
                clave: 'estado',
                encabezado: 'Estado',
                celda: (r) => {
                  const e = referidoEstadoUi(r.estado)
                  return <Badge variant={e.variant}>{e.label}</Badge>
                },
              },
            ]}
          />
        )}
      </Tarjeta>
      <Tarjeta id="ren-movimientos" titulo="Últimos movimientos">
        {d.ultimosMovimientos.length === 0 ? (
          <SinNada>Todavía no hay movimientos.</SinNada>
        ) : (
          <ul>
            {d.ultimosMovimientos.map((m) => (
              <FilaDeLista key={m.id} titulo={hechoDelReferido(m.tipo)} detalle={[m.nombre, m.canal ? canalDeCompartir(m.canal) : null, cuando(m.fecha)].filter(Boolean).join(', ')} />
            ))}
          </ul>
        )}
      </Tarjeta>
    </div>
  )
}
