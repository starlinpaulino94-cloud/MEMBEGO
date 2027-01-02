import { Badge } from '@/components/ui/badge'
import { Tabla } from '@/components/ui/tabla'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import type { Paginacion } from '@/lib/paginacion'
import type { FiltrosDelDirectorio, getCifrasDelDirectorio, getDirectorio } from '@/modules/admin/clientela/clientes'
import { selloDeCliente } from '@/modules/admin/clientela/nucleo'
import { MEMBRESIA_OPCIONES } from '@/modules/admin/clientesFiltro'
import { direccion } from '@/modules/admin/diario/nucleo'
import { DIAS_SIN_VISITAS } from '@/modules/admin/filtrosComunes'
import { ESTADO_CLIENTE_LABEL, ESTADOS_CLIENTE } from '@/modules/riesgo/semaforo'
import { Cabecera, CampoOpciones, CampoTexto, Cifras, Filtros, Opciones, Paginas, SinNada, verExportar } from '../diario/piezas'
import { Enlace, VISTAS, type Formato } from './piezas'
import { fichaDeCliente, RUTA_CLIENTES, RUTA_MENSAJES } from './rutas'

type Opcion = { id: string; nombre: string }

export function DirectorioNuevo({
  datos,
  cifras,
  filtros,
  vista,
  planes,
  categorias,
  paginacion,
  puedeEscribir,
  dinero,
  fecha,
}: Formato & {
  datos: Awaited<ReturnType<typeof getDirectorio>> | null
  cifras: Awaited<ReturnType<typeof getCifrasDelDirectorio>> | null
  filtros: FiltrosDelDirectorio
  vista: string
  planes: Opcion[]
  categorias: Opcion[]
  paginacion: Paginacion
  puedeEscribir: boolean
}) {
  const parametros = { ...filtros }
  const hay = Object.values(filtros).some(Boolean)
  type Fila = NonNullable<typeof datos>['filas'][number]
  const ver = (c: Fila) => (
    <Ir href={fichaDeCliente(c.id)} etiqueta={`Ver a ${c.nombre}`}>
      Ver
    </Ir>
  )
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Clientes">
        <Ir href={verExportar(RUTA_CLIENTES, parametros)}>Exportar Excel</Ir>
        {puedeEscribir ? (
          <Ir href={RUTA_MENSAJES} variante="default">
            Enviar mensaje
          </Ir>
        ) : null}
      </Cabecera>
      {cifras ? (
        <Cifras
          etiqueta="Los clientes en cifras"
          datos={[
            ['Registrados', cifras.registrados.toLocaleString('en-US')],
            ['Activos', cifras.activos.toLocaleString('en-US')],
            ['En riesgo', cifras.enRiesgo.toLocaleString('en-US')],
            ['Dormidos', cifras.dormidos.toLocaleString('en-US')],
            ['Perdidos', cifras.perdidos.toLocaleString('en-US')],
          ]}
        />
      ) : null}
      <Filtros ruta={RUTA_CLIENTES} etiqueta="Buscar clientes" hay={hay} guardar={{ vista: vista || undefined }}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Nombre, correo o teléfono" />
        <CampoOpciones nombre="estado" etiqueta="Estado" valor={filtros.estado} todas="Todos" opciones={ESTADOS_CLIENTE.map((e) => [e, ESTADO_CLIENTE_LABEL[e]] as const)} />
        <CampoOpciones nombre="sinVisitas" etiqueta="Sin venir" valor={filtros.sinVisitas} todas="Da igual" opciones={DIAS_SIN_VISITAS.map((d) => [String(d), `${d} días`] as const)} />
        {planes.length > 0 ? <CampoOpciones nombre="plan" etiqueta="Plan" valor={filtros.plan} todas="Todos" opciones={planes.map((p) => [p.id, p.nombre] as const)} /> : null}
        <CampoOpciones nombre="membresia" etiqueta="Membresía" valor={filtros.membresia} todas="Da igual" opciones={MEMBRESIA_OPCIONES.map((m) => [m.clave, m.label] as const)} />
        <CampoOpciones
          nombre="nuevos"
          etiqueta="Registrados"
          valor={filtros.nuevos}
          todas="Cualquier fecha"
          opciones={[
            ['7', 'Últimos 7 días'],
            ['30', 'Últimos 30 días'],
            ['90', 'Últimos 90 días'],
          ]}
        />
        {categorias.length > 0 ? <CampoOpciones nombre="vehiculo" etiqueta="Vehículo" valor={filtros.vehiculo} todas="Cualquiera" opciones={categorias.map((c) => [c.id, c.nombre] as const)} /> : null}
      </Filtros>
      <Opciones etiqueta="Cómo ver los clientes" opciones={VISTAS.map(([v, texto]) => ({ texto, activa: v === vista, href: direccion(RUTA_CLIENTES, { ...parametros, vista: v }) }))} />
      <Tarjeta id="directorio" titulo={vista === 'tabla' ? 'Todos' : undefined}>
        {!datos ? (
          <SinNada>No se pudieron cargar los clientes. Intenta de nuevo en un momento.</SinNada>
        ) : datos.filas.length === 0 ? (
          <SinNada>{hay ? 'No hay nada con ese filtro.' : 'Todavía no tienes clientes registrados.'}</SinNada>
        ) : vista === 'tabla' ? (
          <Tabla
            caption="Clientes"
            claveDe={(c) => c.id}
            filas={datos.filas}
            columnas={[
              {
                clave: 'cliente',
                encabezado: 'Cliente',
                celda: (c) => (
                  <>
                    <b>{c.nombre}</b>
                    <small className="emp-debajo">{c.email}</small>
                  </>
                ),
              },
              { clave: 'telefono', encabezado: 'Teléfono', celda: (c) => c.telefono ?? 'Sin teléfono' },
              { clave: 'registrado', encabezado: 'Registrado', celda: (c) => fecha(c.registrado) },
              { clave: 'visita', encabezado: 'Última visita', celda: (c) => (c.ultimaVisita ? fecha(c.ultimaVisita) : 'Nunca vino') },
              {
                clave: 'estado',
                encabezado: 'Estado',
                celda: (c) => {
                  const s = selloDeCliente(c.estado)
                  return <Badge variant={s.tono}>{s.texto}</Badge>
                },
              },
              { clave: 'ver', encabezado: 'Ver', soloLector: true, celda: ver },
            ]}
          />
        ) : (
          <Tabla
            caption="Clientes"
            claveDe={(c) => c.id}
            filas={datos.filas}
            columnas={[
              { clave: 'cliente', encabezado: 'Cliente', celda: (c) => <b>{c.nombre}</b> },
              { clave: 'pedidos', encabezado: 'Pedidos', alineacion: 'derecha', celda: (c) => c.pedidos },
              ...(datos.filas[0]!.comprado != null ? [{ clave: 'comprado', encabezado: 'Ha comprado', alineacion: 'derecha' as const, celda: (c: Fila) => dinero(c.comprado ?? 0) }] : []),
              { clave: 'membresia', encabezado: 'Membresía', celda: (c) => (c.conMembresia ? <Badge variant="success">Activa</Badge> : 'No') },
              { clave: 'ver', encabezado: 'Ver', soloLector: true, celda: (c) => <Enlace href={fichaDeCliente(c.id)}>Ver<span className="sr-only"> a {c.nombre}</span></Enlace> },
            ]}
          />
        )}
      </Tarjeta>
      {datos ? <Paginas ruta={RUTA_CLIENTES} parametros={{ ...parametros, vista: vista || undefined }} paginacion={paginacion} total={datos.total} que="clientes" /> : null}
    </div>
  )
}
