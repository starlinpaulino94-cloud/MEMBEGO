import { BotonImprimir } from '@/components/ui/boton-imprimir'
import { ReporteImprimible } from '@/components/ui/reporte-imprimible'
import { Dato, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { Cabecera } from '../diario/piezas'
import { LineasEnPapel, type Formato } from './piezas'

/** El comprobante de una renovación, leído del asiento que dejó. */
export function ComprobanteDeRenovacion({ r, volver, dinero, fecha }: Formato & { r: NonNullable<Awaited<ReturnType<typeof import('@/modules/membresias/comprobanteRenovacion').comprobanteRenovacion>>>; volver: string }) {
  const lineas: [string, React.ReactNode][] = [
    ['Cliente', r.cliente],
    ['Plan', r.plan],
    ['Período', r.desde && r.hasta ? `${fecha(r.desde)} al ${fecha(r.hasta)}` : 'No quedó registrado'],
    ['Usos', r.lavadosPlan == null ? 'Ilimitados' : r.lavadosPlan],
    ...(r.lavadosRegaloConservados > 0 ? ([['Regalos que conserva', r.lavadosRegaloConservados]] as [string, React.ReactNode][]) : []),
    ['Forma de pago', r.metodo],
    ...(r.referencia ? ([['Referencia', r.referencia]] as [string, React.ReactNode][]) : []),
    ...(r.atendidoPor ? ([['Atendió', r.atendidoPor]] as [string, React.ReactNode][]) : []),
    ['Total cobrado', dinero(r.monto)],
  ]
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Comprobante de renovación" texto={`${fecha(r.fecha)}, N.º ${r.id.slice(-10).toUpperCase()}`} volver={volver} />
      <Tarjeta id="renovacion" titulo={r.cliente}>
        <dl className="emp-lineas">
          {lineas.slice(1).map(([etiqueta, valor]) => (
            <Dato key={etiqueta} etiqueta={etiqueta}>
              {valor}
            </Dato>
          ))}
        </dl>
        <div className="emp-acciones">
          <BotonImprimir label="Imprimir comprobante" />
        </div>
      </Tarjeta>
      <ReporteImprimible soloPapel titulo="Comprobante de renovación" subtitulo={`N.º ${r.id.slice(-10).toUpperCase()}`} generadoEn={fecha(r.fecha)} pie="Conserva este comprobante. Ampara la renovación arriba descrita.">
        <LineasEnPapel lineas={lineas} />
      </ReporteImprimible>
    </div>
  )
}
