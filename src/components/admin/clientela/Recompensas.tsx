import { Badge } from '@/components/ui/badge'
import { BotonImprimir } from '@/components/ui/boton-imprimir'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ReporteImprimible } from '@/components/ui/reporte-imprimible'
import { Switch } from '@/components/ui/switch'
import { Tabla } from '@/components/ui/tabla'
import { Textarea } from '@/components/ui/textarea'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { enlaceWhatsApp } from '@/lib/whatsapp'
import type { Paginacion } from '@/lib/paginacion'
import { type Sello } from '@/modules/admin/clientela/nucleo'
import { direccion } from '@/modules/admin/diario/nucleo'
import { confirmarCanjePromocion } from '@/modules/promociones/canjeActions'
import { enviarRecordatorioSeguimiento, guardarSeguimientoConfig } from '@/modules/seguimiento/actions'
import type { SeguimientoConfig } from '@/modules/seguimiento/config'
import type { ConversionPromo, getSeguimiento, SeguimientoItem } from '@/modules/seguimiento/queries'
import { FormAccion, type Accion } from '../diario/FormAccion'
import { Avatar, Cabecera, CampoDia, CampoOpciones, CampoTexto, Cifras, FilaDeLista, Filtros, Opciones, Paginas, SinNada, verExportar } from '../diario/piezas'
import type { Formato } from './piezas'
import { fichaDeCliente } from './rutas'

export const RUTA_RECOMPENSAS = '/admin/seguimiento'
type Datos = Awaited<ReturnType<typeof getSeguimiento>>
type Filtros_ = { q?: string; promo?: string; estado?: string; desde?: string; hasta?: string }
type Promo = { id: string; titulo: string }

const GRUPOS = [
  ['', 'Todo'],
  ['POR_VENCER', 'Por vencer'],
  ['SIN_USAR', 'Disponible'],
  ['USADO', 'Usada'],
  ['VENCIDO', 'Vencida'],
] as const

function sello(r: SeguimientoItem, umbral: number, ahora: Date): Sello {
  if (r.estado === 'USADO') return { texto: 'Usada', tono: 'secondary' }
  if (r.estado === 'VENCIDO') return { texto: 'Vencida', tono: 'destructive' }
  return r.venceAt && r.venceAt.getTime() - ahora.getTime() <= umbral * 86_400_000 ? { texto: 'Por vencer', tono: 'warning' } : { texto: 'Disponible', tono: 'success' }
}
const tasa = (n: number | null) => (n == null ? 'Sin datos' : `${n} %`)
const ficha = (id: string, ver?: string) => direccion(RUTA_RECOMPENSAS, { recompensa: id, ver })

export function RecompensasNuevas({
  datos,
  promos,
  filtros,
  config,
  paginacion,
  ahora,
  puedeRecordar,
  puedeConfigurar,
  fecha,
}: {
  datos: Datos | null
  promos: Promo[]
  filtros: Filtros_
  config: SeguimientoConfig
  paginacion: Paginacion
  ahora: Date
  puedeRecordar: boolean
  puedeConfigurar: boolean
  fecha: Formato['fecha']
}) {
  const hay = Object.values(filtros).some(Boolean)
  const k = datos?.kpis
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Seguimiento de recompensas" texto="La tasa de uso compara las usadas con las que vencieron.">
        <Ir href={direccion(`${RUTA_RECOMPENSAS}/imprimir`, filtros)}>Reporte imprimible</Ir>
        {puedeConfigurar ? <Ir href={direccion(RUTA_RECOMPENSAS, { ver: 'avisos' })}>Configurar avisos</Ir> : null}
      </Cabecera>
      {k ? (
        <Cifras
          etiqueta="Las recompensas en cifras"
          datos={[
            ['Otorgadas', k.total.toLocaleString('en-US')],
            ['Usadas', k.usados.toLocaleString('en-US')],
            ['Sin usar', k.sinUsar.toLocaleString('en-US')],
            ['Por vencer', k.porVencer.toLocaleString('en-US')],
            ['Tasa de uso', tasa(k.tasaUso)],
            ...(k.antiguedadPromedioSinUsar != null ? ([['Días sin usar', k.antiguedadPromedioSinUsar]] as const) : []),
          ]}
        />
      ) : null}
      <Filtros ruta={RUTA_RECOMPENSAS} etiqueta="Buscar recompensas" hay={hay}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Cliente, teléfono o correo" />
        {promos.length > 0 ? <CampoOpciones nombre="promo" etiqueta="Recompensa" valor={filtros.promo} todas="Todas" opciones={promos.map((p) => [p.id, p.titulo] as const)} /> : null}
        <CampoOpciones nombre="estado" etiqueta="Estado" valor={filtros.estado} todas="Todos" opciones={GRUPOS.filter(([v]) => v)} />
        <CampoDia nombre="desde" etiqueta="Desde" valor={filtros.desde} />
        <CampoDia nombre="hasta" etiqueta="Hasta" valor={filtros.hasta} />
      </Filtros>
      <Tarjeta>
        <Opciones
          etiqueta="Qué recompensas ver"
          opciones={GRUPOS.map(([v, texto]) => ({ texto, activa: v === (filtros.estado ?? ''), href: direccion(RUTA_RECOMPENSAS, { ...filtros, estado: v }) }))}
        />
        {!datos ? (
          <SinNada>No se pudieron cargar las recompensas. Intenta de nuevo en un momento.</SinNada>
        ) : datos.items.length === 0 ? (
          <SinNada>{hay ? 'No hay nada con ese filtro.' : 'Todavía no has entregado recompensas.'}</SinNada>
        ) : (
          <ul>
            {datos.items.map((r) => (
              <FilaDeLista
                key={r.compraId}
                delante={<Avatar nombre={r.cliente} />}
                titulo={r.cliente}
                href={ficha(r.compraId)}
                detalle={`${r.promocion}${r.usosIncluidos > 1 ? `, ${r.usosRestantes} de ${r.usosIncluidos} usos` : ''}`}
                dato={r.usadoAt ? fecha(r.usadoAt) : r.venceAt ? fecha(r.venceAt) : null}
                sello={sello(r, config.umbralPorVencerDias, ahora)}
                acciones={
                  r.estado === 'SIN_USAR' && puedeRecordar ? (
                    <Ir href={ficha(r.compraId, 'avisar')} etiqueta={`Avisarle a ${r.cliente}`}>
                      Avisarle
                    </Ir>
                  ) : null
                }
              />
            ))}
          </ul>
        )}
      </Tarjeta>
      {datos ? <Paginas ruta={RUTA_RECOMPENSAS} parametros={filtros} paginacion={paginacion} total={datos.total} que="recompensas" /> : null}
      {datos?.truncado ? <p className="emp-mut">Son muchas: aquí salen las más recientes. Filtra por fechas para ver las anteriores.</p> : null}
    </div>
  )
}

export function FichaDeRecompensa({
  r,
  mensaje,
  umbral,
  ahora,
  puedeRecordar,
  verCliente,
  cuando,
  fecha,
}: {
  r: SeguimientoItem
  mensaje: string
  umbral: number
  ahora: Date
  puedeRecordar: boolean
  verCliente: boolean
  cuando: (d: Date) => string
  fecha: Formato['fecha']
}) {
  const s = sello(r, umbral, ahora)
  const sinUsar = r.estado === 'SIN_USAR'
  const wa = enlaceWhatsApp(r.telefono, mensaje)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={r.cliente} volver={RUTA_RECOMPENSAS}>
        <Badge variant={s.tono}>{s.texto}</Badge>
      </Cabecera>
      <div className="emp-cols">
        <Tarjeta id="recompensa-datos" titulo="Datos">
          <p>
            {r.promocion}
            {r.venceAt ? `, vence el ${fecha(r.venceAt)}` : ''}
          </p>
        </Tarjeta>
        {(sinUsar && puedeRecordar) || verCliente ? (
          <Tarjeta id="recompensa-acciones" titulo="Acciones">
            <div className="emp-acciones">
              {sinUsar && puedeRecordar ? (
                <Ir href={ficha(r.compraId, 'avisar')} variante="default">
                  Avisarle
                </Ir>
              ) : null}
              {verCliente ? <Ir href={fichaDeCliente(r.clienteId)}>Ver ficha del cliente</Ir> : null}
            </div>
          </Tarjeta>
        ) : null}
      </div>
      <Tarjeta id="recompensa" titulo="La recompensa">
        <dl className="emp-lineas">
          <Dato etiqueta="Otorgado">{fecha(r.otorgadoAt)}</Dato>
          <Dato etiqueta="Vence">{r.venceAt ? fecha(r.venceAt) : 'No vence'}</Dato>
          <Dato etiqueta="Usado">{r.usadoAt ? `${cuando(r.usadoAt)}${r.usadoPor ? `, lo atendió ${r.usadoPor}` : ''}${r.canjeInterno ? ', canje interno' : ''}` : 'todavía no'}</Dato>
          {r.usosIncluidos > 1 ? <Dato etiqueta="Usos que quedan">{`${r.usosRestantes} de ${r.usosIncluidos}`}</Dato> : null}
        </dl>
        <div className="emp-acciones">
          {sinUsar && wa ? (
            <Button asChild variant="secondary">
              <a href={wa} target="_blank" rel="noopener noreferrer">
                Contactar por WhatsApp
              </a>
            </Button>
          ) : null}
          {sinUsar && r.email ? (
            <Button asChild variant="secondary">
              <a href={`mailto:${r.email}?subject=${encodeURIComponent(`Tu ${r.promocion} te espera`)}&body=${encodeURIComponent(mensaje)}`}>Contactar por correo</a>
            </Button>
          ) : null}
          {sinUsar && puedeRecordar ? <Ir href={ficha(r.compraId, 'avisar')}>Enviar recordatorio dentro de la app</Ir> : null}
          {sinUsar && r.qrTokenId ? <Ir href={ficha(r.compraId, 'canjear')}>Canjear sin QR</Ir> : null}
        </div>
      </Tarjeta>
    </div>
  )
}

export function AvisarRecompensa({ r, mensaje }: { r: SeguimientoItem; mensaje: string }) {
  const { compraId } = r
  const avisar: Accion = async () => {
    'use server'
    const x = await enviarRecordatorioSeguimiento(compraId)
    return { success: x.ok, error: x.error }
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={r.cliente} volver={ficha(compraId)} />
      <FormAccion accion={avisar} exito="Recordatorio enviado." volver={ficha(compraId)} boton="Sí, enviar" cancelar="No, volver">
        <h2>¿Enviar recordatorio?</h2>
        <p>Le llega dentro de Membego:</p>
        <p className="emp-aviso">{mensaje}</p>
      </FormAccion>
    </div>
  )
}

export function CanjearSinQr({ r }: { r: SeguimientoItem }) {
  const { compraId } = r
  const qrTokenId = r.qrTokenId ?? ''
  const canjear: Accion = async (_, datos) => {
    'use server'
    const f = new FormData()
    f.set('compraId', compraId)
    f.set('qrTokenId', qrTokenId)
    f.set('interno', '1')
    f.set('notas', String(datos.get('notas') ?? '').slice(0, 300))
    const x = await confirmarCanjePromocion({}, f)
    return { success: x.success, error: x.error }
  }
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={r.cliente} volver={ficha(compraId)} />
      <FormAccion accion={canjear} exito="Recompensa canjeada." volver={ficha(compraId)} boton="Sí, canjear sin QR" cancelar="No, volver">
        <h2>¿Canjear sin QR?</h2>
        <p>{r.promocion}. Quedará registrado como canje interno.</p>
        <label className="emp-fl">
          Motivo o notas
          <Input name="notas" maxLength={300} placeholder="Opcional" autoComplete="off" />
        </label>
      </FormAccion>
    </div>
  )
}

export function ConfigurarAvisos({ config, promos }: { config: SeguimientoConfig; promos: Promo[] }) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Configuración del seguimiento" volver={RUTA_RECOMPENSAS} />
      <FormAccion accion={guardarSeguimientoConfig as Accion} exito="Configuración guardada." volver={RUTA_RECOMPENSAS} boton="Guardar" className="emp-form-suelto emp-form-ancho emp-form-orden">
        <div className="emp-k emp-form">
          <h2>Avisos</h2>
          <label className="emp-li emp-interruptor">
            <span>Recordatorio automático diario</span>
            <Switch name="recordatorioAuto" defaultChecked={config.recordatorioAuto} />
          </label>
          <div className="emp-dos">
            <label className="emp-fl">
              Recordar cuando falten (días)
              <Input name="recordatorioDiasAntes" type="number" inputMode="numeric" min="1" max="90" required defaultValue={config.recordatorioDiasAntes} />
            </label>
            <label className="emp-fl">
              No repetir antes de (días)
              <Input name="recordatorioFrecuenciaDias" type="number" inputMode="numeric" min="1" max="90" required defaultValue={config.recordatorioFrecuenciaDias} />
            </label>
          </div>
          <label className="emp-fl">
            Marcar «Por vencer» cuando falten (días)
            <Input name="umbralPorVencerDias" type="number" inputMode="numeric" min="1" max="90" required defaultValue={config.umbralPorVencerDias} />
          </label>
          <label className="emp-fl">
            Plantilla del mensaje
            <Textarea name="plantillaMensaje" maxLength={500} rows={5} required defaultValue={config.plantillaMensaje} />
          </label>
        </div>
        <div className="emp-cols" data-al-final>
          <Tarjeta id="variables" titulo="Variables">
            <p>Se cambian solas por el dato de cada persona.</p>
            <dl className="emp-lineas">
              <Dato etiqueta="{cliente}">su nombre</Dato>
              <Dato etiqueta="{empresa}">tu negocio</Dato>
              <Dato etiqueta="{recompensa}">lo que ganó</Dato>
              <Dato etiqueta="{vence}">hasta cuándo</Dato>
            </dl>
          </Tarjeta>
          {promos.length > 0 ? (
            <Tarjeta id="rastreadas" titulo="Recompensas rastreadas">
              {promos.map((p) => (
                <label key={p.id} className="emp-li emp-interruptor">
                  <span>{p.titulo}</span>
                  <input type="hidden" name="promoTodas" value={p.id} />
                  <Switch name="promoRastrear" value={p.id} defaultChecked={!config.promosExcluidas.includes(p.id)} />
                </label>
              ))}
            </Tarjeta>
          ) : null}
        </div>
      </FormAccion>
    </div>
  )
}

export function ReporteDeRecompensas({
  empresa,
  periodo,
  generado,
  datos,
  conversion,
  filtros,
  paginacion,
  fecha,
}: {
  empresa: string
  periodo: string
  generado: string
  datos: Datos
  conversion: ConversionPromo[]
  filtros: Filtros_
  paginacion: Paginacion
  fecha: Formato['fecha']
}) {
  const k = datos.kpis
  const ruta = `${RUTA_RECOMPENSAS}/imprimir`
  const cifras = [
    ['Otorgadas', k.total],
    ['Usadas', k.usados],
    ['Vencidas', k.vencidos],
    ['Tasa de uso', tasa(k.tasaUso)],
  ] as const
  const detalle = (filas: SeguimientoItem[]) => (
    <Tabla
      caption="Detalle"
      claveDe={(r) => r.compraId}
      filas={filas}
      columnas={[
        { clave: 'cliente', encabezado: 'Cliente', celda: (r) => r.cliente },
        { clave: 'recompensa', encabezado: 'Recompensa', celda: (r) => r.promocion },
        { clave: 'otorgado', encabezado: 'Otorgado', celda: (r) => fecha(r.otorgadoAt) },
        { clave: 'vence', encabezado: 'Vence', celda: (r) => (r.venceAt ? fecha(r.venceAt) : 'No vence') },
        { clave: 'usado', encabezado: 'Usado', celda: (r) => (r.usadoAt ? fecha(r.usadoAt) : 'No') },
      ]}
    />
  )
  const porRecompensa = (
    <Tabla
      caption="Por recompensa"
      claveDe={(c) => c.promocionId}
      filas={conversion}
      columnas={[
        { clave: 'que', encabezado: 'Recompensa', celda: (c) => c.titulo },
        { clave: 'total', encabezado: 'Otorgadas', alineacion: 'derecha', celda: (c) => c.total },
        { clave: 'usadas', encabezado: 'Usadas', alineacion: 'derecha', celda: (c) => c.usados },
        { clave: 'vencidas', encabezado: 'Vencidas', alineacion: 'derecha', celda: (c) => c.vencidos },
        { clave: 'tasa', encabezado: 'Tasa de uso', alineacion: 'derecha', celda: (c) => tasa(c.tasaUso) },
      ]}
    />
  )
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Reporte de recompensas" texto={periodo} volver={direccion(RUTA_RECOMPENSAS, filtros)}>
        <BotonImprimir />
        <Ir href={verExportar(RUTA_RECOMPENSAS, filtros)}>Exportar Excel</Ir>
      </Cabecera>
      <Cifras etiqueta="El reporte en cifras" datos={cifras.map(([n, v]) => [n, v] as const)} />
      {conversion.length > 0 ? (
        <Tarjeta id="por-recompensa" titulo="Por recompensa">
          {porRecompensa}
        </Tarjeta>
      ) : null}
      <Tarjeta id="detalle" titulo="Detalle">
        {datos.items.length === 0 ? <SinNada>No hay nada con ese filtro.</SinNada> : detalle(datos.items.slice(paginacion.saltar, paginacion.saltar + paginacion.tomar))}
      </Tarjeta>
      <Paginas ruta={ruta} parametros={filtros} paginacion={paginacion} total={datos.items.length} que="recompensas" />
      {/* En papel va completo: la hoja no tiene «página siguiente». */}
      <ReporteImprimible soloPapel titulo={`Reporte de recompensas, ${empresa}`} subtitulo={periodo} generadoEn={generado}>
        <p>{cifras.map(([n, v]) => `${n}: ${v}`).join('. ')}.</p>
        {conversion.length > 0 ? porRecompensa : null}
        {detalle(datos.items)}
      </ReporteImprimible>
    </div>
  )
}
