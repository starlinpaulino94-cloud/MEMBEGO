import { conEmpresa, sinEmpresa } from '@/lib/tenant'
import { activarCompraPromocion } from '@/modules/pagos/activacionCompra'
import { registrarTransicionCompra } from '@/modules/promociones/compra'
import { crearNotificacion } from '@/modules/notificaciones/service'
import { rutaPublicaPromo } from '@/modules/promociones/slug'
import {
  VISIBILIDAD_DESBLOQUEO,
  esVencidaSinUsar,
  DIAS_MIRADA_VENCIMIENTO,
  decidirEntregaRetomada,
  eventoCoincide,
  limiteProcesandoAtascado,
  programarPara,
  vencimientoDesbloqueo,
} from './reglas'

/**
 * MOTOR DE REGLAS DE DESBLOQUEO.
 *
 * Se llama DESPUÉS de que un canje o una activación ya quedó confirmada, y
 * JAMÁS lanza: una regla mal configurada, una promoción destino agotada o un
 * fallo de base de datos no pueden deshacer algo ya cobrado (misma regla de
 * oro que `campanas/cadena.ts`).
 *
 * UNA VEZ POR CLIENTE: la fila `DesbloqueoCliente` tiene `@@unique([reglaId,
 * clienteId])`. Es el candado y también lo que acota los ciclos (A→B, B→A):
 * cada regla dispara a lo más una vez por cliente, así que la recursión por
 * activaciones encadenadas termina sola.
 */

export interface ResultadoDisparo {
  /** Desbloqueos entregados ahora mismo. */
  entregados: { reglaNombre: string; titulo: string; compraId: string }[]
  /** Desbloqueos que quedaron esperando su retraso. */
  programados: number
  errores: string[]
}

const VACIO = (): ResultadoDisparo => ({ entregados: [], programados: 0, errores: [] })

/** ¿Es el error de «ya existe» de Prisma (candado de una vez por cliente)? */
function esDuplicado(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2002'
}

type ReglaFila = {
  id: string
  nombre: string
  retrasoDias: number
  cupoMaximo: number | null
}

/**
 * Registra el desbloqueo de un cliente (candado «una vez por cliente» y tope
 * de la regla) y lo resuelve en el acto, o lo deja programado si la regla
 * tiene espera. Nunca lanza: anota el resultado en `res`.
 */
async function aplicarRegla(
  regla: ReglaFila,
  ctx: { companyId: string; clienteId: string; compraId: string },
  res: ResultadoDisparo
): Promise<void> {
  try {
    const { companyId, clienteId, compraId } = ctx
    const programadoPara = programarPara(new Date(), regla.retrasoDias)

    const creado = await conEmpresa(companyId, async (tx) => {
      if (regla.cupoMaximo !== null) {
        const usadosCupo = await tx.desbloqueoCliente.count({
          where: { reglaId: regla.id, estado: { not: 'ERROR' } },
        })
        if (usadosCupo >= regla.cupoMaximo) return null
      }
      return tx.desbloqueoCliente.create({
        data: {
          companyId,
          reglaId: regla.id,
          clienteId,
          estado: 'PENDIENTE',
          compraOrigenId: compraId,
          programadoPara,
        },
        select: { id: true },
      })
    })
    if (!creado) return

    if (regla.retrasoDias > 0) {
      res.programados += 1
      return
    }
    const r = await resolverDesbloqueo(creado.id)
    if (r.ok) res.entregados.push({ reglaNombre: regla.nombre, titulo: r.titulo, compraId: r.compraId })
    else res.errores.push(r.error)
  } catch (e) {
    // P2002 = el cliente ya tenía este desbloqueo: no es un error.
    if (!esDuplicado(e)) {
      console.error('[desbloqueos] regla', regla.id, e)
      res.errores.push('No se pudo evaluar una regla.')
    }
  }
}

/**
 * Evalúa las reglas activas que tienen como origen la promoción de esta compra
 * y resuelve (o programa) las que corresponden al evento.
 */
export async function dispararReglas(
  momento: 'ADQUISICION' | 'CANJE',
  compraId: string
): Promise<ResultadoDisparo> {
  const res = VACIO()
  try {
    const compra = await sinEmpresa(
      'desbloqueos: compra por id para evaluar reglas (la empresa se deriva de la compra)',
      (tx) =>
        tx.productoCompra.findUnique({
          where: { id: compraId },
          select: {
            id: true,
            companyId: true,
            clienteId: true,
            promocionId: true,
            usosIncluidos: true,
            usosRestantes: true,
          },
        })
    )
    if (!compra?.promocionId) return res
    const { companyId, clienteId, promocionId } = compra

    const reglas = await conEmpresa(companyId, (tx) =>
      tx.reglaDesbloqueo.findMany({
        where: { companyId, origenPromocionId: promocionId, activo: true },
        orderBy: { createdAt: 'asc' },
      })
    )
    if (reglas.length === 0) return res

    // Un canje puede cumplir varios eventos a la vez (el primero Y el último
    // de una promoción de un solo uso): cada regla se evalúa por separado
    // contra la misma situación.
    const usados = compra.usosIncluidos - compra.usosRestantes
    const situacion = { usados, restantes: compra.usosRestantes }

    for (const regla of reglas) {
      const coincide =
        momento === 'ADQUISICION' ? regla.evento === 'ADQUIERE' : eventoCoincide(regla, situacion)
      if (!coincide) continue
      await aplicarRegla(regla, { companyId, clienteId, compraId: compra.id }, res)
    }
  } catch (e) {
    console.error('[desbloqueos] disparar', e)
    res.errores.push('No se pudieron evaluar las reglas de desbloqueo.')
  }
  return res
}

/**
 * Resuelve un desbloqueo pendiente: ejecuta la acción de su regla. Lo llama el
 * disparo (sin retraso) y el cron (con retraso). Idempotente: solo actúa sobre
 * filas PENDIENTE, y las reclama de forma atómica antes de entregar.
 *
 * NADA SE PIERDE A MITAD. Tres salidas, y ninguna deja la fila colgada:
 *  · Regla en pausa → la fila sigue PENDIENTE y espera a que se reanude
 *    (pausar un día no le quita el beneficio a quien le tocaba ese día).
 *  · Fallo inesperado → la fila vuelve a PENDIENTE y el cron la reintenta.
 *  · Si el proceso muere sin llegar a soltarla, el cron la rescata (ver
 *    `procesarDesbloqueosPendientes`).
 * El reintento no regala dos veces: la compra entregada se anota en la fila en
 * la misma transacción que la crea, y al retomar se reutiliza.
 */
export async function resolverDesbloqueo(
  desbloqueoId: string
): Promise<{ ok: true; titulo: string; compraId: string } | { ok: false; error: string }> {
  const fila = await sinEmpresa(
    'desbloqueos: desbloqueo por id (la empresa se deriva de la fila)',
    (tx) =>
      tx.desbloqueoCliente.findUnique({
        where: { id: desbloqueoId },
        include: {
          regla: { include: { destinoPromocion: true } },
          cliente: { select: { supabaseId: true } },
        },
      })
  )
  if (!fila) return { ok: false, error: 'Desbloqueo no encontrado.' }
  const { companyId, regla } = fila

  // En pausa NO se reclama ni se marca error: ERROR es definitivo y quema el
  // «una vez por cliente». La fila se queda PENDIENTE hasta que se reanude.
  if (!regla.activo) {
    return { ok: false, error: 'La regla está en pausa: el desbloqueo espera a que se reanude.' }
  }

  // Reclamo atómico: dos cron/disparos simultáneos no entregan dos veces.
  const reclamo = await conEmpresa(companyId, (tx) =>
    tx.desbloqueoCliente.updateMany({
      where: { id: fila.id, estado: 'PENDIENTE' },
      data: { estado: 'PROCESANDO' },
    })
  )
  if (reclamo.count === 0) return { ok: false, error: 'El desbloqueo ya se resolvió.' }

  const marcarError = async (msg: string) => {
    await conEmpresa(companyId, (tx) =>
      tx.desbloqueoCliente.update({
        where: { id: fila.id },
        data: { estado: 'ERROR', error: msg.slice(0, 300), resueltoAt: new Date() },
      })
    ).catch(() => null)
    return { ok: false as const, error: msg }
  }

  // Un fallo inesperado (base de datos, red) NO es culpa de la regla ni del
  // cliente: se suelta la fila para que el cron la reintente, en vez de dejarla
  // en PROCESANDO para siempre.
  const soltar = async (e: unknown) => {
    console.error('[desbloqueos] resolver', fila.id, e)
    await conEmpresa(companyId, (tx) =>
      tx.desbloqueoCliente.updateMany({
        where: { id: fila.id, estado: 'PROCESANDO' },
        data: { estado: 'PENDIENTE', error: 'Se interrumpió a mitad; se reintentará.' },
      })
    ).catch(() => null)
    return { ok: false as const, error: 'No se pudo completar el desbloqueo; se reintentará.' }
  }

  const destino = regla.destinoPromocion
  let compraId: string
  try {
    if (!destino.activo || destino.archivada) {
      return await marcarError('La promoción que se iba a desbloquear ya no está disponible.')
    }
    if (regla.accion === 'HABILITAR') return await habilitarPromocion(fila, regla, destino, marcarError)
    if (regla.accion !== 'ENTREGAR') return await marcarError('Esta acción todavía no está disponible.')

    // ENTREGAR: compra a costo 0, activa de inmediato con su QR.
    const ahora = new Date()

    // ¿Es un reintento? Si la fila ya apunta a una compra, se retoma ESA.
    let previa: { id: string; estado: string } | null = null
    if (fila.compraDestinoId) {
      const idPrevio = fila.compraDestinoId
      previa = await conEmpresa(companyId, (tx) =>
        tx.productoCompra.findUnique({ where: { id: idPrevio }, select: { id: true, estado: true } })
      )
    }
    const paso = decidirEntregaRetomada(previa?.estado ?? null)
    if (paso === 'FALLAR') return await marcarError('La compra entregada quedó cancelada.')

    if (previa && paso !== 'CREAR') {
      compraId = previa.id
    } else {
      const creada = await conEmpresa(companyId, async (tx) => {
        const nueva = await tx.productoCompra.create({
          data: {
            tipo: 'PROMOCION',
            estado: 'SOLICITADA',
            companyId,
            clienteId: fila.clienteId,
            promocionId: destino.id,
            precioCongelado: 0,
            usosIncluidos: destino.usosPorCompra,
          },
          select: { id: true },
        })
        await registrarTransicionCompra(tx, {
          compraId: nueva.id,
          desde: null,
          hacia: 'SOLICITADA',
          motivo: `Regla de desbloqueo · ${regla.nombre}`,
          userId: null,
        })
        // En la MISMA transacción: si el proceso muere después, el reintento
        // encuentra esta compra y no crea otra.
        await tx.desbloqueoCliente.update({
          where: { id: fila.id },
          data: { compraDestinoId: nueva.id },
        })
        return nueva
      })
      compraId = creada.id
    }

    if (paso !== 'CERRAR') {
      const activada = await activarCompraPromocion(compraId, null, { ipAddress: null, userAgent: null }, {
        motivo: `Regla de desbloqueo: ${regla.nombre}`,
      })
      if (!activada.ok) {
        // La compra no se entregó: se cancela para que no quede una SOLICITADA
        // a precio 0 que le impida al cliente comprar la promoción por su cuenta.
        const sinEntregar = compraId
        await conEmpresa(companyId, async (tx) => {
          const upd = await tx.productoCompra.updateMany({
            where: { id: sinEntregar, estado: 'SOLICITADA' },
            data: { estado: 'CANCELADA' },
          })
          if (upd.count > 0) {
            await registrarTransicionCompra(tx, {
              compraId: sinEntregar,
              desde: 'SOLICITADA',
              hacia: 'CANCELADA',
              motivo: `Regla de desbloqueo · no se pudo entregar: ${activada.error}`.slice(0, 300),
              userId: null,
            })
          }
        }).catch((e) => console.error('[desbloqueos] cancelar compra sin entregar', e))
        return await marcarError(activada.error)
      }
    }

    // El plazo de la regla manda sobre la vigencia propia de la promoción. A
    // una compra que el cliente ya usó o dejó vencer no se le mueve la fecha.
    const entregada = compraId
    const yaTerminada = previa?.estado === 'CONSUMIDA' || previa?.estado === 'EXPIRADA'
    const venceAt = vencimientoDesbloqueo(ahora, regla.plazoDias)
    if (venceAt && !yaTerminada) {
      await conEmpresa(companyId, (tx) =>
        tx.productoCompra.update({ where: { id: entregada }, data: { fechaVencimiento: venceAt } })
      ).catch((e) => console.error('[desbloqueos] plazo', e))
    }

    await conEmpresa(companyId, (tx) =>
      tx.desbloqueoCliente.update({
        where: { id: fila.id },
        data: { estado: 'ENTREGADO', compraDestinoId: entregada, resueltoAt: new Date(), venceAt, error: null },
      })
    )
  } catch (e) {
    return soltar(e)
  }
  const compra = { id: compraId }

  // Aviso al cliente (fuera de todo: si falla, el desbloqueo ya ocurrió).
  const supabaseId = fila.cliente.supabaseId
  const user = await sinEmpresa(
    'desbloqueos: usuario del cliente para avisarle del desbloqueo',
    (tx) => tx.user.findUnique({ where: { supabaseId }, select: { id: true } })
  ).catch(() => null)
  if (user) {
    await crearNotificacion({
      userId: user.id,
      tipo: 'PROMOCION_NUEVA',
      titulo: 'Desbloqueaste un beneficio',
      mensaje: `Ya tienes «${destino.titulo}» disponible${
        regla.plazoDias ? ` por ${regla.plazoDias} días` : ''
      }. Muestra tu QR para usarla.`,
      href: `/cliente/mis-promociones/${compra.id}`,
    }).catch((e) => console.error('[desbloqueos] aviso', e))
  }

  return { ok: true, titulo: destino.titulo, compraId: compra.id }
}

/**
 * HABILITAR: el cliente no recibe la promoción, recibe el DERECHO a adquirirla
 * (a su precio o a uno especial) durante un plazo. Nada se cobra ni se crea
 * aquí: la compra la hace él, por el flujo normal, y ahí se comprueba el
 * desbloqueo en el servidor (`desbloqueos/acceso.ts`).
 */
async function habilitarPromocion(
  fila: {
    id: string
    companyId: string
    clienteId: string
    cliente: { supabaseId: string }
  },
  regla: { nombre: string; plazoDias: number | null },
  destino: { id: string; titulo: string; slug: string | null; visibilidad: string },
  marcarError: (msg: string) => Promise<{ ok: false; error: string }>
): Promise<{ ok: true; titulo: string; compraId: string } | { ok: false; error: string }> {
  if (destino.visibilidad !== VISIBILIDAD_DESBLOQUEO) {
    // Si la promoción volvió a ser pública, «habilitarla» no abre nada y el
    // cliente recibiría un aviso engañoso: mejor dejarlo registrado.
    return marcarError('La promoción ya no es «solo por desbloqueo».')
  }
  const ahora = new Date()
  const venceAt = vencimientoDesbloqueo(ahora, regla.plazoDias)
  await conEmpresa(fila.companyId, (tx) =>
    tx.desbloqueoCliente.update({
      where: { id: fila.id },
      data: { estado: 'HABILITADO', resueltoAt: ahora, venceAt, error: null },
    })
  )

  const supabaseId = fila.cliente.supabaseId
  const user = await sinEmpresa(
    'desbloqueos: usuario del cliente para avisarle del desbloqueo',
    (tx) => tx.user.findUnique({ where: { supabaseId }, select: { id: true } })
  ).catch(() => null)
  if (user) {
    await crearNotificacion({
      userId: user.id,
      tipo: 'PROMOCION_NUEVA',
      titulo: 'Desbloqueaste una promoción',
      mensaje: `Ya puedes adquirir «${destino.titulo}»${
        regla.plazoDias ? ` durante los próximos ${regla.plazoDias} días` : ''
      }.`,
      href: rutaPublicaPromo(destino),
    }).catch((e) => console.error('[desbloqueos] aviso', e))
  }
  return { ok: true, titulo: destino.titulo, compraId: '' }
}

/**
 * Barrido de «deja vencer sin usar»: para cada regla activa con ese evento,
 * busca las compras de la promoción de origen que vencieron sin un solo canje.
 *
 * DOS LÍMITES, a propósito:
 *  · Solo cuenta lo vencido DESPUÉS de crear la regla. Sin esto, crear una
 *    regla hoy regalaría a todos los que dejaron vencer algo hace un año.
 *  · Y como mucho `DIAS_MIRADA_VENCIMIENTO` días atrás, para que el cron no
 *    recorra historia vieja ni dispare un desbloqueo por algo que el cliente
 *    ya olvidó.
 * Excluye de entrada a quien ya tiene su desbloqueo de esa regla.
 */
export async function detectarVencimientosSinUsar(limitePorRegla = 100): Promise<{
  reglas: number
  desbloqueados: number
  programados: number
  errores: number
}> {
  const salida = { reglas: 0, desbloqueados: 0, programados: 0, errores: 0 }
  try {
    const reglas = await sinEmpresa(
      'desbloqueos: reglas de vencimiento sin uso de todas las empresas (cron cross-tenant)',
      (tx) => tx.reglaDesbloqueo.findMany({ where: { evento: 'VENCE_SIN_USAR', activo: true } })
    )
    const ahora = new Date()
    const piso = new Date(ahora.getTime() - DIAS_MIRADA_VENCIMIENTO * 24 * 60 * 60 * 1000)

    for (const regla of reglas) {
      salida.reglas += 1
      const desde = regla.createdAt > piso ? regla.createdAt : piso
      const candidatas = await conEmpresa(regla.companyId, (tx) =>
        tx.productoCompra.findMany({
          where: {
            companyId: regla.companyId,
            promocionId: regla.origenPromocionId,
            estado: { in: ['ACTIVA', 'EXPIRADA'] },
            fechaVencimiento: { gte: desde, lt: ahora },
            cliente: { desbloqueos: { none: { reglaId: regla.id } } },
          },
          select: {
            id: true,
            estado: true,
            clienteId: true,
            fechaVencimiento: true,
            usosIncluidos: true,
            usosRestantes: true,
          },
          orderBy: { fechaVencimiento: 'asc' },
          take: limitePorRegla,
        })
      )
      for (const c of candidatas) {
        if (!esVencidaSinUsar(c, ahora)) continue
        const res = VACIO()
        await aplicarRegla(regla, { companyId: regla.companyId, clienteId: c.clienteId, compraId: c.id }, res)
        salida.desbloqueados += res.entregados.length
        salida.programados += res.programados
        salida.errores += res.errores.length
      }
    }
  } catch (e) {
    console.error('[desbloqueos] vencimientos sin usar', e)
    salida.errores += 1
  }
  return salida
}

/**
 * Cron: resuelve los desbloqueos cuyo retraso ya se cumplió. Acotado por
 * llamada para no pasarse del tiempo de la función; lo que quede lo toma la
 * siguiente ejecución.
 */
export async function procesarDesbloqueosPendientes(limite = 200): Promise<{
  revisados: number
  entregados: number
  errores: number
}> {
  // Rescate: un PROCESANDO que nadie tocó en un buen rato se cayó a mitad (la
  // función se quedó sin tiempo, la base se cortó). Vuelve a la cola; el
  // reintento reutiliza la compra si ya se había creado.
  await sinEmpresa(
    'desbloqueos: devolver a la cola los que se cayeron a mitad (cron cross-tenant)',
    (tx) =>
      tx.desbloqueoCliente.updateMany({
        where: { estado: 'PROCESANDO', updatedAt: { lt: limiteProcesandoAtascado(new Date()) } },
        data: { estado: 'PENDIENTE' },
      })
  ).catch((e) => console.error('[desbloqueos] rescate', e))

  const pendientes = await sinEmpresa(
    'desbloqueos: cola global de desbloqueos con retraso cumplido (cron cross-tenant)',
    (tx) =>
      tx.desbloqueoCliente.findMany({
        // Los de reglas en pausa se saltan: siguen PENDIENTE y no gastan el
        // tope de esta pasada. Al reanudar la regla, entran solos.
        where: { estado: 'PENDIENTE', programadoPara: { lte: new Date() }, regla: { activo: true } },
        orderBy: { programadoPara: 'asc' },
        take: limite,
        select: { id: true },
      })
  )
  // Los habilitados cuyo plazo terminó pasan a VENCIDO (la compra ya los
  // rechaza por fecha; esto mantiene el embudo del admin honesto).
  await sinEmpresa(
    'desbloqueos: vencer habilitados fuera de plazo (cron cross-tenant)',
    (tx) =>
      tx.desbloqueoCliente.updateMany({
        where: { estado: 'HABILITADO', venceAt: { lt: new Date() } },
        data: { estado: 'VENCIDO' },
      })
  ).catch((e) => console.error('[desbloqueos] vencer', e))

  let entregados = 0
  let errores = 0
  for (const p of pendientes) {
    const r = await resolverDesbloqueo(p.id).catch(() => ({ ok: false as const, error: 'excepción' }))
    if (r.ok) entregados += 1
    else errores += 1
  }
  return { revisados: pendientes.length, entregados, errores }
}
