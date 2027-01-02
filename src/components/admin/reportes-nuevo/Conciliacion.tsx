import { redirect } from 'next/navigation'
import { Ir, Tarjeta } from '@/components/admin/inicio-nuevo/piezas'
import { puedeFuncion, requireSection } from '@/lib/auth/guards'
import { direccion, type Parametros } from '@/modules/admin/diario/nucleo'
import { contextoDeReporte } from '@/modules/admin/reportes/contexto'
import { COMPROBACIONES, cuantos, uno } from '@/modules/admin/reportes/nucleo'
import { conciliar } from '@/modules/observabilidad/conciliacion'
import { Avatar, Cabecera, CampoOpciones, FilaDeLista, Filtros, Opciones, SinNada } from '../diario/piezas'
import { Actualizar } from './Actualizar'
import { Caso, Casos } from './Casos'

const RUTA = '/admin/conciliacion'
const VENTANAS = [
  ['7', 'Últimos 7 días'],
  ['30', 'Últimos 30 días'],
  ['90', 'Últimos 90 días'],
  ['365', 'Último año'],
] as const
const VISTAS = [
  ['', 'Todo'],
  ['cuadra', 'Cuadra'],
  ['diferencia', 'Diferencia'],
] as const

export async function Conciliacion({ companyId, sp }: { companyId: string; sp: Parametros }) {
  const dias = VENTANAS.find(([v]) => v === uno(sp, 'dias'))?.[0] ?? '7'
  const estado = VISTAS.find(([v]) => v === uno(sp, 'estado'))?.[0] ?? ''
  const a = (extra: Record<string, string | undefined> = {}) => direccion(RUTA, { dias: dias === '7' ? undefined : dias, estado: estado || undefined, ...extra })
  const ctx = await contextoDeReporte(companyId, {})
  const [puedeResolver, clientes] = [await puedeFuncion('pagos', 'confirmar_pago'), (await requireSection('clientes')) !== null]
  const r = await conciliar(companyId, Number(dias))
  const f = { dinero: ctx.dinero, cuando: ctx.fechaHora }

  const ver = uno(sp, 'ver')
  if (ver) {
    // Una comprobación que ya cuadra deja de estar: lo normal después de resolver el último caso.
    const h = r.hallazgos.find((x) => x.clave === ver)
    if (!h) redirect(a())
    const caso = uno(sp, 'caso')
    return caso ? (
      <Caso h={h} id={caso} f={f} puedeResolver={puedeResolver} puedeVerClientes={clientes} volver={a({ ver })} />
    ) : (
      <Casos h={h} dias={Number(dias)} f={f} puedeResolver={puedeResolver} puedeVerClientes={clientes} aqui={(id) => a({ ver, caso: id })} volver={a()} />
    )
  }

  const conocidas = COMPROBACIONES.flatMap((c) => c.claves)
  const otras = r.hallazgos.filter((h) => !conocidas.includes(h.clave))
  const filas = [...COMPROBACIONES.map((c) => ({ ...c, mal: r.hallazgos.filter((h) => c.claves.includes(h.clave)) })), ...(otras.length ? [{ titulo: 'Otras comprobaciones', bien: '', claves: [], mal: otras }] : [])]
  const hayMal = filas.some((c) => c.mal.length > 0)
  const hayBien = filas.some((c) => c.mal.length === 0)
  const nada = (estado === 'cuadra' && !hayBien) || (estado === 'diferencia' && !hayMal)
  return (
    <div className="emp-pantalla">
      <Cabecera titulo="Conciliación" texto="Comprueba solo que cobros, membresías y canjes cuadren entre sí.">
        <Actualizar />
      </Cabecera>
      <Filtros ruta={RUTA} etiqueta="Qué periodo mirar" hay={dias !== '7'} guardar={{ estado: estado || undefined }}>
        <CampoOpciones nombre="dias" etiqueta="Mirar" valor={dias} opciones={VENTANAS} />
      </Filtros>
      <Tarjeta>
        <Opciones etiqueta="Qué comprobaciones ver" opciones={VISTAS.map(([clave, texto]) => ({ texto, href: a({ estado: clave || undefined }), activa: clave === estado }))} />
        {nada ? (
          <SinNada>{estado === 'cuadra' ? 'Todas tienen alguna diferencia.' : 'No hay ninguna diferencia.'}</SinNada>
        ) : (
          <ul>
            {filas.flatMap((c) =>
              c.mal.length
                ? estado === 'cuadra'
                  ? []
                  : c.mal.map((h) => (
                      <FilaDeLista
                        key={h.clave}
                        delante={<Avatar nombre={c.titulo} />}
                        titulo={c.titulo}
                        href={a({ ver: h.clave })}
                        detalle={`${h.titulo}: ${cuantos(h.cantidad)} ${h.cantidad === 1 ? 'caso' : 'casos'}`}
                        dato={h.monto === null ? undefined : ctx.dinero(h.monto)}
                        sello={{ texto: 'Diferencia', tono: h.severidad === 'ALTA' ? 'destructive' : 'warning' }}
                        acciones={
                          <Ir href={a({ ver: h.clave })} etiqueta={`Explicar y cerrar: ${h.titulo}`}>
                            Explicar y cerrar
                          </Ir>
                        }
                      />
                    ))
                : estado === 'diferencia'
                  ? []
                  : [<FilaDeLista key={c.titulo} delante={<Avatar nombre={c.titulo} />} titulo={c.titulo} detalle={c.bien} sello={{ texto: 'Cuadra', tono: 'success' }} />]
            )}
          </ul>
        )}
      </Tarjeta>
      {!puedeResolver && hayMal ? <p className="emp-mut">Puedes ver los casos, pero no resolver cobros: pídeselo a quien aprueba los pagos.</p> : null}
      <p className="emp-mut">Las entregas pendientes se revisan siempre completas, sin importar el periodo. Nada se corrige solo: cada caso lo cierra una persona y queda en la actividad con su nombre.</p>
    </div>
  )
}
