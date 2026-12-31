import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { FilaDeNegocio } from '@/components/cliente/descubrir/FichaNueva'
import { Galeria } from '@/components/cliente/descubrir/PiezasDeFicha'
import { BarraAlBajar } from '@/components/cliente/pedidos/BarraAlBajar'
import type { FichaDeExcursionDatos } from '@/modules/comercio/ficha-excursion'
import { rutaDeExcursiones } from '@/modules/comercio/rutas'
import type { NegocioDeFicha } from '@/modules/descubrir/datos'
import { duracionDicha, enFrases, horaDeSalida, renglones, salidasConCupo } from '@/modules/excursiones/pantalla-nueva'
import { ElegirSalida } from './ElegirSalida'
import { ComoVaElDia } from './ComoVaElDia'

/** La ficha de una excursión como la demo. Sin estrellas ni opiniones de la excursión: la app no las tiene. */
export function ExcursionNueva({ ficha, negocio, hoy, corazon }: { ficha: FichaDeExcursionDatos; negocio: NegocioDeFicha | null; hoy: string; corazon: ReactNode }) {
  const { company, companyId, exc, config, galeria } = ficha
  const fotos = [...new Set([exc.portadaUrl, ...galeria].filter((f): f is string => Boolean(f)))]
  const incluye = renglones(exc.incluye)
  const noIncluye = renglones(exc.noIncluye)
  const salidas = exc.proximasSalidas.map((s) => ({ fecha: s.fecha, horaSalida: s.horaSalida, cupoDisponible: s.cupoDisponible, agotada: s.agotada, fechaPasada: s.fechaPasada }))
  const pasos = (exc.comboItems ?? []).map((c) => ({ id: c.actividad.id, cuando: c.actividad.tipoItem === 'PASE_DIA' ? 'Todo el día' : horaDeSalida(c.horaSalida ?? c.actividad.horaSalida), que: c.actividad.nombre }))
  const punto = exc.puntoSalida ?? exc.ubicacion
  const duracion = duracionDicha(exc.duracionMin)
  return (
    <div className="ini des des-ficha" data-sin-encabezado="ficha" data-oculta-barra={salidasConCupo(salidas).length > 0 ? '' : undefined}>
      <Galeria fotos={fotos} nombre={exc.nombre} respaldo={rutaDeExcursiones('app', company.slug)} corazon={corazon} carrito={false} />
      <BarraAlBajar texto={exc.nombre} desde={264} />
      <div className="des-hoja">
        {negocio ? <FilaDeNegocio negocio={negocio} /> : null}
        <h1>{exc.nombre}</h1>
        <ElegirSalida
          hoy={hoy}
          e={{
            id: exc.id,
            companyId,
            nombre: exc.nombre,
            foto: exc.portadaUrl,
            moneda: exc.moneda,
            impuestoPct: exc.impuestoPct === null ? null : Number(exc.impuestoPct),
            variantes: exc.variantes.map((v) => ({ id: v.id, nombre: v.nombre, precioAdulto: Number(v.precioAdulto), precioNino: v.precioNino === null ? null : Number(v.precioNino), preciosDinamicos: v.preciosDinamicos })),
            salidas,
          }}
          resto={
            <>
              {incluye.length > 0 ? (
                <>
                  <h2 className="des-sec">Incluye</h2>
                  <ul className="des-c des-condiciones exc-incluye">
                    {incluye.map((l) => (
                      <li key={l}>
                        <Check aria-hidden />
                        {l}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              {noIncluye.length > 0 ? (
                <>
                  <h2 className="des-sec">No incluye</h2>
                  <p className="ini-mut">{enFrases(noIncluye)}</p>
                </>
              ) : null}
              {pasos.length > 0 ? <ComoVaElDia pasos={pasos} /> : null}
              {punto || duracion || exc.capacidad ? (
                <dl className="des-c des-caja">
                  {[
                    ['Punto de salida', punto],
                    ['Dura', duracion],
                    ['Grupo', exc.capacidad ? `Hasta ${exc.capacidad} personas` : null],
                  ].map(([de, es]) =>
                    es ? (
                      <div key={de}>
                        <dt>{de}</dt>
                        <dd>{es}</dd>
                      </div>
                    ) : null
                  )}
                </dl>
              ) : null}
              {exc.politicas || config.notasPoliticas ? (
                <>
                  <h2 className="des-sec">Antes de reservar</h2>
                  {[exc.politicas, config.notasPoliticas].map((t) => (t ? <p key={t} className="ini-mut exc-notas">{t}</p> : null))}
                </>
              ) : null}
            </>
          }
        >
          {exc.descripcion ? <p className="des-texto des-texto-ficha">{exc.descripcion}</p> : null}
        </ElegirSalida>
      </div>
    </div>
  )
}
