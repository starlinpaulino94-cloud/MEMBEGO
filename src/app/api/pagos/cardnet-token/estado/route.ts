import { createHash } from 'crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { getUser } from '@/lib/auth'
import {
  cardnetTokensConfigurado,
  probarSesionTokens,
  ambienteConfigurado,
  usarPurchase3ds,
  indicadorReto3ds,
} from '@/lib/payments/cardnet-tokens'
import { paymentLimiter, paymentSessionLimiter, getClientIdentifier } from '@/lib/rate-limit'
import { diagnosticarLlaveServicio } from '@/lib/supabase/llave-servicio'
import { FULL_ADMIN_ROLES } from '@/types'

export const dynamic = 'force-dynamic'

/**
 * La sonda de activación encadena varias llamadas a CardNET, cada una con su
 * límite de 20s. Sin esto la plataforma la corta a media secuencia.
 */
export const maxDuration = 60

/**
 * DIAGNÓSTICO (no cobra ni expone secretos): dice si ESTE deploy ve las llaves
 * de la pasarela de tarjeta. Devuelve solo booleanos de presencia — NUNCA el
 * valor de las llaves.
 *
 * Con `?probar=1` además intenta crear una sesión de captura contra el
 * proveedor y devuelve, por cada URL y cada formato de autenticación probados:
 * el status HTTP, la respuesta (sin sensibles), las cabeceras de quien contestó
 * y la IP desde la que salió la llamada. Es lo que hace falta para distinguir
 * «las llaves están mal» de «hay un filtro delante que no nos deja pasar», que
 * se parecen en el mensaje y no se parecen en nada en la solución.
 *
 * Con `?correo=1` envía un correo de PRUEBA al email del usuario logueado y
 * devuelve el resultado: la forma de verificar la configuración de Resend
 * (RESEND_API_KEY + EMAIL_FROM) sin tener que hacer un pago.
 *
 * Uso: entra logueado a /api/pagos/cardnet-token/estado?probar=1 (pasarela)
 * o ?correo=1 (email) en el mismo deploy que estás probando.
 */
/**
 * Huella corta de un secreto: permite compararlo entre dos sitios sin llegar
 * a mostrarlo. Con el largo y estos ocho caracteres alcanza para saber si dos
 * llaves son la misma; no alcanza para reconstruirla.
 */
function huellaCorta(valor: string | undefined): string | null {
  const v = valor?.trim()
  if (!v) return null
  return `${v.length} car · ${createHash('sha256').update(v).digest('hex').slice(0, 8)}`
}

export async function GET(req: NextRequest) {
  // ANTES ESTA RUTA NO TENÍA LÍMITE. Era la única de `/api/pagos/` sin
  // ninguno, y desde aquí se llama al proveedor en cuatro modos distintos.
  if (!(await paymentSessionLimiter(getClientIdentifier(req)))) {
    return NextResponse.json({ error: 'Demasiadas consultas. Espera un momento.' }, { status: 429 })
  }

  const user = await getUser()
  if (!user) {
    return NextResponse.json({ error: 'Inicia sesión para ver el estado.' }, { status: 401 })
  }

  /**
   * QUIÉN VE LA CONFIGURACIÓN DEL DESPLIEGUE.
   *
   * Antes: cualquiera con sesión, incluido un cliente cualquiera. Las llaves,
   * la huella de la privada, el ambiente y el estado del correo son
   * configuración del despliegue — no tienen nada que ver con la tarjeta de
   * quien pregunta, y no hay ningún motivo para enseñárselas.
   *
   * Se reutiliza `FULL_ADMIN_ROLES` en vez de escribir aquí una lista propia:
   * una taxonomía de roles paralela es exactamente lo que se queda sin
   * actualizar cuando aparece un rol nuevo.
   */
  const esAdminDespliegue = FULL_ADMIN_ROLES.includes(user.metadata.role)
  const esSuperadmin = user.metadata.role === 'SUPERADMIN'

  // Configuración para USO INTERNO de las sondas (resolver el CustomerId con
  // las llaves vigentes). No se devuelve tal cual: lo que sale al cliente es
  // `base`, que va redactado según el rol.
  const config = {
    configurado: cardnetTokensConfigurado(),
    publicKey: process.env.CARDNET_TOKENS_PUBLIC_KEY?.trim() ?? null,
  }

  const base = esAdminDespliegue ? {
    configurado: cardnetTokensConfigurado(),
    publicKeyPresente: Boolean(process.env.CARDNET_TOKENS_PUBLIC_KEY?.trim()),
    privateKeyPresente: Boolean(process.env.CARDNET_TOKENS_PRIVATE_KEY?.trim()),
    // La llave PÚBLICA se muestra entera a propósito: ya viaja al navegador
    // para abrir el iframe, así que no es un secreto. Enseñarla aquí permite
    // comprobar de un vistazo que es la PAREJA de la privada — CardNET entrega
    // juegos distintos (con y sin autenticación 3DS) y mezclarlos hace que la
    // ventana de captura muera con INTERNAL_SERVER_ERROR: el session_id lo
    // emite una cuenta y el iframe se abre con la llave de otra.
    publicKey: process.env.CARDNET_TOKENS_PUBLIC_KEY?.trim() ?? null,
    // De la privada, solo su huella: nunca el valor.
    privateKeyHuella: huellaCorta(process.env.CARDNET_TOKENS_PRIVATE_KEY),
    // El valor CRUDO de la variable y el ambiente al que se traduce, por
    // separado. Verlos juntos es lo que delata el error más caro de esta
    // integración: `production`, `Producción` o un espacio de más se leían
    // como pruebas en silencio, y unas llaves de producción contra la API de
    // laboratorio dan 401 en todo sin decir por qué.
    ambienteVariable: process.env.CARDNET_TOKENS_AMBIENTE ?? '(sin definir)',
    ambiente: ambienteConfigurado().ambiente,
    ambienteReconocido: ambienteConfigurado().reconocido,
    usar3ds: usarPurchase3ds(),
    challengeInd3ds: indicadorReto3ds(),
    vaultConfigurada: Boolean(process.env.CARDNET_VAULT_KEY?.trim()),
    /**
     * QUÉ PRODUCTO DE CARDNET ESTÁ CONFIGURADO — y cuál usa de verdad la
     * pantalla de pago.
     *
     * En el proyecto conviven DOS integraciones distintas de CardNET, con
     * credenciales que no se parecen y que no se sustituyen entre sí:
     *
     *   · TOKENIZACIÓN (`CARDNET_TOKENS_*`): un par de llaves pública/privada.
     *     La tarjeta se digita en la ventana hospedada de CardNET y nunca pasa
     *     por nuestro servidor. Es la que usa la pantalla de membresías.
     *   · MODELO DIRECTO 3DS (`CARDNET_MERCHANT_ID`, `CARDNET_TERMINAL_ID`,
     *     `CARDNET_INTEGRATOR_CODE`, `CARDNET_API_KEY`): comercio, terminal,
     *     integrador y una llave de API. Ahí el número de tarjeta SÍ pasa por
     *     nuestro servidor.
     *
     * Se enseñan las dos porque confundirlas es fácil y caro: si CardNET
     * entrega las credenciales del modelo directo y se ponen en Vercel, la
     * tokenización sigue rechazando con 401 y todo «parece» configurado. Este
     * bloque lo hace visible de un vistazo, sin enseñar ningún secreto.
     */
    productos: {
      tokenizacion: {
        laQueUsaLaPantallaDePago: true,
        completo: cardnetTokensConfigurado(),
      },
      modeloDirecto3ds: {
        laQueUsaLaPantallaDePago: false,
        completo: Boolean(
          process.env.CARDNET_MERCHANT_ID?.trim() &&
            process.env.CARDNET_TERMINAL_ID?.trim() &&
            process.env.CARDNET_INTEGRATOR_CODE?.trim() &&
            process.env.CARDNET_API_KEY?.trim()
        ),
        merchantIdPresente: Boolean(process.env.CARDNET_MERCHANT_ID?.trim()),
        terminalIdPresente: Boolean(process.env.CARDNET_TERMINAL_ID?.trim()),
        integratorCodePresente: Boolean(process.env.CARDNET_INTEGRATOR_CODE?.trim()),
        apiKeyPresente: Boolean(process.env.CARDNET_API_KEY?.trim()),
        ambiente: process.env.CARDNET_AMBIENTE ?? '(sin definir)',
      },
    },
    correo: {
      resendKeyPresente: Boolean(process.env.RESEND_API_KEY?.trim()),
      emailFromPresente: Boolean(process.env.EMAIL_FROM?.trim()),
    },
    // ¿La llave de servicio de Supabase es de servicio? Si no, toda la administración de usuarios (crear cuentas,
    // invitaciones, restablecer contraseñas, reparar sesiones) responde 403 y falla en silencio. Solo formato, rol y
    // motivo: nunca la llave.
    llaveServicioSupabase: diagnosticarLlaveServicio(
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      process.env.NEXT_PUBLIC_SUPABASE_URL
    ),
  } : {
    // Para quien no administra: solo si la pasarela está encendida. Es lo
    // único de aquí que le concierne, porque explica por qué su pantalla de
    // pago se comporta como se comporta.
    configurado: cardnetTokensConfigurado(),
  }

  /** Respuesta única para los modos que solo debe correr quien administra. */
  const soloAdmin = () =>
    NextResponse.json(
      {
        error:
          'Este diagnóstico toca la configuración del despliegue y solo lo puede ejecutar un administrador.',
      },
      { status: 403 }
    )

  if (req.nextUrl.searchParams.get('correo') === '1') {
    // Verifica la configuración de Resend del DESPLIEGUE. Que el correo salga
    // al propio buzón no lo vuelve inofensivo: es un emisor de correo a
    // demanda y un dato de configuración.
    if (!esAdminDespliegue) return soloAdmin()
    const { sendEmail } = await import('@/lib/email')
    const resultado = await sendEmail({
      to: user.email,
      subject: 'Prueba de correo — MembeGo',
      text: 'Si estás leyendo esto, el envío de correos de tu plataforma funciona correctamente.',
    })
    return NextResponse.json({ ...base, correoPrueba: { destinatario: user.email, ...resultado } })
  }
  // ?expediente=<correo del cliente>: EL CASO DE UN CLIENTE CONCRETO, para el
  // administrador de su empresa.
  //
  // POR QUÉ EXISTE. Las demás sondas miran el Customer de QUIEN PREGUNTA, y
  // quien pregunta cuando «el código no llega» es el administrador, no el
  // cliente: `?perfiles=1` le contesta `customerId: null` y lo manda a
  // registrar una tarjeta que no es la suya. Para ver la del cliente
  // afectado había que ir a la base a buscar el `cardnetCustomerId` a mano y
  // volver con `?customerId=` — que además es solo de superadmin.
  //
  // Esto junta en una respuesta lo que hace falta llevar al ticket con
  // CardNET: el Customer del cliente tal como lo devuelve el proveedor (con
  // los tokens enmascarados), cuál perfil espera código, y sus últimos
  // intentos de cobro con la respuesta cruda (PR001, CS012, un rechazo del
  // banco…). Es un GET puro: no crea Customer, no invalida ninguna ventana
  // abierta y no gasta intentos de activación.
  //
  // GUARDAS. Solo administra quien administra, y solo DENTRO de su empresa:
  // el cliente se busca con `conEmpresa` por el `companyId` de la sesión, así
  // que un correo de otra empresa simplemente no aparece.
  const correoExpediente = req.nextUrl.searchParams.get('expediente')?.trim().toLowerCase() || null
  if (correoExpediente && config.configurado) {
    if (!esAdminDespliegue) return soloAdmin()
    const companyId = user.metadata.companyId ?? null
    if (!companyId) {
      return NextResponse.json(
        { ...base, expediente: { error: 'Tu sesión no tiene una empresa activa.' } },
        { status: 400 }
      )
    }
    const { consultarClienteCardnet, consultarClienteDiagnostico } = await import(
      '@/lib/payments/cardnet-tokens'
    )
    const { leerCustomerIdDeCuenta, perfilPendienteDeActivar, sinSensibles } = await import(
      '@/lib/payments/cardnet-tokens-core'
    )
    const { conEmpresa } = await import('@/lib/tenant')

    const cliente = await conEmpresa(companyId, (tx) =>
      tx.cliente.findFirst({
        where: { companyId, email: { equals: correoExpediente, mode: 'insensitive' } },
        select: { id: true, email: true, nombre: true, cardnetCustomerId: true },
      })
    ).catch(() => null)
    if (!cliente) {
      return NextResponse.json({
        ...base,
        expediente: { correo: correoExpediente, error: 'No hay un cliente con ese correo en tu empresa.' },
      })
    }

    const intentos = await conEmpresa(companyId, (tx) =>
      tx.pagoIntento.findMany({
        where: { companyId, clienteId: cliente.id, proveedor: 'CARDNET' },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          estado: true,
          monto: true,
          motivoRechazo: true,
          autorizacion: true,
          respuesta: true,
          createdAt: true,
          activadoAt: true,
          membershipId: true,
          compraId: true,
        },
      })
    ).catch(() => [])

    const guardadoCrudo = cliente.cardnetCustomerId ?? null
    const customerId = leerCustomerIdDeCuenta(
      guardadoCrudo,
      config.publicKey ?? '',
      process.env.CARDNET_TOKENS_PRIVATE_KEY ?? ''
    )
    const consulta = customerId ? await consultarClienteCardnet(customerId) : null
    const crudo = customerId ? await consultarClienteDiagnostico(customerId) : null
    const pendiente = consulta ? perfilPendienteDeActivar(consulta.perfiles) : null

    return NextResponse.json({
      ...base,
      expediente: {
        cliente: { id: cliente.id, email: cliente.email, nombre: cliente.nombre },
        // Las dos lecturas del id guardado, porque son dos problemas distintos:
        // «no hay nada» y «hay, pero es de otro juego de llaves».
        customerIdGuardado: guardadoCrudo
          ? customerId
            ? 'presente y de la cuenta actual'
            : 'presente pero de OTRA cuenta de llaves (se ignora)'
          : 'ninguno',
        customerId,
        cardnet: consulta
          ? {
              emailDelCustomer: consulta.email,
              emailCoincide:
                (consulta.email ?? '').trim().toLowerCase() === cliente.email.trim().toLowerCase(),
              totalPerfiles: consulta.perfiles.length,
              perfiles: consulta.perfiles.map((p) => ({
                paymentProfileId: p.paymentProfileId,
                tieneToken: Boolean(p.token),
                habilitado: p.habilitado,
                marca: p.marca,
                ultimos4: p.ultimos4,
              })),
              // El que la pantalla del cliente está esperando activar: el
              // ÚLTIMO de la lista si está deshabilitado (mismo criterio que
              // la activación real). `null` = no hay nada pendiente.
              pendienteDeActivar: pendiente
                ? { paymentProfileId: pendiente.paymentProfileId, ultimos4: pendiente.ultimos4 }
                : null,
              // Tal cual lo devuelve el proveedor, con tokens enmascarados.
              // Es lo que hay que adjuntar al ticket.
              consultaCruda: crudo,
            }
          : null,
        intentos: intentos.map((i) => ({
          id: i.id,
          cuando: i.createdAt,
          estado: i.estado,
          monto: Number(i.monto),
          autorizacion: i.autorizacion,
          motivoRechazo: i.motivoRechazo,
          activadoAt: i.activadoAt,
          membershipId: i.membershipId,
          compraId: i.compraId,
          // Ya se guardó sin sensibles; se vuelve a pasar por el filtro por
          // si alguna fila vieja viene de antes de esa regla.
          respuesta:
            i.respuesta && typeof i.respuesta === 'object' && !Array.isArray(i.respuesta)
              ? sinSensibles(i.respuesta as Record<string, unknown>)
              : i.respuesta,
        })),
        comoLeerlo: {
          'perfiles[].habilitado=false y pendienteDeActivar': 'La tarjeta nació deshabilitada: CardNET espera el código de activación (producto CON autenticación). Si el cliente no ve el cargo de RD$1.00, la pregunta es para CardNET: ¿generaron la transacción de verificación de ese perfil?',
          'perfiles[].habilitado=true y los intentos traen PR001/CS012': 'El Purchase dice que el medio de pago no está activo aunque el perfil figure habilitado. Mandar consultaCruda + la respuesta del intento a CardNET.',
          'intentos con ResponseCode 05/51/54…': 'Rechazo del BANCO, no falta de activación. No hay código que esperar.',
        },
      },
    })
  }

  // ?perfiles=1: CONSULTA PURA del Customer del usuario y muestra QUÉ devuelve
  // el proveedor (forma real de PaymentProfiles, si el Email viene y cómo, y
  // qué logra extraer nuestro parser). Sin sensibles.
  //
  // ANTES esta sonda llamaba a `crearClienteCardnet`, que hace un POST
  // /Customer INCONDICIONAL. Dos consecuencias, las dos malas:
  //
  //   1. Cada llamada creaba un Customer NUEVO — que por definición no tiene
  //      tarjetas. La sonda respondía `perfiles: []` SIEMPRE, y esa respuesta
  //      no dice nada del cliente que sí registró su tarjeta. Justo la
  //      pregunta que la sonda existe para contestar.
  //   2. Cada POST emite una sesión nueva e INVALIDA la anterior: correr la
  //      sonda con la ventana de pago abierta la mata con
  //      INTERNAL_SERVER_ERROR (ver la nota histórica de `crearSesionCaptura`).
  //
  // Ahora resuelve el id con las MISMAS reglas del flujo real —el guardado en
  // `Cliente.cardnetCustomerId`, validado contra la cuenta de las llaves
  // vigentes— y solo hace GET. Si no hay id utilizable lo dice, en vez de
  // fabricar uno. `?customerId=` permite mirar otro a mano.
  if (req.nextUrl.searchParams.get('perfiles') === '1' && config.configurado) {
    const { consultarClienteCardnet, consultarClienteDiagnostico } = await import(
      '@/lib/payments/cardnet-tokens'
    )
    const { leerCustomerIdDeCuenta } = await import('@/lib/payments/cardnet-tokens-core')
    const { prisma } = await import('@/lib/prisma')

    const email = user.email || ''
    const clienteId = user.metadata.clienteId ?? null
    const fila = clienteId
      ? await prisma.cliente
          .findUnique({ where: { id: clienteId }, select: { cardnetCustomerId: true } })
          .catch(() => null)
      : null
    const guardadoCrudo = fila?.cardnetCustomerId ?? null
    const guardadoUtil = leerCustomerIdDeCuenta(
      guardadoCrudo,
      config.publicKey ?? '',
      process.env.CARDNET_TOKENS_PRIVATE_KEY ?? ''
    )
    /**
     * `?customerId=NNNN` LEÍA EL CUSTOMER DE CUALQUIERA.
     *
     * Cualquier usuario con sesión podía pasar un id ajeno y recibir el correo
     * del titular, sus perfiles de pago con marca y últimos 4, y la respuesta
     * cruda del proveedor. Eso es leer datos de otro cliente —de otra empresa,
     * incluso— desde una ruta de diagnóstico, y ninguna pantalla lo delataba.
     *
     * No se borra el parámetro, porque mirar un Customer a mano es justo lo
     * que hace útil esta sonda cuando algo se rompe: se restringe a
     * SUPERADMIN, que es quien opera la plataforma. Para el resto, la sonda
     * mira su propio Customer y nada más.
     */
    const pedido = esSuperadmin
      ? req.nextUrl.searchParams.get('customerId')?.trim() || null
      : null
    const customerId = pedido ?? guardadoUtil

    if (!customerId) {
      return NextResponse.json({
        ...base,
        perfiles: {
          customerId: null,
          // Se distingue el «no hay nada guardado» del «hay, pero es de otra
          // cuenta de llaves»: son dos problemas distintos y se arreglan
          // distinto. El segundo es lo que pasa al cambiar de juego de llaves.
          guardado: guardadoCrudo ? 'presente pero de OTRA cuenta de llaves' : 'ninguno',
          nota: esSuperadmin
            ? 'Este cliente no tiene un CustomerId utilizable con las llaves actuales. Registra la tarjeta en la ventana de captura, o pasa uno a mano con ?customerId=NNNN.'
            : 'Este cliente no tiene un CustomerId utilizable con las llaves actuales. Registra la tarjeta en la ventana de captura.',
        },
      })
    }

    const [consulta, crudo] = await Promise.all([
      consultarClienteCardnet(customerId),
      consultarClienteDiagnostico(customerId),
    ])
    return NextResponse.json({
      ...base,
      perfiles: {
        customerId,
        origen: pedido ? 'query' : 'guardado en el cliente',
        emailDelCustomer: consulta.email,
        emailCoincide: (consulta.email ?? '').trim().toLowerCase() === email.trim().toLowerCase(),
        totalExtraidos: consulta.perfiles.length,
        extraidos: consulta.perfiles.map((p) => ({
          paymentProfileId: p.paymentProfileId,
          tieneToken: Boolean(p.token),
          habilitado: p.habilitado,
          marca: p.marca,
          ultimos4: p.ultimos4,
        })),
        consultaCruda: crudo,
      },
    })
  }
  // ?sesion=1: REPITE los pasos de la ventana de pago y enseña cada uno con su
  // respuesta cruda. Sin esto, un fallo en la sesión sale como un 502 mudo y
  // solo queda adivinar cuál de los tres pasos se rompió.
  if (req.nextUrl.searchParams.get('sesion') === '1' && config.configurado) {
    // Este modo REGISTRA un Customer (POST /customer) cuando no hay id
    // utilizable, y ese POST invalida el UniqueID de una ventana de captura
    // abierta —lo advierte el propio archivo—. O sea que puede tumbarle el
    // pago a alguien. Es un diagnóstico de despliegue, no del cliente.
    if (!esAdminDespliegue) return soloAdmin()
    const { registrarClienteDiagnostico, consultarClienteCardnet, consultarClienteDiagnostico } =
      await import('@/lib/payments/cardnet-tokens')
    const { leerCustomerIdDeCuenta } = await import('@/lib/payments/cardnet-tokens-core')
    const { prisma } = await import('@/lib/prisma')

    const clienteId = user.metadata.clienteId ?? null
    const email = user.email || (clienteId ? `${clienteId}@membego.local` : '')
    const fila = clienteId
      ? await prisma.cliente
          .findUnique({ where: { id: clienteId }, select: { cardnetCustomerId: true } })
          .catch(() => null)
      : null

    const guardadoCrudo = fila?.cardnetCustomerId ?? null
    const guardadoUtil = leerCustomerIdDeCuenta(
      guardadoCrudo,
      config.publicKey ?? '',
      process.env.CARDNET_TOKENS_PRIVATE_KEY ?? ''
    )

    // Paso 1: registrar (solo si no hay id utilizable, igual que el flujo real).
    const registro = guardadoUtil ? [] : await registrarClienteDiagnostico(email)
    const customerId =
      guardadoUtil ??
      (() => {
        const ok = registro.find((r) => r.ok)
        const datos = (ok?.respuesta.Response ?? ok?.respuesta ?? {}) as Record<string, unknown>
        const v = datos.CustomerId ?? datos.customerId ?? ''
        return String(v).trim() || null
      })()

    // Paso 2: el GET del que salen CaptureURL y UniqueID (§4.1.2.2).
    const consulta = customerId ? await consultarClienteCardnet(customerId) : null
    const crudo = customerId ? await consultarClienteDiagnostico(customerId) : null

    return NextResponse.json({
      ...base,
      sesion: {
        rol: user.metadata.role,
        clienteId,
        emailUsado: email,
        guardadoEnBd: guardadoCrudo,
        guardadoUtilizable: guardadoUtil,
        paso1_registro: registro,
        customerIdResuelto: customerId,
        paso2_consulta: consulta
          ? {
              email: consulta.email,
              captureUrl: consulta.captureUrl,
              tieneUniqueId: Boolean(consulta.uniqueId),
              perfiles: consulta.perfiles.length,
            }
          : null,
        paso2_crudo: crudo,
      },
    })
  }

  // ?activar=1[&codigo=XXXXXX]: la sonda de la ACTIVACIÓN 3DS.
  //
  // El contrato ya está fijado por la documentación oficial (manual §7.5 +
  // Postman): el cuerpo es { Token, ActivationCode }. Esta sonda sigue siendo
  // útil para EJECUTARLO contra el ambiente de pruebas sin pasar por la
  // pantalla de pago: registra la tarjeta en la ventana de captura, entra aquí
  // y mira el expediente crudo de la activación.
  //
  //   · SIN código: solo consulta — enseña los perfiles del Customer con su
  //     estado (habilitado o pendiente). No gasta intentos.
  //   · CON código: ejecuta la activación REAL contra el último perfil
  //     pendiente y devuelve el cuerpo enviado + status + respuesta cruda,
  //     más la re-consulta (¿quedó Enabled?). OJO: un código incorrecto
  //     GASTA uno de los 3 intentos; al tercero CardNET borra la tarjeta.
  //
  // A propósito NO cobra después (a diferencia del flujo real, que activa y
  // cobra en un movimiento): aísla la pregunta del contrato de activación.
  if (req.nextUrl.searchParams.get('activar') === '1' && config.configurado) {
    // Solo lo que hace falta para MIRAR. Activar ya no se hace desde el GET,
    // así que ni `activarPerfilCardnet` ni `normalizarCodigoActivacion` pintan
    // nada aquí: viven en el POST.
    const { consultarClienteCardnet } = await import('@/lib/payments/cardnet-tokens')
    const { leerCustomerIdDeCuenta, perfilPendienteDeActivar } = await import(
      '@/lib/payments/cardnet-tokens-core'
    )
    const { prisma } = await import('@/lib/prisma')

    const clienteId = user.metadata.clienteId ?? null
    const fila = clienteId
      ? await prisma.cliente
          .findUnique({ where: { id: clienteId }, select: { cardnetCustomerId: true } })
          .catch(() => null)
      : null
    const customerId = leerCustomerIdDeCuenta(
      fila?.cardnetCustomerId ?? null,
      config.publicKey ?? '',
      process.env.CARDNET_TOKENS_PRIVATE_KEY ?? ''
    )
    if (!customerId) {
      return NextResponse.json({
        ...base,
        activacion: {
          error:
            'Tu cuenta aún no tiene Customer en CardNET: registra primero la tarjeta de prueba en la ventana de captura (pantalla de pago), y vuelve aquí.',
        },
      })
    }

    const consulta = await consultarClienteCardnet(customerId)
    const perfiles = consulta.perfiles.map((p) => ({
      paymentProfileId: p.paymentProfileId,
      marca: p.marca,
      ultimos4: p.ultimos4,
      habilitado: p.habilitado,
    }))
    const perfil = perfilPendienteDeActivar(consulta.perfiles)

    /**
     * EL GET SOLO MIRA. La ejecución se fue al POST de abajo, y no por
     * purismo:
     *
     *   · Un GET debe poder repetirse sin consecuencias. Este ejecutaba una
     *     activación real, y CardNET BORRA LA TARJETA al tercer código
     *     fallido. Una precarga del navegador, un enlace compartido o un
     *     simple volver-atrás en el historial bastaban para quemar intentos.
     *   · El código viajaba en la barra de direcciones: quedaba escrito en los
     *     registros de acceso, en el historial y en la cabecera `Referer`.
     *
     * En el POST el código va en el cuerpo y el límite es el de las rutas que
     * mueven dinero.
     */
    return NextResponse.json({
      ...base,
      activacion: {
        customerId,
        perfiles,
        pendienteDeActivar: perfil
          ? { paymentProfileId: perfil.paymentProfileId, ultimos4: perfil.ultimos4 }
          : null,
        nota: perfil
          ? 'Para EJECUTAR la activación: POST a esta misma ruta con {"activar":true,"codigo":"XXXXXX"} en el cuerpo. Ya no se hace por GET (ver el comentario en el código). Un código incorrecto gasta 1 de los 3 intentos.'
          : 'No hay perfil pendiente de activar: registra la tarjeta de prueba en la ventana de captura primero.',
      },
    })
  }

  if (req.nextUrl.searchParams.get('probar') !== '1' || !config.configurado) {
    /**
     * EL DIAGNÓSTICO DICE QUÉ MÁS PUEDE HACER.
     *
     * Sin esto, abrir esta ruta devuelve cuatro booleanos y ninguna pista de
     * que existen otros cuatro modos detrás de un parámetro. Pasó de verdad
     * mientras se depuraba un 401 de producción: se pidió el modo `?probar=1`
     * —el único que trae las cabeceras de quien contestó y la IP de salida— y
     * volvió esta misma respuesta, porque el parámetro se había quedado por el
     * camino. No hay forma de distinguir «lo corriste sin el modo» de «el modo
     * no devolvió nada» mirando el resultado, y esa duda costó una vuelta
     * entera.
     *
     * Solo se enseña a quien administra: para un cliente esto es ruido y una
     * lista de sondas que no le tocan.
     */
    return NextResponse.json(
      esAdminDespliegue
        ? {
            ...base,
            comoDiagnosticar: {
              nota: 'Añade uno de estos parámetros a esta misma URL.',
              '?probar=1':
                'Llama al proveedor con cada URL y cada formato de autenticación, y devuelve el estado, las cabeceras de quien contestó y la IP desde la que salimos. Es el que distingue «las llaves están mal» de «hay un filtro que no nos deja pasar».',
              '?sesion=1':
                'Repite paso por paso lo que hace la ventana de pago y enseña la respuesta cruda del proveedor en cada uno.',
              '?perfiles=1': 'Consulta las tarjetas registradas del usuario actual.',
              '?expediente=correo@cliente.com':
                'El caso de UN cliente de tu empresa: su Customer en CardNET (perfiles, cuál espera código, respuesta cruda) y sus últimos intentos de cobro con la respuesta del proveedor. Es lo que se lleva al ticket cuando «el código no llega».',
              '?correo=1': 'Envía un correo de prueba al buzón del usuario actual.',
            },
          }
        : base
    )
  }
  // Crea una sesión de captura real contra el proveedor: mismo riesgo que
  // `?sesion=1` sobre una ventana de pago abierta.
  if (!esAdminDespliegue) return soloAdmin()
  const [prueba, ipDeSalida] = await Promise.all([probarSesionTokens(), ipDeSalidaDelServidor()])
  return NextResponse.json({ ...base, ipDeSalida, prueba })
}

/**
 * LA IP DESDE LA QUE SALEN NUESTRAS LLAMADAS AL PROVEEDOR.
 *
 * Es la primera pregunta que hace una pasarela de pago cuando su producción
 * responde «Acceso denegado» y las llaves son correctas: las autorizaciones de
 * producción suelen ir por lista de IP, y esa lista se llena con la IP que ve
 * el proveedor — no con la del navegador de quien administra. Sin este dato,
 * la conversación es «no sé desde dónde llamamos», y eso son días.
 *
 * Es una llamada a un servicio externo, así que conviene decir exactamente qué
 * hace: pide a un eco público que devuelva la IP de origen. NO manda nada
 * nuestro — ni llaves, ni datos de cliente, ni el nombre del despliegue. Solo
 * corre bajo `?probar=1`, que ya es de administrador, y si falla no rompe nada:
 * devuelve null y el resto del diagnóstico sigue.
 *
 * OJO al interpretarla: en un despliegue sin IP fija esta IP puede cambiar
 * entre invocaciones. Si el proveedor exige lista blanca, hace falta salida
 * fija, y eso es una decisión de infraestructura, no de este código.
 */
async function ipDeSalidaDelServidor(): Promise<string | null> {
  try {
    const r = await fetch('https://api.ipify.org?format=json', {
      signal: AbortSignal.timeout(5_000),
      cache: 'no-store',
    })
    if (!r.ok) return null
    const j = (await r.json()) as { ip?: unknown }
    return typeof j.ip === 'string' ? j.ip : null
  } catch {
    return null
  }
}

/**
 * EJECUTA la activación de diagnóstico. Cuerpo: `{ activar: true, codigo }`.
 *
 * Es el mismo expediente crudo que antes daba `?activar=1&codigo=`, con las
 * tres diferencias que lo hacen seguro: es un POST (no lo dispara una
 * precarga), el código va en el cuerpo (no queda en registros ni historial) y
 * pasa por `paymentLimiter`, el presupuesto estrecho de las rutas que mueven
 * dinero — que es exactamente la categoría de algo que puede borrar una
 * tarjeta al tercer fallo.
 *
 * Sigue sin cobrar después, a propósito: aísla la pregunta del contrato de
 * activación del flujo real, que activa y cobra en un movimiento.
 */
export async function POST(req: NextRequest) {
  if (!(await paymentLimiter(getClientIdentifier(req)))) {
    return NextResponse.json({ error: 'Demasiados intentos. Espera un momento.' }, { status: 429 })
  }

  const user = await getUser()
  if (!user) {
    return NextResponse.json({ error: 'Inicia sesión.' }, { status: 401 })
  }

  let cuerpo: Record<string, unknown>
  try {
    cuerpo = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Solicitud ilegible.' }, { status: 400 })
  }
  if (cuerpo.activar !== true) {
    return NextResponse.json(
      { error: 'Cuerpo esperado: {"activar":true,"codigo":"XXXXXX"}.' },
      { status: 400 }
    )
  }
  if (!cardnetTokensConfigurado()) {
    return NextResponse.json({ error: 'La pasarela no está configurada en este despliegue.' }, { status: 400 })
  }

  const { consultarClienteCardnet, consultarClienteDiagnostico, activarPerfilCardnet } =
    await import('@/lib/payments/cardnet-tokens')
  const { normalizarCodigoActivacion, leerCustomerIdDeCuenta, perfilPendienteDeActivar } =
    await import('@/lib/payments/cardnet-tokens-core')
  const { prisma } = await import('@/lib/prisma')

  const codigo = normalizarCodigoActivacion(
    typeof cuerpo.codigo === 'string' ? cuerpo.codigo : ''
  )
  if (!codigo) {
    // Se comprueba ANTES de gastar un intento contra el proveedor.
    return NextResponse.json(
      { error: 'El código debe quedar en 6 caracteres alfanuméricos tras normalizar.' },
      { status: 400 }
    )
  }

  const clienteId = user.metadata.clienteId ?? null
  const fila = clienteId
    ? await prisma.cliente
        .findUnique({ where: { id: clienteId }, select: { cardnetCustomerId: true } })
        .catch(() => null)
    : null
  // El CustomerId NUNCA sale del cuerpo: solo de la cuenta de quien llama.
  const customerId = leerCustomerIdDeCuenta(
    fila?.cardnetCustomerId ?? null,
    process.env.CARDNET_TOKENS_PUBLIC_KEY?.trim() ?? '',
    process.env.CARDNET_TOKENS_PRIVATE_KEY ?? ''
  )
  if (!customerId) {
    return NextResponse.json({
      activacion: {
        error:
          'Tu cuenta aún no tiene Customer en CardNET: registra primero la tarjeta en la ventana de captura.',
      },
    })
  }

  const consulta = await consultarClienteCardnet(customerId)
  const perfiles = consulta.perfiles.map((p) => ({
    paymentProfileId: p.paymentProfileId,
    marca: p.marca,
    ultimos4: p.ultimos4,
    habilitado: p.habilitado,
  }))
  const perfil = perfilPendienteDeActivar(consulta.perfiles)
  if (!perfil) {
    return NextResponse.json({
      activacion: {
        customerId,
        perfiles,
        error: 'No hay perfil pendiente de activar (¿ya se activó, o la tarjeta se borró?).',
      },
    })
  }
  if (!perfil.token) {
    return NextResponse.json({
      activacion: {
        customerId,
        perfiles,
        error:
          'El perfil pendiente no trae Token, y el servicio lo exige para activar (§7.5). Registra la tarjeta de nuevo.',
      },
    })
  }

  const resultado = await activarPerfilCardnet({ customerId, token: perfil.token, codigo })
  // La prueba de fuego no es el status, es si el perfil quedó habilitado (o si
  // desapareció — tercer intento fallido).
  const despues = await consultarClienteCardnet(customerId)
  const despuesCrudo = await consultarClienteDiagnostico(customerId)

  return NextResponse.json({
    activacion: {
      customerId,
      perfilProbado: { paymentProfileId: perfil.paymentProfileId, ultimos4: perfil.ultimos4 },
      // El cuerpo enviado se describe SIN el código: repetirlo aquí lo
      // devolvería a un registro, que es justo lo que se vino a evitar.
      cuerpoEnviado: { Token: perfil.token, ActivationCode: '(6 caracteres, no se registra)' },
      respuestaActivate: { ok: resultado.ok, status: resultado.status, crudo: resultado.crudo },
      perfilesDespues: despues.perfiles.map((p) => ({
        paymentProfileId: p.paymentProfileId,
        ultimos4: p.ultimos4,
        habilitado: p.habilitado,
      })),
      consultaDespuesCruda: despuesCrudo,
    },
  })
}
