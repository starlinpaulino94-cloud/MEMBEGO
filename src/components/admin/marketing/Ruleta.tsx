import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabla } from '@/components/ui/tabla'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { direccion } from '@/modules/admin/diario/nucleo'
import { cuantoSale, selloActiva } from '@/modules/admin/marketing/nucleo'
import type { getRuletaDesde } from '@/modules/admin/marketing/premios'
import type { getRuletaPremiosAdmin } from '@/modules/engagement/ruleta'
import { cambiarActivoRuletaPremio, eliminarRuletaPremio } from '@/modules/gamificacion/ruletaActions'
import { Enlace } from '../clientela/piezas'
import type { Accion } from '../diario/FormAccion'
import { Cabecera, Opciones, SinNada } from '../diario/piezas'
import { PremiosDeRuleta } from './PremiosDeRuleta'
import { Confirmar } from './piezas'
import { premioDeRuleta, RUTA_RULETA } from './rutas'

export type PremioDeRuleta = Awaited<ReturnType<typeof getRuletaPremiosAdmin>>[number]
const n = (x: number) => x.toLocaleString('en-US')
const entrega = (p: PremioDeRuleta) => (p.tipo === 'NADA' ? 'Sin premio' : (p.promocion?.titulo ?? 'Falta elegir la promoción'))

export function RuletaNueva({ premios, mes, tabla }: { premios: PremioDeRuleta[]; mes: Awaited<ReturnType<typeof getRuletaDesde>> | null; tabla: boolean }) {
  const total = premios.reduce((s, p) => s + (p.activo ? p.probabilidad : 0), 0)
  const vacia = <SinNada>Todavía no hay premios. Crea al menos dos, uno de ellos «Sigue participando».</SinNada>
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Ruleta de premios">
        <Ir href={premioDeRuleta('nuevo')}>Nuevo premio</Ir>
      </Cabecera>
      <Opciones
        etiqueta="Cómo ver los premios"
        opciones={[
          { texto: 'Lista', href: RUTA_RULETA, activa: !tabla },
          { texto: 'Tabla', href: direccion(RUTA_RULETA, { vista: 'tabla' }), activa: tabla },
        ]}
      />
      {tabla ? (
        <Tarjeta id="ruleta-tabla" titulo="Premios al detalle">
          {premios.length === 0 ? (
            vacia
          ) : (
            <Tabla
              caption="Premios al detalle"
              claveDe={(p) => p.id}
              filas={premios}
              columnas={[
                { clave: 'premio', encabezado: 'Premio', celda: (p) => <Enlace href={premioDeRuleta(p.id)}>{p.nombre}</Enlace> },
                { clave: 'entrega', encabezado: 'Entrega', celda: entrega },
                { clave: 'probabilidad', encabezado: 'Probabilidad', tipo: 'numero', valor: (p) => p.probabilidad },
                {
                  clave: 'estado',
                  encabezado: 'Estado',
                  celda: (p) => {
                    const s = selloActiva(p.activo)
                    return <Badge variant={s.tono}>{s.texto}</Badge>
                  },
                },
                {
                  clave: 'acciones',
                  encabezado: 'Acciones',
                  soloLector: true,
                  celda: (p) => (
                    <span className="emp-acciones">
                      <Ir href={premioDeRuleta(p.id)} etiqueta={`Editar ${p.nombre}`}>
                        Editar
                      </Ir>
                      <Ir href={premioDeRuleta(p.id, p.activo ? 'pausar' : 'reanudar')} etiqueta={`${p.activo ? 'Pausar' : 'Reanudar'} ${p.nombre}`}>
                        {p.activo ? 'Pausar' : 'Reanudar'}
                      </Ir>
                    </span>
                  ),
                },
              ]}
            />
          )}
        </Tarjeta>
      ) : (
        <div className="emp-cols" data-dos>
          <Tarjeta id="ruleta-premios" titulo="Premios">
            {premios.length === 0 ? vacia : <PremiosDeRuleta premios={premios.map((p) => ({ id: p.id, nombre: p.nombre, sale: cuantoSale(p.probabilidad, p.activo, total), tipo: p.tipo, promocionId: p.promocionId, peso: p.probabilidad, color: p.color, orden: p.orden, activo: p.activo }))} />}
            {/* Lleva al formulario con el nombre puesto: un premio sin decir qué entrega no se puede crear. */}
            <form action={RUTA_RULETA} className="emp-anotar">
              <input type="hidden" name="premio" value="nuevo" />
              <Input name="nombre" aria-label="Premio nuevo" placeholder="Premio nuevo" maxLength={60} required autoComplete="off" />
              <Button type="submit">Agregar</Button>
            </form>
          </Tarjeta>
          <Tarjeta id="ruleta-mes" titulo="Este mes">
            {mes ? (
              <dl className="emp-nums">
                {[
                  ['Tiradas', mes.tiradas],
                  ['Premios entregados', mes.entregados],
                  ['Canjeados', mes.canjeados],
                ].map(([texto, valor]) => (
                  <div key={texto}>
                    <dt>{texto}</dt>
                    <dd>{n(Number(valor))}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <p className="emp-mut">Cámbiala aquí y gírala como cliente en Cuenta, Ruleta de premios.</p>
          </Tarjeta>
        </div>
      )}
    </div>
  )
}

export function CambiarPremio({ id, nombre, ver }: { id: string; nombre: string; ver: 'pausar' | 'reanudar' | 'eliminar' }) {
  const hacer: Accion = async () => {
    'use server'
    const { ok } = ver === 'eliminar' ? await eliminarRuletaPremio(id) : await cambiarActivoRuletaPremio(id, ver === 'reanudar')
    return ok ? { ok } : { error: 'No se pudo. Intenta de nuevo.' }
  }
  const t = {
    pausar: ['¿Pausar este premio?', 'Deja de salir en la ruleta. Lo que ya ganaron tus clientes no se toca.', 'Sí, pausar', 'Premio en pausa.'],
    reanudar: ['¿Reanudar este premio?', 'Vuelve a salir en la ruleta desde ahora.', 'Sí, reanudar', 'Premio activo.'],
    eliminar: ['¿Eliminar este premio?', 'Sale de la ruleta y no se puede deshacer. Lo que ya ganaron tus clientes no se toca.', 'Sí, eliminar premio', 'Premio eliminado.'],
  }[ver]
  return <Confirmar titulo={nombre} volver={ver === 'eliminar' ? premioDeRuleta(id) : direccion(RUTA_RULETA, { vista: 'tabla' })} despues={ver === 'eliminar' ? RUTA_RULETA : undefined} pregunta={t[0]!} dice={t[1]} boton={t[2]!} exito={t[3]!} peligro={ver === 'eliminar'} accion={hacer} />
}
