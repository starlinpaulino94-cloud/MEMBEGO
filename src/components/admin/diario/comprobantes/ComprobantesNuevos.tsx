import { Badge } from '@/components/ui/badge'
import { Tabla, type Columna } from '@/components/ui/tabla'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import type { Paginacion } from '@/lib/paginacion'
import { direccion, enFrase } from '@/modules/admin/diario/nucleo'
import type { PagoConTarjeta, resumenDeComprobantes } from '@/modules/registros/comprobantes-nuevo'
import { ESTADOS_DE_COMPROBANTE, GRUPOS_DE_COMPROBANTES, importeDe, selloDeComprobante, TIPOS_DE_COMPROBANTE } from '@/modules/registros/panel-nuevo'
import type { getRegistro, RegistroItem } from '@/modules/registros/queries'
import { Avatar, Cabecera, CampoDia, CampoOpciones, CampoTexto, Cifras, FilaDeLista, Filtros, Opciones, Paginas, SinNada, verExportar } from '../piezas'

export const RUTA_COMPROBANTES = '/admin/facturas'

interface Comun {
  dinero: (n: number) => string
  cuando: (d: Date) => string
}
const ficha = (id: string, paso?: string) => direccion(RUTA_COMPROBANTES, { comprobante: id, ver: paso })

export function ComprobantesNuevos({
  datos,
  resumen,
  filtros,
  paginacion,
  dinero,
  cuando,
}: Comun & {
  /** `null`: no se pudo leer. */
  datos: { items: RegistroItem[]; total: number } | null
  resumen: Awaited<ReturnType<typeof resumenDeComprobantes>> | null
  filtros: { q?: string; tipo?: string; estado?: string; desde?: string; hasta?: string; grupo: string }
  paginacion: Paginacion
}) {
  const { grupo, ...campos } = filtros
  const hay = Object.values(campos).some(Boolean)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Comprobantes" texto="Se generan solos con cada cobro. Puedes verlos e imprimirlos.">
        <Ir href={verExportar(RUTA_COMPROBANTES, filtros)}>Exportar Excel</Ir>
      </Cabecera>
      {resumen ? (
        <Cifras
          etiqueta="Los comprobantes en cifras"
          datos={[
            ['Ventas', dinero(resumen.ventas)],
            ['Gratis o canjes', resumen.entregas.toLocaleString('en-US')],
            ['Pagos con tarjeta', dinero(resumen.tarjeta)],
          ]}
        />
      ) : null}
      <Filtros ruta={RUTA_COMPROBANTES} etiqueta="Buscar comprobantes" hay={hay} guardar={{ grupo }}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Nº, código TX o cliente" />
        <CampoOpciones nombre="tipo" etiqueta="Tipo" valor={filtros.tipo} todas="Todos" opciones={Object.entries(TIPOS_DE_COMPROBANTE)} />
        <CampoOpciones nombre="estado" etiqueta="Estado" valor={filtros.estado} todas="Todos" opciones={ESTADOS_DE_COMPROBANTE.map((e) => [e.clave, e.texto])} />
        <CampoDia nombre="desde" etiqueta="Desde" valor={filtros.desde} />
        <CampoDia nombre="hasta" etiqueta="Hasta" valor={filtros.hasta} />
      </Filtros>
      <Tarjeta>
        <Opciones etiqueta="Qué comprobantes ver" opciones={GRUPOS_DE_COMPROBANTES.map((g) => ({ texto: g.texto, activa: g.clave === grupo, href: direccion(RUTA_COMPROBANTES, { ...campos, grupo: g.clave }) }))} />
        {!datos ? (
          <SinNada>No se pudieron cargar los comprobantes. Intenta de nuevo en un momento.</SinNada>
        ) : datos.items.length === 0 ? (
          <SinNada>{hay || grupo ? 'No hay nada con ese filtro.' : 'Todavía no hay comprobantes. El primero aparece aquí con el primer cobro.'}</SinNada>
        ) : (
          <ul>
            {datos.items.map((r) => (
              <FilaDeLista
                key={r.id}
                delante={<Avatar nombre={r.cliente ?? 'Cliente'} />}
                titulo={`Comprobante ${r.ticketNumero}`}
                href={ficha(r.id)}
                detalle={[r.cliente, r.que, enFrase(cuando(new Date(r.fecha)))].filter(Boolean).join(', ')}
                dato={importeDe(r, dinero)}
                sello={selloDeComprobante(r)}
                acciones={
                  <Ir href={ficha(r.id, 'imprimir')} etiqueta={`Imprimir el comprobante ${r.ticketNumero}`}>
                    Imprimir
                  </Ir>
                }
              />
            ))}
          </ul>
        )}
      </Tarjeta>
      {datos ? <Paginas ruta={RUTA_COMPROBANTES} parametros={filtros} paginacion={paginacion} total={datos.total} que="comprobantes" /> : null}
      {resumen && resumen.conTarjeta.length > 0 ? (
        <Tarjeta id="con-tarjeta" titulo="Pagos con tarjeta">
          <Tabla caption="Pagos con tarjeta" filas={resumen.conTarjeta} columnas={conTarjeta({ dinero, cuando })} claveDe={(p) => p.id} />
        </Tarjeta>
      ) : null}
    </div>
  )
}

function conTarjeta({ dinero, cuando }: Comun): Columna<PagoConTarjeta>[] {
  return [
    { clave: 'fecha', encabezado: 'Fecha', celda: (p) => cuando(p.fecha) },
    { clave: 'cliente', encabezado: 'Cliente', celda: (p) => p.cliente ?? 'Cliente sin cuenta' },
    { clave: 'autorizacion', encabezado: 'Autorización', celda: (p) => p.autorizacion ?? 'Sin número' },
    { clave: 'total', encabezado: 'Total', alineacion: 'derecha', celda: (p) => <b>{p.total == null ? 'Sin monto' : dinero(p.total)}</b> },
    {
      clave: 'estado',
      encabezado: 'Estado',
      celda: (p) => {
        const sello = selloDeComprobante({ tipo: 'SALE', estado: p.estado, estadoLabel: p.estado, monto: p.total })
        return <Badge variant={sello.tono}>{sello.texto}</Badge>
      },
    },
    {
      clave: 'imprimir',
      encabezado: 'Acción',
      soloLector: true,
      alineacion: 'derecha',
      celda: (p) => (
        <Ir href={ficha(p.id, 'imprimir')} etiqueta={`Imprimir el pago con tarjeta de ${p.cliente ?? 'un cliente'}`}>
          Imprimir
        </Ir>
      ),
    },
  ]
}

export function FichaDeComprobante({ r, dinero, cuando }: Comun & { r: NonNullable<Awaited<ReturnType<typeof getRegistro>>> }) {
  const sello = selloDeComprobante(r)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={`Comprobante ${r.ticketNumero}`} volver={RUTA_COMPROBANTES}>
        <Badge variant={sello.tono}>{sello.texto}</Badge>
      </Cabecera>
      <div className="emp-cols">
        <Tarjeta id="comprobante-datos" titulo="Datos">
          <p>{[r.que, enFrase(cuando(new Date(r.fecha)))].join(', ')}</p>
          <p>
            <b>{importeDe(r, dinero)}</b>
          </p>
          <dl className="emp-lineas">
            {r.cliente ? <Dato etiqueta="Cliente">{r.cliente}</Dato> : null}
            {r.metodoCobro ? <Dato etiqueta="Método">{r.metodoCobro.toLowerCase()}</Dato> : null}
            {r.autorizacion ? <Dato etiqueta="Autorización">{r.autorizacion}</Dato> : null}
          </dl>
        </Tarjeta>
        <Tarjeta id="comprobante-detalle" titulo="Comprobante">
          <dl className="emp-lineas">
            <Dato etiqueta="Tipo">{TIPOS_DE_COMPROBANTE[r.tipo as keyof typeof TIPOS_DE_COMPROBANTE] ?? r.tipoLabel}</Dato>
            {r.empleado ? <Dato etiqueta="Atendió">{r.empleado}</Dato> : null}
            <Dato etiqueta="Estado">{sello.texto}</Dato>
            {r.cambio?.motivo ? <Dato etiqueta="Motivo">{r.cambio.motivo}</Dato> : null}
            <Dato etiqueta="Total">{importeDe(r, dinero)}</Dato>
          </dl>
          <div className="emp-acciones">
            <Ir href={ficha(r.id, 'imprimir')}>{r.impresiones > 0 ? 'Reimprimir' : 'Ver e imprimir'}</Ir>
          </div>
        </Tarjeta>
      </div>
    </div>
  )
}
