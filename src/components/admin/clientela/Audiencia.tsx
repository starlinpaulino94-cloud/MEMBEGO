import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Tabla } from '@/components/ui/tabla'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import type { Paginacion } from '@/lib/paginacion'
import type { getExtrasDeAudiencia } from '@/modules/admin/clientela/audiencia'
import { PERIODOS } from '@/modules/admin/clientela/nucleo'
import { direccion } from '@/modules/admin/diario/nucleo'
import type { AdquisicionData } from '@/modules/adquisicion/queries'
import { CANALES_PREDEFINIDOS, canalLabel } from '@/modules/adquisicion/shared'
import type { getAudienciaEmpresa } from '@/modules/social/queries'
import { Campo } from '../diario/productos/campos'
import { Cabecera, CampoDia, CampoOpciones, Cifras, Filtros, Paginas, SinNada } from '../diario/piezas'
import { Copiar } from './Copiar'

const n = (x: number) => x.toLocaleString('en-US')

export function AudienciaNueva({
  datos,
  extras,
  puedeCrear,
}: {
  datos: Awaited<ReturnType<typeof getAudienciaEmpresa>> | null
  extras: Awaited<ReturnType<typeof getExtrasDeAudiencia>> | null
  puedeCrear: boolean
}) {
  const mayor = Math.max(...(extras?.semanas ?? []).map((s) => s.total), 1)
  const semana = (dias: number) => (dias === 0 ? 'Esta semana' : dias === 7 ? 'La semana pasada' : `Hace ${dias / 7} semanas`)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Audiencia">
        {puedeCrear ? (
          <Ir href="/admin/promociones/nueva" variante="default">
            Crear promoción
          </Ir>
        ) : null}
      </Cabecera>
      {!datos ? (
        <SinNada>No se pudo cargar tu audiencia. Intenta de nuevo en un momento.</SinNada>
      ) : (
        <>
          <Cifras
            etiqueta="Tu audiencia en cifras"
            datos={[
              ['Seguidores', n(datos.seguidores)],
              ['Clientes nuevos, 30 días', n(datos.clientesNuevos30d)],
              ['Vistas de promociones', n(datos.vistasTotales)],
              ['Interacción', `${datos.ctr.toFixed(1)} %`],
              ['Te marcaron favorita', n(datos.favoritos)],
              ['Compartidas', n(datos.compartidasTotales)],
              ['Guardadas', n(datos.guardadasTotales)],
            ]}
          />
          {extras ? (
            <Tarjeta id="seguidores-semana" titulo="Seguidores nuevos por semana">
              <div className="emp-barras" aria-hidden>
                {extras.semanas.map((s, i) => (
                  <div key={s.dias}>
                    <span>{s.total > 0 ? s.total : ''}</span>
                    <i style={{ height: `${(s.total / mayor) * 72}%` }} />
                    <span>{s.dias === 0 ? 'Hoy' : i + 1}</span>
                  </div>
                ))}
              </div>
              <details className="emp-datos">
                <summary>Ver los datos</summary>
                <dl>
                  {extras.semanas.map((s) => (
                    <Dato key={s.dias} etiqueta={semana(s.dias)}>
                      {s.total}
                    </Dato>
                  ))}
                </dl>
              </details>
            </Tarjeta>
          ) : null}
          <Tarjeta id="rendimiento" titulo="Rendimiento por promoción">
            {datos.promos.length === 0 ? (
              <SinNada>Todavía no has publicado promociones.</SinNada>
            ) : (
              <Tabla
                caption="Rendimiento por promoción"
                claveDe={(p) => p.id}
                filas={datos.promos}
                columnas={[
                  { clave: 'promocion', encabezado: 'Promoción', celda: (p) => p.titulo },
                  { clave: 'vistas', encabezado: 'Vistas', alineacion: 'derecha', celda: (p) => n(p.vistas) },
                  ...(extras ? [{ clave: 'obtenidas', encabezado: 'Obtenidas', alineacion: 'derecha' as const, celda: (p: (typeof datos.promos)[number]) => n(extras.obtenidas.get(p.id) ?? 0) }] : []),
                  { clave: 'guardadas', encabezado: 'Guardadas', alineacion: 'derecha', celda: (p) => n(p.guardadas) },
                  { clave: 'compartidas', encabezado: 'Compartidas', alineacion: 'derecha', celda: (p) => n(p.compartidas) },
                  { clave: 'estado', encabezado: 'Estado', celda: (p) => <Badge variant={p.activo ? 'success' : 'secondary'}>{p.activo ? 'Activa' : 'Inactiva'}</Badge> },
                ]}
              />
            )}
          </Tarjeta>
        </>
      )}
    </div>
  )
}

// ── Origen de clientes ──────────────────────────────────────────────────────

export const RUTA_ORIGEN = '/admin/adquisicion'
const enlaceDe = (base: string, canal: string) => `${base}/?src=${canal}`

export function OrigenNuevo({
  datos,
  filtros,
  base,
  paginacion,
  cuando,
}: {
  datos: AdquisicionData | null
  filtros: { periodo?: string; canal?: string; desde?: string; hasta?: string }
  base: string
  paginacion: Paginacion
  cuando: (d: Date) => string
}) {
  const hay = Object.values(filtros).some(Boolean)
  const mayor = datos?.porCanal[0]?.registros || 1
  const recientes = (datos?.recientes ?? []).filter((r) => !filtros.canal || r.canal === filtros.canal)
  const registros = (canal: string) => datos?.porCanal.find((c) => c.canal === canal)?.registros ?? 0
  // Los de siempre, y los que alguien haya inventado y ya trajeron a alguien.
  const propios = (datos?.porCanal ?? []).filter((c) => !['directo', 'invitacion'].includes(c.canal) && !(CANALES_PREDEFINIDOS as readonly string[]).includes(c.canal) && c.canal.includes('-'))
  const enlaces = [...CANALES_PREDEFINIDOS, ...propios.map((c) => c.canal)]
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Origen de clientes">
        <Ir href={direccion(RUTA_ORIGEN, { ver: 'qr' })}>Descargar QR de registro</Ir>
        <Ir href={direccion(RUTA_ORIGEN, { ver: 'crear' })} variante="default">
          Crear enlace
        </Ir>
      </Cabecera>
      {datos ? (
        <Cifras
          etiqueta="De dónde llegan, en cifras"
          datos={[
            ['Registros', n(datos.total)],
            ['Canal que más trae', datos.porCanal[0]?.label ?? 'Ninguno'],
            ['Canales distintos', n(datos.porCanal.length)],
            ['Con canal de marketing', n(datos.conCanal)],
          ]}
        />
      ) : null}
      <Filtros ruta={RUTA_ORIGEN} etiqueta="Filtrar registros" hay={hay}>
        <CampoOpciones nombre="periodo" etiqueta="Periodo" valor={filtros.periodo} todas="Siempre" opciones={PERIODOS} />
        <CampoOpciones nombre="canal" etiqueta="Canal" valor={filtros.canal} todas="Todos" opciones={(datos?.porCanal ?? []).map((c) => [c.canal, c.label] as const)} />
        <CampoDia nombre="desde" etiqueta="Desde" valor={filtros.desde} />
        <CampoDia nombre="hasta" etiqueta="Hasta" valor={filtros.hasta} />
      </Filtros>
      {!datos ? (
        <SinNada>No se pudieron cargar los registros. Intenta de nuevo en un momento.</SinNada>
      ) : (
        <>
          <Tarjeta id="canales" titulo="De dónde llegan">
            {datos.porCanal.length === 0 ? (
              <SinNada>Nadie se registró en estas fechas.</SinNada>
            ) : (
              <>
                <div className="emp-tramos" aria-hidden>
                  {datos.porCanal.map((c) => (
                    <div key={c.canal}>
                      <span>
                        {c.label} <b>{c.registros}</b>
                      </span>
                      <i style={{ '--parte': `${Math.round((c.registros / mayor) * 100)}%` } as React.CSSProperties} />
                    </div>
                  ))}
                </div>
                <details className="emp-datos">
                  <summary>Ver los datos</summary>
                  <dl>
                    {datos.porCanal.map((c) => (
                      <Dato key={c.canal} etiqueta={c.label}>{`${c.registros}, el ${c.porcentaje} %`}</Dato>
                    ))}
                  </dl>
                </details>
              </>
            )}
          </Tarjeta>
          <Tarjeta id="enlaces" titulo="Enlaces para medir">
            <ul>
              {enlaces.map((canal) => (
                <li key={canal} className="emp-li">
                  <span>
                    <b>{canalLabel(canal)}</b>
                    <small className="emp-enlace">{enlaceDe(base, canal)}</small>
                  </span>
                  <small>{registros(canal) === 1 ? '1 registro' : `${n(registros(canal))} registros`}</small>
                  <div className="emp-acciones">
                    <Copiar texto={enlaceDe(base, canal)} etiqueta={`Copiar el enlace de ${canalLabel(canal)}`}>
                      Copiar
                    </Copiar>
                    <Ir href={direccion(RUTA_ORIGEN, { ver: 'qr', canal })} etiqueta={`Código QR de ${canalLabel(canal)}`}>
                      QR
                    </Ir>
                  </div>
                </li>
              ))}
            </ul>
          </Tarjeta>
          <Tarjeta id="ultimos" titulo="Últimos registros">
            {recientes.length === 0 ? (
              <SinNada>{hay ? 'No hay nada con ese filtro.' : 'Todavía no se ha registrado nadie.'}</SinNada>
            ) : (
              <Tabla
                caption="Últimos registros"
                claveDe={(r) => r.clienteId}
                filas={recientes.slice(paginacion.saltar, paginacion.saltar + paginacion.tomar)}
                columnas={[
                  {
                    clave: 'cliente',
                    encabezado: 'Cliente',
                    celda: (r) => (
                      <>
                        {r.nombre}
                        {r.contacto ? <small className="emp-debajo">{r.contacto}</small> : null}
                      </>
                    ),
                  },
                  { clave: 'canal', encabezado: 'Canal', celda: (r) => r.canalLabel },
                  { clave: 'fecha', encabezado: 'Registrado', celda: (r) => cuando(r.fecha) },
                ]}
              />
            )}
          </Tarjeta>
          <Paginas ruta={RUTA_ORIGEN} parametros={filtros} paginacion={paginacion} total={recientes.length} que="registros" />
        </>
      )}
    </div>
  )
}

/** «Crear enlace»: no guarda nada. El enlace vale en cuanto se comparte y aparece en la lista con su primer registro. */
export function CrearEnlace({ elegido }: { elegido: string }) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Crear enlace" volver={RUTA_ORIGEN} />
      <form action={RUTA_ORIGEN} className="emp-form-suelto">
        <input type="hidden" name="ver" value="qr" />
        <div className="emp-k emp-form">
          <h2>Enlace para promocionar</h2>
          <div className="emp-dos">
            <label className="emp-fl">
              Canal
              <SelectNativo name="canal" defaultValue={elegido || 'instagram'}>
                {CANALES_PREDEFINIDOS.map((c) => (
                  <option key={c} value={c}>
                    {canalLabel(c)}
                  </option>
                ))}
                <option value="volante">Volante</option>
                <option value="personalizado">Canal personalizado</option>
              </SelectNativo>
            </label>
            <Campo etiqueta="Nombre del canal personalizado" nombre="nombre" maxLength={40} placeholder="Ej: feria-auto" nota="Solo si elegiste «Canal personalizado»." />
          </div>
        </div>
        <Button type="submit" className="emp-cta">
          Crear enlace
        </Button>
        <Button asChild variant="secondary" className="emp-cta">
          <Link href={RUTA_ORIGEN}>Cancelar</Link>
        </Button>
      </form>
    </div>
  )
}

export function EnlaceConQr({ canal, url, qr }: { canal: string | null; url: string; qr: string | null }) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={canal ? `Enlace de ${canalLabel(canal)}` : 'QR de registro'} volver={RUTA_ORIGEN} />
      <div className="emp-k emp-codigo">
        {/* eslint-disable-next-line @next/next/no-img-element -- es un dibujo hecho aquí mismo, no una foto que optimizar */}
        {qr ? <img src={qr} alt={`Código QR que abre ${url}`} width={240} height={240} /> : null}
        <p className="emp-enlace">{url}</p>
      </div>
      <div className="emp-form-suelto emp-lista">
        <Copiar texto={url} grande>
          Copiar enlace
        </Copiar>
        {qr ? (
          <Button asChild variant="secondary" className="emp-cta">
            <a href={qr} download={`membego-qr${canal ? `-${canal}` : ''}.png`}>
              Descargar QR
            </a>
          </Button>
        ) : null}
      </div>
    </div>
  )
}
