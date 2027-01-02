import { Badge } from '@/components/ui/badge'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { direccion } from '@/modules/admin/diario/nucleo'
import type { PlanPlantillaCard } from '@/modules/admin/plantillas'
import { Cabecera, CampoOpciones, CampoTexto, Filtros, SinNada } from '../diario/piezas'
import { RUTA_PLANES, RUTA_PLANTILLAS } from './rutas'

export const DIFICULTADES = [
  ['baja', 'Fácil'],
  ['media', 'Media'],
  ['alta', 'Avanzada'],
] as const
const nombreDeDificultad = (d: string) => DIFICULTADES.find(([v]) => v === d)?.[1] ?? d

export function precioDePlantilla(p: Pick<PlanPlantillaCard, 'precioSugerido' | 'moneda' | 'periodicidad'>): string {
  if (p.precioSugerido === 0) return 'Gratis'
  if (p.precioSugerido < 0) return 'Sin cuota'
  return `${p.moneda === 'DOP' ? 'RD$' : `${p.moneda} `}${p.precioSugerido.toLocaleString('en-US')}, ${p.periodicidad.toLowerCase()}`
}

export function PlantillasNuevas({ plantillas, modelos, filtros }: { plantillas: readonly PlanPlantillaCard[]; modelos: readonly string[]; filtros: { q?: string; dificultad?: string; modelo?: string } }) {
  const hay = Object.values(filtros).some(Boolean)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Plantillas de plan" texto="Elige una, cámbiala a tu gusto y publícala. La plantilla original no cambia." volver={RUTA_PLANES} />
      <Filtros ruta={RUTA_PLANTILLAS} etiqueta="Buscar plantillas" hay={hay}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Nombre o para quién es" />
        <CampoOpciones nombre="dificultad" etiqueta="Dificultad" valor={filtros.dificultad} todas="Todas" opciones={DIFICULTADES} />
        <CampoOpciones nombre="modelo" etiqueta="Tipo de plan" valor={filtros.modelo} todas="Todos" opciones={modelos.map((m) => [m, m] as const)} />
      </Filtros>
      {plantillas.length === 0 ? (
        <SinNada>No hay nada con ese filtro.</SinNada>
      ) : (
        <div className="emp-cols">
          {plantillas.map((p) => (
            <Tarjeta key={p.key} id={`plantilla-${p.key}`} titulo={p.nombre} accion={<Badge variant="secondary">{nombreDeDificultad(p.dificultad)}</Badge>}>
              <p className="emp-mut">{p.descripcion}</p>
              <p>
                <b>{precioDePlantilla(p)}</b>
              </p>
              <div className="emp-acciones">
                <Ir href={direccion(RUTA_PLANTILLAS, { ...filtros, plantilla: p.key })} etiqueta={`Ver ${p.nombre}`}>
                  Ver
                </Ir>
                <Ir href={direccion(`${RUTA_PLANES}/nuevo`, { plantilla: p.key })} variante="default" etiqueta={`Usar plantilla ${p.nombre}`}>
                  Usar plantilla
                </Ir>
              </div>
            </Tarjeta>
          ))}
        </div>
      )}
    </div>
  )
}

export function FichaDePlantilla({ p, usosYVigencia, volver }: { p: PlanPlantillaCard; usosYVigencia: { usos: string; vigencia: string } | null; volver: string }) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={p.nombre} texto={p.descripcion} volver={volver}>
        <Ir href={direccion(`${RUTA_PLANES}/nuevo`, { plantilla: p.key })} variante="default">
          Usar plantilla
        </Ir>
      </Cabecera>
      <div className="emp-cols">
        <Tarjeta id="plantilla" titulo="La plantilla">
          <dl className="emp-lineas">
            {p.recomendadoPara ? <Dato etiqueta="Recomendado para">{p.recomendadoPara}</Dato> : null}
            {p.problemaQueResuelve ? <Dato etiqueta="Resuelve">{p.problemaQueResuelve}</Dato> : null}
            <Dato etiqueta="Dificultad">{nombreDeDificultad(p.dificultad)}</Dato>
            <Dato etiqueta="Precio sugerido">{precioDePlantilla(p)}</Dato>
            {usosYVigencia ? (
              <>
                <Dato etiqueta="Usos">{usosYVigencia.usos}</Dato>
                <Dato etiqueta="Vigencia">{usosYVigencia.vigencia}</Dato>
              </>
            ) : null}
          </dl>
        </Tarjeta>
        {p.beneficios.length > 0 ? (
          <Tarjeta id="plantilla-beneficios" titulo="Qué incluye">
            <ul className="emp-puntos">
              {p.beneficios.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </Tarjeta>
        ) : null}
      </div>
    </div>
  )
}
