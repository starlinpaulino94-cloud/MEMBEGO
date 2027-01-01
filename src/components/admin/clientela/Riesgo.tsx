import { Badge } from '@/components/ui/badge'
import { Dato, Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import type { Paginacion } from '@/lib/paginacion'
import { diasPara, loQueLeQueda, mensajeDeRiesgo, sinVenir } from '@/modules/admin/clientela/nucleo'
import { direccion } from '@/modules/admin/diario/nucleo'
import { DIAS_PARA_VENCER, DIAS_SIN_VISITAS } from '@/modules/admin/filtrosComunes'
import type { ClienteEnRiesgo, ResultadoRiesgo } from '@/modules/riesgo'
import { Avatar, Cabecera, CampoOpciones, CampoTexto, Cifras, FilaDeLista, Filtros, Paginas, SinNada, verExportar } from '../diario/piezas'
import { Escribirle, type Formato } from './piezas'
import { fichaDeCliente, RUTA_MENSAJES } from './rutas'

export const RUTA_RIESGO = '/admin/riesgo'

const mensajeDe = (c: ClienteEnRiesgo, ahora: Date) => mensajeDeRiesgo({ nombre: c.nombre, plan: c.plan, esIlimitado: c.esIlimitado, usosRestantes: c.usosRestantes, diasParaVencer: c.fechaVencimiento ? diasPara(c.fechaVencimiento, ahora) : null })

const situacion = (c: ClienteEnRiesgo, ahora: Date) => [sinVenir(c.ultimaVisita, ahora), loQueLeQueda({ esIlimitado: c.esIlimitado, restantes: c.usosRestantes })].join(', ')

export function RiesgoNuevo({
  datos,
  filtros,
  paginacion,
  puede,
  ahora,
  dinero,
}: {
  datos: ResultadoRiesgo | null
  filtros: { q?: string; sinVisitas: string; vence?: string; usos?: string }
  paginacion: Paginacion
  puede: { escribir: boolean; verFicha: boolean }
  ahora: Date
  dinero: Formato['dinero']
}) {
  const hay = Boolean(filtros.q || filtros.vence || filtros.usos || filtros.sinVisitas !== '30')
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Clientes en riesgo">
        {puede.verFicha ? <Ir href={verExportar(RUTA_RIESGO, filtros)}>Exportar Excel</Ir> : null}
        {puede.escribir ? (
          <Ir href={direccion(RUTA_MENSAJES, { a: 'inactivos' })} variante="default">
            Notificar a este grupo
          </Ir>
        ) : null}
      </Cabecera>
      {datos ? (
        <Cifras
          etiqueta="El riesgo en cifras"
          datos={[
            ['En riesgo', datos.total.toLocaleString('en-US')],
            ['Pagan por su plan', dinero(datos.importeTotal)],
            ['Sin venir', filtros.sinVisitas === '0' ? 'Da igual' : `${filtros.sinVisitas} días o más`],
            ['Valor en juego', dinero(datos.valorTotal)],
            ['Nunca vinieron', datos.nuncaVinieron.toLocaleString('en-US')],
          ]}
        />
      ) : null}
      <Filtros ruta={RUTA_RIESGO} etiqueta="Buscar clientes en riesgo" hay={hay}>
        <CampoTexto nombre="q" etiqueta="Buscar" valor={filtros.q} pista="Cliente" />
        <CampoOpciones nombre="sinVisitas" etiqueta="Sin venir" valor={filtros.sinVisitas} opciones={[['0', 'Da igual'], ...DIAS_SIN_VISITAS.map((d) => [String(d), `${d} días`] as const)]} />
        <CampoOpciones nombre="vence" etiqueta="Vence en" valor={filtros.vence} todas="Da igual" opciones={DIAS_PARA_VENCER.map((d) => [String(d), `${d} días`] as const)} />
        <CampoOpciones nombre="usos" etiqueta="Usos" valor={filtros.usos} todas="Da igual" opciones={[['con', 'Solo con usos sin consumir']]} />
      </Filtros>
      <Tarjeta>
        {!datos ? (
          <SinNada>No se pudieron cargar los clientes en riesgo. Intenta de nuevo en un momento.</SinNada>
        ) : datos.items.length === 0 ? (
          <SinNada>Nadie en riesgo con estos criterios.</SinNada>
        ) : (
          <ul>
            {datos.items.map((c) => (
              <FilaDeLista
                key={c.membershipId}
                delante={<Avatar nombre={c.nombre} />}
                titulo={c.nombre}
                href={direccion(RUTA_RIESGO, { cliente: c.clienteId })}
                detalle={situacion(c, ahora)}
                dato={dinero(c.importe)}
                sello={{ texto: 'En riesgo', tono: 'warning' }}
                acciones={<Escribirle persona={c} mensaje={mensajeDe(c, ahora)} asunto="Te esperamos" texto="Enviar recordatorio" ficha={puede.verFicha ? fichaDeCliente(c.clienteId) : undefined} />}
              />
            ))}
          </ul>
        )}
      </Tarjeta>
      {datos ? <Paginas ruta={RUTA_RIESGO} parametros={filtros} paginacion={paginacion} total={datos.total} que="clientes" /> : null}
    </div>
  )
}

export function FichaDeRiesgo({ c, verFicha, ahora, dinero, fecha }: Formato & { c: ClienteEnRiesgo; verFicha: boolean; ahora: Date }) {
  return (
    <div className="emp-pantalla">
      <Cabecera titulo={c.nombre} volver={RUTA_RIESGO}>
        <Badge variant="warning">En riesgo</Badge>
      </Cabecera>
      <div className="emp-cols">
        <Tarjeta id="riesgo-datos" titulo="Datos">
          <p>{situacion(c, ahora)}</p>
          <dl className="emp-lineas">
            <Dato etiqueta="Última visita">{c.ultimaVisita ? fecha(c.ultimaVisita) : 'Nunca vino'}</Dato>
            <Dato etiqueta="Teléfono">{c.telefono ?? 'Sin teléfono'}</Dato>
          </dl>
        </Tarjeta>
        <Tarjeta id="riesgo-acciones" titulo="Acciones">
          <div className="emp-acciones">
            <Escribirle persona={c} mensaje={mensajeDe(c, ahora)} asunto="Te esperamos" texto="Enviar recordatorio" />
          </div>
        </Tarjeta>
      </div>
      <Tarjeta id="riesgo-juego" titulo="En juego">
        <dl className="emp-lineas">
          <Dato etiqueta="Plan">{c.plan}</Dato>
          <Dato etiqueta="Usos sin consumir">{c.esIlimitado ? 'Ilimitados' : c.usosRestantes}</Dato>
          <Dato etiqueta="Paga por su plan">{dinero(c.importe)}</Dato>
          <Dato etiqueta="Valor en juego">{dinero(c.valorEnJuego)}</Dato>
          {c.fechaVencimiento ? <Dato etiqueta="Vence">{fecha(c.fechaVencimiento)}</Dato> : null}
        </dl>
        {verFicha ? (
          <div className="emp-acciones">
            <Ir href={fichaDeCliente(c.clienteId)}>Ver ficha</Ir>
          </div>
        ) : null}
      </Tarjeta>
    </div>
  )
}
