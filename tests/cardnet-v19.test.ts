import './support/sin-server-only'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  apiCandidatos,
  extraerPerfiles,
  exigeActivacionPrimero,
  interpretarCompraToken,
  interpretarDevoluciones,
  MENSAJE_ACTIVACION_PENDIENTE,
  sinSensibles,
  tienePasoCheckout,
  urlsTokens,
} from '../src/lib/payments/cardnet-tokens-core'
import { extraerIntencionGuardado3DS, firmarEstado3DS, verificarEstado3DS } from '../src/modules/pagos/cardnet3dsToken'
import {
  esUrlRecursoCardnetValida,
  normalizarResourceType,
  validarAutorizacionWebhook,
} from '../src/modules/pagos/cardnetWebhook'
import { indicadorReto3ds, usarPurchase3ds } from '../src/lib/payments/cardnet-tokens'

test('v1.9 §3.2 / §14.1: pruebas apunta a labservicios.cardnet.com.do', () => {
  assert.equal(urlsTokens('pruebas').api, 'https://labservicios.cardnet.com.do/servicios/tokens/v1/api')
  assert.deepEqual(apiCandidatos('pruebas'), ['https://labservicios.cardnet.com.do/servicios/tokens/v1/api'])
  assert.deepEqual(apiCandidatos('produccion'), ['https://servicios.cardnet.com.do/servicios/tokens/v1/api'])
})

test('v1.9 §7.2 / §11.7: interpreta ApprovalCode, PurchaseId, TransactionID y ThreeDS', () => {
  const res = interpretarCompraToken({
    Response: {
      PurchaseId: 450318,
      Order: 'ORD-0001',
      Transaction: {
        TransactionID: 1500231,
        TransactionStatusId: 1,
        Status: 'Approved',
        ApprovalCode: '407251',
        Steps: [
          {
            Step: 'CardNet Authorization Without CVV',
            Status: 'Authorization OK',
            ResponseCode: '00',
            AuthorizationCode: '407251',
          },
        ],
      },
      ThreeDS: { Status: 'Y', Eci: '02', Route: 'TSP' },
    },
    Errors: [],
  })

  assert.equal(res.aprobada, true)
  assert.equal(res.autorizacion, '407251')
  assert.equal(res.purchaseId, '450318')
  assert.equal(res.transactionId, '1500231')
  assert.deepEqual(res.threeDS, { status: 'Y', eci: '02', route: 'TSP' })
})

test('v1.9 §11.7: cae a Steps[].AuthorizationCode si ApprovalCode no está arriba', () => {
  const res = interpretarCompraToken({
    Response: {
      PurchaseId: 450319,
      Transaction: {
        TransactionStatusId: 1,
        Steps: [{ Step: 'CardNet Authorization Without CVV', ResponseCode: '00', AuthorizationCode: '998877' }],
      },
    },
    Errors: [],
  })
  assert.equal(res.aprobada, true)
  assert.equal(res.autorizacion, '998877')
})

test('v1.9 §6.3.3 / §13.6: TK014 y CS012 disparan activación pendiente', () => {
  assert.equal(exigeActivacionPrimero([{ codigo: 'TK014', mensaje: 'Medio de pago deshabilitado' }]), true)
  assert.equal(exigeActivacionPrimero([{ codigo: 'CS012', mensaje: 'Profile must be activated first' }]), true)

  const res = interpretarCompraToken({
    Response: null,
    Errors: [{ ErrorCode: 'TK014', Message: 'Medio de pago deshabilitado' }],
  })
  assert.equal(res.aprobada, false)
  assert.equal(res.requiereActivacion, true)
  assert.equal(res.motivo, MENSAJE_ACTIVACION_PENDIENTE)
})

test('v1.9 §11.2: extraerPerfiles obtiene Bin, CardOwner, IssuerBank y PaymentMediaId', () => {
  const perfiles = extraerPerfiles({
    Response: {
      PaymentProfiles: [
        {
          PaymentProfileId: 310027,
          PaymentMediaId: 1,
          Brand: 'VISA',
          CardOwner: 'ANA PEREZ',
          Bin: '411111',
          IssuerBank: 'Banco Demo',
          Token: 'CT__a1B2c3D4e5F6g7H8i9J0kLmNoPqRsTuVwXyZ',
          Expiration: '202912',
          Last4: '1111',
          Enabled: true,
        },
      ],
    },
    Errors: [],
  })

  assert.equal(perfiles.length, 1)
  assert.equal(perfiles[0].bin, '411111')
  assert.equal(perfiles[0].titular, 'ANA PEREZ')
  assert.equal(perfiles[0].bancoEmisor, 'Banco Demo')
  assert.equal(perfiles[0].paymentMediaId, 1)
  assert.equal(perfiles[0].vencMes, 12)
  assert.equal(perfiles[0].vencAnio, 2029)
})

test('v1.9 §9.3 / §7.6.2: interpreta RefundList y paso CardNet Checkout', () => {
  const devs = interpretarDevoluciones({
    Response: {
      RefundList: [{ RefundId: 5012, Amount: 5000, Status: 'Approved', ApprovalCode: '334210', Created: '2026-10-09T10:00:00.000' }],
    },
  })
  assert.deepEqual(devs, [
    { refundId: '5012', amountCents: 5000, status: 'Approved', approvalCode: '334210', created: '2026-10-09T10:00:00.000' },
  ])

  assert.equal(
    tienePasoCheckout({
      Response: { Transaction: { Steps: [{ Step: 'CardNet Checkout', Status: 'OK' }] } },
    }),
    true
  )
  assert.equal(
    tienePasoCheckout({
      Response: { Transaction: { Steps: [{ Step: 'CardNet PreAuth', Status: 'OK' }] } },
    }),
    false
  )
})

test('v1.9 §13.5: sinSensibles enmascara BrowserChallengeToken y tokens anidados', () => {
  const limpio = sinSensibles({
    BrowserChallengeUrl: 'https://labservicios.cardnet.com.do/3ds',
    BrowserChallengeToken: 'eyJhY3NUcmFuc0lEIjoi123456789',
    PaymentProfiles: [{ Token: 'CT__secreto1234' }],
  })
  assert.equal(limpio.BrowserChallengeToken, '***6789')
  assert.equal((limpio.PaymentProfiles as { Token: string }[])[0].Token, '***1234')
})

test('v1.9 §8.5: firma y verificación HMAC de retorno 3DS (vigencia y manipulación)', () => {
  const secret = 'llave-privada-sintetica-de-prueba'
  const ahora = Date.UTC(2026, 11, 29, 15, 0, 0)
  const token = firmarEstado3DS('intento_abc123', ahora, secret)
  assert.ok(token)
  assert.deepEqual(verificarEstado3DS(token, ahora + 60_000, secret), { intentoId: 'intento_abc123' })
  assert.equal(verificarEstado3DS(token, ahora + 31 * 60_000, secret), null)
  assert.equal(verificarEstado3DS(token + 'x', ahora + 60_000, secret), null)
  assert.equal(verificarEstado3DS(token, ahora + 60_000, 'otra-llave'), null)
})

test('v1.9 cap. 10: WebHook valida Basic cruda en tiempo constante, ResourceType y anti-SSRF', () => {
  assert.equal(validarAutorizacionWebhook('Basic mi-llave-secreta', 'mi-llave-secreta'), true)
  assert.equal(validarAutorizacionWebhook('Basic ' + Buffer.from('mi-llave-secreta:').toString('base64'), 'mi-llave-secreta'), false)
  assert.equal(validarAutorizacionWebhook('Basic otra-llave', 'mi-llave-secreta'), false)
  assert.equal(validarAutorizacionWebhook(null, 'mi-llave-secreta'), false)

  assert.equal(normalizarResourceType(1), 'Purchase')
  assert.equal(normalizarResourceType('Purchase'), 'Purchase')
  assert.equal(normalizarResourceType(2), 'Customer')
  assert.equal(normalizarResourceType('Customer'), 'Customer')
  assert.equal(normalizarResourceType(99), 'Desconocido')

  assert.equal(esUrlRecursoCardnetValida('https://labservicios.cardnet.com.do/servicios/tokens/v1/api/Purchase/450321', 'pruebas'), true)
  assert.equal(esUrlRecursoCardnetValida('https://attacker.example/servicios/tokens/v1/api/Purchase/450321', 'pruebas'), false)
  assert.equal(esUrlRecursoCardnetValida('http://labservicios.cardnet.com.do/servicios/tokens/v1/api/Purchase/450321', 'pruebas'), false)
  assert.equal(esUrlRecursoCardnetValida('https://servicios.cardnet.com.do/servicios/tokens/v1/api/Purchase/450321', 'produccion'), true)
})

test('regresión E2E v1.9: confirmar propaga reto_3ds y CSP permite *.seglan.com', () => {
  const confirmarSrc = readFileSync(
    resolve(process.cwd(), 'src/app/api/pagos/cardnet-token/confirmar/route.ts'),
    'utf8'
  )
  assert.match(confirmarSrc, /if\s*\(\s*res\.estado\s*===\s*'reto_3ds'\s*\)/)
  assert.match(confirmarSrc, /challengeUrl:\s*res\.challengeUrl/)
  assert.match(confirmarSrc, /challengeToken:\s*res\.challengeToken/)

  const nextConfigSrc = readFileSync(resolve(process.cwd(), 'next.config.ts'), 'utf8')
  const directiva = (nombre: string) => {
    const i = nextConfigSrc.indexOf(`"${nombre} `)
    const j = nextConfigSrc.indexOf('"', i + 1)
    return nextConfigSrc.slice(i, j)
  }
  assert.match(directiva('frame-src'), /https:\/\/\*\.seglan\.com/)
  assert.match(directiva('form-action'), /https:\/\/\*\.seglan\.com/)
})

test('indicadorReto3ds: default "02" (sin reto), respeta 01-04 y cae a "02" con inválidos', () => {
  const prev = process.env.CARDNET_TOKENS_3DS_CHALLENGE_IND
  try {
    delete process.env.CARDNET_TOKENS_3DS_CHALLENGE_IND
    assert.equal(indicadorReto3ds(), '02')

    for (const valido of ['01', '02', '03', '04'] as const) {
      process.env.CARDNET_TOKENS_3DS_CHALLENGE_IND = valido
      assert.equal(indicadorReto3ds(), valido)
    }

    process.env.CARDNET_TOKENS_3DS_CHALLENGE_IND = '99'
    assert.equal(indicadorReto3ds(), '02')
  } finally {
    if (prev === undefined) delete process.env.CARDNET_TOKENS_3DS_CHALLENGE_IND
    else process.env.CARDNET_TOKENS_3DS_CHALLENGE_IND = prev
  }

  const tokensSrc = readFileSync(
    resolve(process.cwd(), 'src/lib/payments/cardnet-tokens.ts'),
    'utf8'
  )
  assert.match(tokensSrc, /ThreeDSRequestorChallengeInd:\s*input\.challengeInd\s*\?\?\s*indicadorReto3ds\(\)/)
  assert.doesNotMatch(tokensSrc, /ThreeDSRequestorChallengeInd:\s*input\.challengeInd\s*\?\?\s*'01'/)
})

test('extraerIntencionGuardado3DS: lee solo metadatos explícitos y seguros', () => {
  assert.deepEqual(
    extraerIntencionGuardado3DS({
      _http: 201,
      _flujo: '3ds_reto',
      _guardarTarjeta: true,
      _customerId: '113875',
      _paymentProfileId: '310027',
      _consentimientoTexto: 'guardar-tarjeta-web-v1',
    }),
    {
      guardarTarjeta: true,
      customerId: '113875',
      paymentProfileId: '310027',
      textoVersion: 'guardar-tarjeta-web-v1',
    }
  )

  for (const entrada of [
    null,
    undefined,
    'texto',
    [],
    { _guardarTarjeta: false, _customerId: '113875' },
    { _guardarTarjeta: true },
    { _guardarTarjeta: true, _customerId: '   ' },
  ]) {
    assert.equal(extraerIntencionGuardado3DS(entrada).guardarTarjeta, false)
  }
})

test('guardado v1.9: cobrar, confirmar y retorno 3DS propagan consentimiento sin exponer perfil', () => {
  const cobrarSrc = readFileSync(
    resolve(process.cwd(), 'src/app/api/pagos/cardnet-token/cobrar/route.ts'),
    'utf8'
  )
  assert.match(cobrarSrc, /guardarTarjeta:\s*guardar/)
  assert.match(cobrarSrc, /await\s+guardarTarjeta\(/)
  assert.match(cobrarSrc, /vencMes:\s*res\.perfil\.vencMes/)
  assert.match(cobrarSrc, /vencAnio:\s*res\.perfil\.vencAnio/)
  assert.doesNotMatch(cobrarSrc, /return\s+NextResponse\.json\(res\)/)

  const confirmarSrc = readFileSync(
    resolve(process.cwd(), 'src/app/api/pagos/cardnet-token/confirmar/route.ts'),
    'utf8'
  )
  assert.match(confirmarSrc, /guardarTarjeta:\s*guardar/)
  assert.match(confirmarSrc, /vencMes:\s*res\.perfil\.vencMes/)
  assert.match(confirmarSrc, /vencAnio:\s*res\.perfil\.vencAnio/)

  const threeDsSrc = readFileSync(
    resolve(process.cwd(), 'src/modules/pagos/cardnet3dsToken.ts'),
    'utf8'
  )
  assert.match(threeDsSrc, /_guardarTarjeta:\s*true/)
  assert.match(threeDsSrc, /await\s+guardarTarjeta\(/)
  assert.doesNotMatch(threeDsSrc, /_trxToken/)
  assert.doesNotMatch(threeDsSrc, /_challengeToken/)
})

test('tarjeta guardada 3DS: enruta a Purchase3DS cuando usarPurchase3ds está activo y UI maneja reto_3ds', () => {
  const rutaGuardadaSrc = readFileSync(
    resolve(process.cwd(), 'src/app/api/pagos/cardnet-token/guardada/sesion/route.ts'),
    'utf8'
  )
  assert.match(rutaGuardadaSrc, /usarPurchase3ds\(\)/)
  assert.match(rutaGuardadaSrc, /cobrarTarjetaGuardadaCon3DS\(/)
  assert.match(rutaGuardadaSrc, /status:\s*'reto_3ds'/)

  const uiGuardadaSrc = readFileSync(
    resolve(process.cwd(), 'src/components/membresia/PagoCardnetGuardada.tsx'),
    'utf8'
  )
  assert.match(uiGuardadaSrc, /deviceData:\s*recolectarDeviceData\(\)/)
  assert.match(uiGuardadaSrc, /data\.status\s*===\s*'reto_3ds'/)
  assert.match(uiGuardadaSrc, /redirigirAReto3DS\(/)
  assert.match(uiGuardadaSrc, /data\.status\s*===\s*'approved'/)

  const compraClienteSrc = readFileSync(
    resolve(process.cwd(), 'src/modules/pagos/cardnetClienteCompra.ts'),
    'utf8'
  )
  assert.match(compraClienteSrc, /sinSensibles\(/)
  assert.match(compraClienteSrc, /markDefiniteDecline\(session,\s*intentId,\s*payload\)/)
})

test('usarPurchase3ds: activo por defecto y solo se apaga con "false"', () => {
  const prev = process.env.CARDNET_TOKENS_USAR_3DS
  try {
    delete process.env.CARDNET_TOKENS_USAR_3DS
    assert.equal(usarPurchase3ds(), true)

    process.env.CARDNET_TOKENS_USAR_3DS = 'true'
    assert.equal(usarPurchase3ds(), true)

    process.env.CARDNET_TOKENS_USAR_3DS = 'false'
    assert.equal(usarPurchase3ds(), false)

    process.env.CARDNET_TOKENS_USAR_3DS = 'FALSE'
    assert.equal(usarPurchase3ds(), false)
  } finally {
    if (prev === undefined) delete process.env.CARDNET_TOKENS_USAR_3DS
    else process.env.CARDNET_TOKENS_USAR_3DS = prev
  }
})

test('cobertura 3DS web: las 5 rutas de cobro y los 2 componentes soportan Purchase3DS y reto_3ds', () => {
  for (const ruta of [
    'src/app/api/pagos/cardnet-token/cobrar/route.ts',
    'src/app/api/pagos/cardnet-token/confirmar/route.ts',
    'src/app/api/pagos/cardnet-token/activar/route.ts',
    'src/app/api/pagos/cardnet-token/guardada/sesion/route.ts',
    'src/app/api/pagos/cardnet-token/guardada/activar/route.ts',
  ]) {
    const src = readFileSync(resolve(process.cwd(), ruta), 'utf8')
    assert.match(src, /deviceDataNavegadorSchema/, `${ruta} no valida deviceData`)
    assert.match(src, /reto_3ds/, `${ruta} no propaga reto_3ds`)
  }

  for (const ui of [
    'src/components/membresia/PagoTokenCardnet.tsx',
    'src/components/membresia/PagoCardnetGuardada.tsx',
  ]) {
    const src = readFileSync(resolve(process.cwd(), ui), 'utf8')
    assert.match(src, /recolectarDeviceData\(\)/, `${ui} no envía deviceData`)
    assert.match(src, /redirigirAReto3DS\(/, `${ui} no redirige reto_3ds`)
  }
})
