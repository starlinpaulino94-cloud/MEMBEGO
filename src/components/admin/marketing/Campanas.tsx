import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import type { Paginacion } from '@/lib/paginacion'
import { personas } from '@/modules/admin/clientela/nucleo'
import { direccion } from '@/modules/admin/diario/nucleo'
import type { FilaDeCampana } from '@/modules/admin/marketing/campanas'
import { CANALES, CHIPS_DE_CAMPANA, ESTADOS_DE_CAMPANA, pasoPrincipal, SELLO_DE_CAMPANA } from '@/modules/admin/marketing/nucleo'
import { Avatar, Cabecera, CampoOpciones, CampoTexto, FilaDeLista, Filtros, Opciones, Paginas, SinNada } from '../diario/piezas'
import { envio, grupo, RUTA_ENVIOS, RUTA_GRUPOS } from './rutas'

export function CampanasNuevas({
  ruta,
  filas,
  filtros,
  paginacion,
  puede,
}: {
  /** La misma lista sirve en «Campañas» y en la dirección de las segmentadas, para quien solo tiene esas. */
  ruta: string
  filas: FilaDeCampana[] | null
  filtros: { q?: string; estado?: string; canal?: string }
  paginacion: Paginacion
  puede: { envios: boolean; agrupar: boolean }
}) {
  const hay = Object.values(filtros).some(Boolean)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Campañas" texto={puede.envios ? 'Mensajes dirigidos a un segmento, con límite de cuántos recibe cada persona.' : undefined}>
        {puede.agrupar ? <Ir href={RUTA_GRUPOS}>Agrupar promociones</Ir> : null}
        {puede.envios ? (
          <Ir href={`${RUTA_ENVIOS}/nueva`} variante="default">
            Crear campaña
          </Ir>
        ) : null}
      </Cabecera>
      <Filtros ruta={ruta} etiqueta="Buscar campañas" hay={hay}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Nombre" />
        <CampoOpciones nombre="estado" etiqueta="Estado" valor={filtros.estado} todas="Todos" opciones={ESTADOS_DE_CAMPANA} />
        {puede.envios ? <CampoOpciones nombre="canal" etiqueta="Canal" valor={filtros.canal} todas="Todos" opciones={CANALES.slice(0, 2)} /> : null}
      </Filtros>
      <Tarjeta>
        <Opciones etiqueta="Campañas por estado" opciones={CHIPS_DE_CAMPANA.map(([texto, estado]) => ({ texto, href: direccion(ruta, { ...filtros, estado }), activa: (filtros.estado ?? '') === estado }))} />
        {!filas ? (
          <SinNada>No se pudieron cargar las campañas. Intenta de nuevo en un momento.</SinNada>
        ) : filas.length === 0 ? (
          <SinNada>{hay ? 'No hay nada con ese filtro.' : 'Todavía no has creado campañas.'}</SinNada>
        ) : (
          <ul>
            {filas.slice(paginacion.saltar, paginacion.saltar + paginacion.tomar).map((c) => (
              <FilaDeLista
                key={`${c.clase}-${c.id}`}
                delante={<Avatar nombre={c.nombre} />}
                titulo={c.nombre}
                href={c.clase === 'envio' ? envio(c.id) : grupo(c.id)}
                detalle={c.detalle}
                dato={c.audiencia == null ? null : personas(c.audiencia)}
                sello={SELLO_DE_CAMPANA[c.estado]}
                acciones={<Accion c={c} puedeAgrupar={puede.agrupar} />}
              />
            ))}
          </ul>
        )}
      </Tarjeta>
      <Paginas ruta={ruta} parametros={filtros} paginacion={paginacion} total={filas?.length ?? 0} que="campañas" />
    </div>
  )
}

const BOTON = { pausar: 'Pausar', enviar: 'Enviar ya', programar: 'Programar', finalizar: 'Finalizar' } as const

function Accion({ c, puedeAgrupar }: { c: FilaDeCampana; puedeAgrupar: boolean }) {
  if (c.clase === 'grupo') {
    if (!puedeAgrupar) return null
    const boton = c.estado === 'ACTIVA' ? 'Pausar' : 'Activar'
    return (
      <Ir href={grupo(c.id, boton.toLowerCase())} etiqueta={`${boton} ${c.nombre}`}>
        {boton}
      </Ir>
    )
  }
  const paso = pasoPrincipal(c.estado)
  return paso ? (
    <Ir href={envio(c.id, paso)} etiqueta={`${BOTON[paso]} ${c.nombre}`}>
      {BOTON[paso]}
    </Ir>
  ) : null
}
