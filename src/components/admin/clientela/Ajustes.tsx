import { Badge } from '@/components/ui/badge'
import { BotonImprimir } from '@/components/ui/boton-imprimir'
import { ReporteImprimible } from '@/components/ui/reporte-imprimible'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import type { Paginacion } from '@/lib/paginacion'
import type { AjusteDeUsos, getMiembros } from '@/modules/admin/clientela/miembros'
import { conSigno, loQueLeQueda, selloDeMembresia } from '@/modules/admin/clientela/nucleo'
import { direccion } from '@/modules/admin/diario/nucleo'
import { Avatar, Cabecera, CampoTexto, FilaDeLista, Filtros, Paginas, SinNada, verExportar } from '../diario/piezas'
import { LineasEnPapel } from './piezas'
import { RUTA_AJUSTES } from './rutas'

/** «Ajustar usos»: lo que ya se ajustó, con quién lo hizo y por qué, y el botón de hacer otro. */
export function AjustesNuevos({ datos, filtros, paginacion, puedeAjustar, cuando }: { datos: { filas: AjusteDeUsos[]; total: number } | null; filtros: { q?: string; motivo?: string }; paginacion: Paginacion; puedeAjustar: boolean; cuando: (d: Date) => string }) {
  const hay = Object.values(filtros).some(Boolean)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Ajustar usos" texto="Suma o resta usos a una membresía. Queda registrado quién lo hizo y por qué.">
        <Ir href={verExportar(RUTA_AJUSTES, filtros)}>Exportar Excel</Ir>
        {puedeAjustar ? (
          <Ir href={direccion(RUTA_AJUSTES, { ver: 'ajustar' })} variante="default">
            Ajustar
          </Ir>
        ) : null}
      </Cabecera>
      <Filtros ruta={RUTA_AJUSTES} etiqueta="Buscar ajustes" hay={hay}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Cliente" />
        <CampoTexto nombre="motivo" etiqueta="Motivo" valor={filtros.motivo} pista="Ej: queja" />
      </Filtros>
      <Tarjeta>
        {!datos ? (
          <SinNada>No se pudieron cargar los ajustes. Intenta de nuevo en un momento.</SinNada>
        ) : datos.filas.length === 0 ? (
          <SinNada>{hay ? 'No hay nada con ese filtro.' : 'Todavía no se ha ajustado ninguna membresía.'}</SinNada>
        ) : (
          <ul>
            {datos.filas.map((a) => (
              <FilaDeLista
                key={a.id}
                delante={<Avatar nombre={a.cliente} />}
                titulo={`${a.cliente}, ${conSigno(a.delta)}`}
                href={`${RUTA_AJUSTES}/${a.id}`}
                detalle={`${a.motivo ? `${a.motivo}, ` : ''}lo hizo ${a.quien}`}
                dato={cuando(a.cuando)}
                sello={{ texto: 'Completado', tono: 'success' }}
              />
            ))}
          </ul>
        )}
      </Tarjeta>
      {datos ? <Paginas ruta={RUTA_AJUSTES} parametros={filtros} paginacion={paginacion} total={datos.total} que="ajustes" /> : null}
    </div>
  )
}

/** El primer paso de «Ajustar»: a quién. Los planes ilimitados no salen, porque no hay nada que sumar. */
export function ElegirMiembro({ miembros, q, ahora }: { miembros: Awaited<ReturnType<typeof getMiembros>>['filas']; q: string; ahora: Date }) {
  const conLimite = miembros.filter((m) => !m.plan.esIlimitado)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Ajustar usos" texto="Primero, elige el cliente." volver={RUTA_AJUSTES} />
      <Filtros ruta={RUTA_AJUSTES} etiqueta="Buscar cliente" hay={Boolean(q)} guardar={{ ver: 'ajustar' }}>
        <CampoTexto nombre="q" etiqueta="Cliente" valor={q} pista="Nombre, correo o teléfono" />
      </Filtros>
      <Tarjeta>
        {conLimite.length === 0 ? (
          <SinNada>{q ? 'No hay nadie con ese nombre y una membresía con límite de usos.' : 'Nadie tiene una membresía activa con límite de usos.'}</SinNada>
        ) : (
          <ul>
            {conLimite.map((m) => (
              <FilaDeLista
                key={m.id}
                delante={<Avatar nombre={m.cliente.nombre} />}
                titulo={m.cliente.nombre}
                detalle={`${m.plan.nombre}, ${loQueLeQueda({ esIlimitado: false, restantes: m.lavadosRestantes, regalo: m.lavadosBonoRestantes })}`}
                sello={selloDeMembresia(m, ahora)}
                acciones={
                  <Ir href={direccion(RUTA_AJUSTES, { ver: 'ajustar', miembro: m.id })} etiqueta={`Elegir a ${m.cliente.nombre}`}>
                    Elegir
                  </Ir>
                }
              />
            ))}
          </ul>
        )}
      </Tarjeta>
    </div>
  )
}

/** El comprobante: es el asiento de auditoría leído, nunca un documento aparte. */
export function ComprobanteDeAjuste({ a, empresa, cuando, verMiembros }: { a: AjusteDeUsos; empresa: string; cuando: string; verMiembros: string }) {
  const lineas: [string, React.ReactNode][] = [
    ['Cliente', a.cliente],
    ...(a.plan ? ([['Plan', a.plan]] as [string, React.ReactNode][]) : []),
    ['Usos antes', a.antes ?? 'No quedó registrado'],
    ['Ajuste aplicado', conSigno(a.delta)],
    ['Usos después', a.despues ?? 'No quedó registrado'],
    ['Motivo del ajuste', a.motivo || 'No quedó registrado'],
    ['Autorizado por', a.quien],
    ['Fecha y hora', cuando],
    ['N.º de comprobante', a.id],
  ]
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={`${a.cliente}, ${conSigno(a.delta)}`} volver={RUTA_AJUSTES}>
        <Badge variant="success">Completado</Badge>
      </Cabecera>
      <Tarjeta id="comprobante-ajuste" titulo="Comprobante de ajuste">
        <dl className="emp-lineas">
          {lineas.map(([etiqueta, valor]) => (
            <Dato key={etiqueta} etiqueta={etiqueta}>
              {valor}
            </Dato>
          ))}
        </dl>
        <div className="emp-acciones print:hidden">
          <BotonImprimir />
          <Ir href={verMiembros}>Volver a membresías</Ir>
        </div>
      </Tarjeta>
      <ReporteImprimible soloPapel titulo="Comprobante de ajuste de usos" subtitulo={empresa} generadoEn={cuando} pie="Este comprobante corresponde a un asiento de auditoría. Su número no se reutiliza.">
        <LineasEnPapel lineas={lineas} />
      </ReporteImprimible>
    </div>
  )
}
