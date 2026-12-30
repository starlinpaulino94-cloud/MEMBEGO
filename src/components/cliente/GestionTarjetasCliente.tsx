'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Check,
  CreditCard,
  Loader2,
  Lock,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  CalendarClock,
  AlertCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { LogoMarcaTarjeta } from '@/components/membresia/LogoMarcaTarjeta'
import {
  tokenDe,
  refsGuardado,
  textoSeguroWidget,
  imagenSeguraWidget,
  esMensajeCapturaCardnetConfiable,
  situacionDeLaVentana,
} from '@/lib/payments/cardnet-widget'
import { normalizarCodigoActivacion } from '@/lib/payments/cardnet-tokens-core'
import {
  TEXTOS_PUBLICADOS,
  TEXTO_VERSION_GUARDAR_WEB,
  partirTexto,
} from '@/modules/pagos/consentimientosCore'

interface PWCheckoutSDK {
  Bind: (evento: string, cb: (data: unknown) => void) => void
  SetProperties: (props: Record<string, unknown>) => void
  OpenIframeCustom?: (url: string, uniqueId: string) => void
  OpenIframe?: (url: string, uniqueId: string) => void
  Iframe?: { Close?: (...args: unknown[]) => unknown }
}

function blindarCierre(sdk: PWCheckoutSDK) {
  const iframeObj = sdk.Iframe
  if (!iframeObj || typeof iframeObj.Close !== 'function') return
  const actual = iframeObj.Close as ((...args: unknown[]) => unknown) & { _blindado?: boolean }
  if (actual._blindado) return
  const original = actual.bind(iframeObj)
  const seguro = ((...args: unknown[]) => {
    try {
      return original(...args)
    } catch {
      return undefined
    }
  }) as ((...args: unknown[]) => unknown) & { _blindado?: boolean }
  seguro._blindado = true
  iframeObj.Close = seguro
}

function apartarVentanaDelWidget(): boolean {
  const fondo = document.getElementById('custom_modal')
  if (!fondo) return false
  fondo.style.display = 'none'
  return true
}

const CIERRE_DEL_WIDGET_MS = 10_500
const FORM_ID = 'membego_agregar_tarjeta_form'
const TEXTO_CONSENTIMIENTO = partirTexto(TEXTOS_PUBLICADOS[TEXTO_VERSION_GUARDAR_WEB])

export interface TarjetaGuardadaUI {
  id: string
  marca: string | null
  ultimos4: string | null
  vencMes: number | null
  vencAnio: number | null
  predeterminada: boolean
  eliminacionPendiente: boolean
  vencida: boolean
}

export interface ConfigCardnetAlta {
  publicKey: string
  scriptUrl: string
  ambiente: 'pruebas' | 'produccion'
  companyName: string
  logoUrl: string | null
}

interface SesionCaptura {
  captureUrl: string
  scriptUrl: string
  uniqueId: string
  publicKey: string
  conteoPerfiles: number
}

interface RespuestaGuardar {
  ok?: boolean
  estado?: string
  tarjetaId?: string
  marca?: string | null
  ultimos4?: string | null
  error?: string
}

const MESES = Array.from({ length: 12 }, (_, i) => i + 1)

function elegirTarjetaInicial(lista: TarjetaGuardadaUI[]): string | null {
  if (lista.length === 0) return null
  const preferida =
    lista.find((c) => c.predeterminada && !c.eliminacionPendiente) ??
    lista.find((c) => !c.eliminacionPendiente && !c.vencida) ??
    lista[0]
  return preferida?.id ?? null
}

export function GestionTarjetasCliente({
  tarjetasIniciales,
  cardnet,
}: {
  tarjetasIniciales: TarjetaGuardadaUI[]
  cardnet: ConfigCardnetAlta | null
}) {
  const router = useRouter()
  const idCodigo = useId()

  const [tarjetas, setTarjetas] = useState<TarjetaGuardadaUI[]>(tarjetasIniciales)
  const [selectedId, setSelectedId] = useState<string | null>(() => elegirTarjetaInicial(tarjetasIniciales))
  const [modoNueva, setModoNueva] = useState<boolean>(tarjetasIniciales.length === 0)
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [ocupadaId, setOcupadaId] = useState<string | null>(null)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [nuevoMes, setNuevoMes] = useState('12')
  const [nuevoAnio, setNuevoAnio] = useState(String(new Date().getFullYear() + 2))
  const [confirmandoEliminarId, setConfirmandoEliminarId] = useState<string | null>(null)

  const [pendiente, setPendiente] = useState<{ marca: string | null; ultimos4: string | null } | null>(null)
  const [codigoActivacion, setCodigoActivacion] = useState('')
  const [activando, setActivando] = useState(false)
  const [errorActivacion, setErrorActivacion] = useState<string | null>(null)

  const [aceptoGuardar, setAceptoGuardar] = useState(false)
  const [estadoAlta, setEstadoAlta] = useState<'listo' | 'iniciando' | 'capturando' | 'guardando'>('listo')
  const [errorAlta, setErrorAlta] = useState<string | null>(null)

  const guardandoRef = useRef(false)
  const capturaActivaRef = useRef<SesionCaptura | null>(null)
  const ventanaPedidaRef = useRef<number | null>(null)
  const cierreDelWidgetRef = useRef(0)
  const conteoAntesRef = useRef(0)
  const scriptCargadoRef = useRef<string | null>(null)
  const sondaPendienteRef = useRef(false)

  const recargarTarjetas = useCallback(async () => {
    try {
      const resp = await fetch('/api/pagos/cardnet-token/guardada/tarjetas', { cache: 'no-store' })
      if (!resp.ok) return
      const data = (await resp.json()) as { tarjetas?: TarjetaGuardadaUI[] }
      if (Array.isArray(data.tarjetas)) {
        const lista = data.tarjetas
        setTarjetas(lista)
        if (lista.length === 0) {
          setSelectedId(null)
          setModoNueva(true)
        } else {
          setSelectedId((actual) =>
            actual && lista.some((c) => c.id === actual) ? actual : elegirTarjetaInicial(lista)
          )
        }
      }
      router.refresh()
    } catch {
      router.refresh()
    }
  }, [router])

  useEffect(() => {
    if (!cardnet || sondaPendienteRef.current) return
    sondaPendienteRef.current = true
    let vivo = true
    void (async () => {
      try {
        const resp = await fetch('/api/pagos/cardnet-token/pendiente', {
          signal: AbortSignal.timeout(30_000),
          cache: 'no-store',
        })
        const data = (await resp.json().catch(() => ({}))) as {
          pendiente?: boolean
          marca?: string | null
          ultimos4?: string | null
        }
        if (!vivo || data.pendiente !== true) return
        setPendiente({ marca: data.marca ?? null, ultimos4: data.ultimos4 ?? null })
      } catch {
        // Sonda opcional: no bloquea la pantalla si falla.
      }
    })()
    return () => {
      vivo = false
    }
  }, [cardnet])

  const guardarDesdeServidor = useCallback(
    async (payload: { paymentProfileId?: string | null; token?: string | null; conteoAntes?: number }): Promise<boolean> => {
      if (guardandoRef.current) return false
      guardandoRef.current = true
      setEstadoAlta('guardando')
      setErrorAlta(null)
      try {
        const resp = await fetch('/api/pagos/cardnet-token/guardar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            consentimiento: true,
            ...(payload.paymentProfileId ? { paymentProfileId: payload.paymentProfileId } : {}),
            ...(payload.token ? { token: payload.token } : {}),
            ...(typeof payload.conteoAntes === 'number' ? { conteoAntes: payload.conteoAntes } : {}),
          }),
        })
        const data = (await resp.json().catch(() => ({}))) as RespuestaGuardar
        if (resp.ok && data.ok) {
          toast.success('Tarjeta guardada correctamente.')
          setAceptoGuardar(false)
          setPendiente(null)
          setModoNueva(false)
          if (data.tarjetaId) setSelectedId(data.tarjetaId)
          setEstadoAlta('listo')
          await recargarTarjetas()
          return true
        }
        if (data.estado === 'pendiente_activacion') {
          setPendiente({ marca: data.marca ?? null, ultimos4: data.ultimos4 ?? null })
          setEstadoAlta('listo')
          toast.info('Tu tarjeta requiere activación con el código de verificación de tu banco.')
          return true
        }
        if (data.estado === 'sin_tarjeta' && typeof payload.conteoAntes === 'number') {
          return false
        }
        setErrorAlta(data.error || 'No se pudo guardar la tarjeta.')
        setEstadoAlta('listo')
        return true
      } catch {
        setErrorAlta('No pudimos contactar al servidor. Intenta de nuevo.')
        setEstadoAlta('listo')
        return true
      } finally {
        guardandoRef.current = false
      }
    },
    [recargarTarjetas]
  )

  const procesarToken = useCallback(
    async (data: unknown) => {
      if (guardandoRef.current) return
      const refs = refsGuardado(data)
      const token = tokenDe(data)
      if (!token && !refs.paymentProfileId) return
      if (apartarVentanaDelWidget()) {
        cierreDelWidgetRef.current = Date.now() + CIERRE_DEL_WIDGET_MS
      }
      await guardarDesdeServidor({
        paymentProfileId: refs.paymentProfileId,
        token: token || refs.token,
      })
    },
    [guardarDesdeServidor]
  )

  const cargarSdk = useCallback(async (scriptUrl: string, publicKey: string): Promise<PWCheckoutSDK> => {
    const enganchar = () => {
      const sdk = (window as unknown as { PWCheckout?: PWCheckoutSDK }).PWCheckout
      if (!sdk) return null
      blindarCierre(sdk)
      const handler = (data: unknown) => {
        void procesarToken(data)
      }
      for (const evento of ['tokenCreated', 'TokenCreated', 'token_created']) {
        try {
          sdk.Bind(evento, handler)
        } catch {
          // Evento no soportado por esta versión del SDK.
        }
      }
      return sdk
    }

    const src = `${scriptUrl}?key=${encodeURIComponent(publicKey)}`
    if (scriptCargadoRef.current === src) {
      const existente = enganchar()
      if (existente) return existente
    }

    await new Promise<void>((resolve, reject) => {
      let script = document.querySelector<HTMLScriptElement>('script[data-pwcheckout="1"]')
      if (script && script.src !== src) {
        script.remove()
        script = null
      }
      if (script && (window as unknown as { PWCheckout?: PWCheckoutSDK }).PWCheckout) {
        resolve()
        return
      }
      if (!script) {
        script = document.createElement('script')
        script.src = src
        script.async = true
        script.dataset.pwcheckout = '1'
        document.head.appendChild(script)
      }
      const onLoad = () => {
        script?.removeEventListener('load', onLoad)
        script?.removeEventListener('error', onError)
        resolve()
      }
      const onError = () => {
        script?.removeEventListener('load', onLoad)
        script?.removeEventListener('error', onError)
        reject(new Error('No se pudo cargar la ventana segura de CardNET.'))
      }
      script.addEventListener('load', onLoad)
      script.addEventListener('error', onError)
    })

    const sdk = enganchar()
    if (!sdk) throw new Error('No se pudo inicializar el componente seguro de CardNET.')
    scriptCargadoRef.current = src
    return sdk
  }, [procesarToken])

  const leerFormularioOculto = useCallback(() => {
    const input = document.querySelector<HTMLInputElement>(`#${FORM_ID} input[name="PWToken"]`)
    const t = input?.value?.trim()
    if (input && t && !guardandoRef.current) {
      input.value = ''
      void procesarToken({ Token: t })
      return true
    }
    return false
  }, [procesarToken])

  useEffect(() => {
    if (estadoAlta !== 'capturando') return
    const intervalo = setInterval(leerFormularioOculto, 500)
    return () => clearInterval(intervalo)
  }, [estadoAlta, leerFormularioOculto])

  useEffect(() => {
    const form = document.getElementById(FORM_ID) as HTMLFormElement | null
    if (!form) return
    const alEnviar = (e: Event) => {
      e.preventDefault()
      leerFormularioOculto()
    }
    form.addEventListener('submit', alEnviar)
    const originalSubmit = form.submit.bind(form)
    ;(form as unknown as { submit: () => void }).submit = () => {
      leerFormularioOculto()
    }
    return () => {
      form.removeEventListener('submit', alEnviar)
      ;(form as unknown as { submit: () => void }).submit = originalSubmit
    }
  }, [leerFormularioOculto])

  useEffect(() => {
    const alMensaje = (ev: MessageEvent) => {
      if (estadoAlta !== 'capturando' || guardandoRef.current) return
      const iframes = Array.from(document.querySelectorAll<HTMLIFrameElement>('iframe')).map((frame) => ({
        src: frame.src,
        contentWindow: frame.contentWindow,
      }))
      if (!esMensajeCapturaCardnetConfiable(ev, capturaActivaRef.current, iframes)) return
      const d: unknown = ev.data
      let t = ''
      if (typeof d === 'string') {
        const s = d.trim()
        if (s.startsWith('{') || s.startsWith('[')) t = tokenDe(s, 0)
        else if (/^[A-Za-z0-9]{2,10}__?[A-Za-z0-9_-]{16,}$/.test(s)) t = s
      } else {
        t = tokenDe(d)
      }
      if (t) {
        void procesarToken(typeof d === 'string' ? { Token: t } : d)
      }
    }
    window.addEventListener('message', alMensaje)
    return () => window.removeEventListener('message', alMensaje)
  }, [estadoAlta, procesarToken])

  useEffect(() => {
    if (estadoAlta !== 'capturando') return
    let ventanaVista = false
    let cancelado = false
    const chequeo = setInterval(() => {
      const visible = Array.from(
        document.querySelectorAll<HTMLIFrameElement>('iframe[src*="gtp-seglan"], iframe[src*="cardnet"]')
      ).some((f) => f.getBoundingClientRect().width > 10)
      const pedida = ventanaPedidaRef.current
      const situacion = situacionDeLaVentana({
        visible,
        vistaAntes: ventanaVista,
        desdeQueSePidioMs: pedida === null ? null : Date.now() - pedida,
      })
      if (situacion === 'abierta') {
        ventanaVista = true
        return
      }
      if (situacion === 'esperando') return
      clearInterval(chequeo)
      if (situacion === 'no_abrio') {
        try {
          ;(window as unknown as { PWCheckout?: PWCheckoutSDK }).PWCheckout?.Iframe?.Close?.()
        } catch {
          // Nada que cerrar.
        }
        setEstadoAlta('listo')
        setErrorAlta('La ventana de CardNET no abrió. Intenta de nuevo.')
        return
      }
      void (async () => {
        for (let intento = 0; intento < 4; intento++) {
          await new Promise((r) => setTimeout(r, 1500))
          if (cancelado || guardandoRef.current) return
          if (await guardarDesdeServidor({ conteoAntes: conteoAntesRef.current })) return
        }
        if (!cancelado && !guardandoRef.current) {
          setEstadoAlta('listo')
          toast('Se cerró la ventana sin agregar una tarjeta nueva.')
        }
      })()
    }, 700)
    return () => {
      cancelado = true
      clearInterval(chequeo)
    }
  }, [estadoAlta, guardarDesdeServidor])

  useEffect(() => {
    if (estadoAlta !== 'capturando') return
    const latido = setInterval(() => window.dispatchEvent(new Event('keypress')), 800)
    return () => clearInterval(latido)
  }, [estadoAlta])

  useEffect(() => {
    if (estadoAlta !== 'capturando') return
    const ajustar = () => {
      const frames = document.querySelectorAll<HTMLIFrameElement>(
        'iframe[src*="gtp-seglan"], iframe[src*="cardnet"]'
      )
      frames.forEach((f) => {
        f.setAttribute('scrolling', 'yes')
        Object.assign(f.style, {
          position: 'fixed',
          top: '50%',
          left: '50%',
          right: 'auto',
          bottom: 'auto',
          margin: '0',
          transform: 'translate(-50%, -50%)',
          width: 'min(96vw, 430px)',
          maxWidth: '96vw',
          height: 'min(92dvh, 780px)',
          maxHeight: '92dvh',
          border: '0',
          borderRadius: '16px',
          background: '#fff',
          boxShadow: '0 24px 64px rgba(0,0,0,.35)',
          zIndex: '2147483000',
        })
      })
    }
    ajustar()
    const intervalo = setInterval(ajustar, 300)
    window.addEventListener('resize', ajustar)
    return () => {
      clearInterval(intervalo)
      window.removeEventListener('resize', ajustar)
    }
  }, [estadoAlta])

  const iniciarAltaTarjeta = async () => {
    if (!cardnet || !aceptoGuardar || estadoAlta !== 'listo') return
    setEstadoAlta('iniciando')
    setErrorAlta(null)
    capturaActivaRef.current = null
    ventanaPedidaRef.current = null

    try {
      const resp = await fetch('/api/pagos/cardnet-token/sesion', {
        method: 'POST',
        signal: AbortSignal.timeout(45_000),
      })
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean
        captureUrl?: string
        scriptUrl?: string
        uniqueId?: string
        publicKey?: string
        conteoPerfiles?: number
        error?: string
      }
      if (!resp.ok || !data.ok || !data.captureUrl || !data.uniqueId) {
        setErrorAlta(
          data.error ||
            (resp.status === 429
              ? 'Demasiados intentos. Espera un momento e inténtalo de nuevo.'
              : 'No se pudo iniciar la ventana segura de CardNET.')
        )
        setEstadoAlta('listo')
        return
      }

      const sesion: SesionCaptura = {
        captureUrl: data.captureUrl,
        scriptUrl: data.scriptUrl || cardnet.scriptUrl,
        uniqueId: data.uniqueId,
        publicKey: data.publicKey || cardnet.publicKey,
        conteoPerfiles: data.conteoPerfiles ?? 0,
      }
      const sdk = await cargarSdk(sesion.scriptUrl, sesion.publicKey)

      const faltaCierre = cierreDelWidgetRef.current - Date.now()
      if (faltaCierre > 0) await new Promise((r) => setTimeout(r, faltaCierre))

      capturaActivaRef.current = sesion
      conteoAntesRef.current = sesion.conteoPerfiles

      const marca = textoSeguroWidget(cardnet.companyName, 'MembeGo')
      const imagen = imagenSeguraWidget(cardnet.logoUrl)
      sdk.SetProperties({
        name: marca,
        email: '',
        ...(imagen ? { image: imagen } : {}),
        button_label: 'Agregar tarjeta',
        description: textoSeguroWidget('Guardar tarjeta', 'Guardar tarjeta'),
        currency: 'DOP',
        lang: 'ESP',
        form_id: FORM_ID,
        checkout_card: 1,
        autoSubmit: 'false',
        empty: 'false',
      })
      blindarCierre(sdk)

      const url = `${sesion.captureUrl}?key=${encodeURIComponent(sesion.publicKey)}&session_id=${encodeURIComponent(sesion.uniqueId)}`
      const abrir = sdk.OpenIframeCustom ?? sdk.OpenIframe
      if (!abrir) {
        setErrorAlta('No se pudo abrir la ventana segura de CardNET.')
        setEstadoAlta('listo')
        return
      }
      setEstadoAlta('capturando')
      ventanaPedidaRef.current = Date.now()
      abrir(url, sesion.uniqueId)
    } catch (e) {
      setErrorAlta(e instanceof Error ? e.message : 'No se pudo abrir la ventana segura de CardNET.')
      setEstadoAlta('listo')
    }
  }

  const codigoNormalizado = normalizarCodigoActivacion(codigoActivacion)

  const activarYGuardar = async () => {
    if (activando || !codigoNormalizado) return
    setActivando(true)
    setErrorActivacion(null)
    try {
      const resp = await fetch('/api/pagos/cardnet-token/guardar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(65_000),
        body: JSON.stringify({
          consentimiento: true,
          codigoActivacion: codigoNormalizado,
        }),
      })
      const data = (await resp.json().catch(() => ({}))) as RespuestaGuardar
      if (resp.ok && data.ok) {
        toast.success('Tarjeta activada y guardada.')
        setPendiente(null)
        setCodigoActivacion('')
        setModoNueva(false)
        if (data.tarjetaId) setSelectedId(data.tarjetaId)
        await recargarTarjetas()
        return
      }
      if (data.estado === 'sin_perfil') {
        setPendiente(null)
      }
      if (data.estado === 'codigo_rechazado') {
        setCodigoActivacion('')
      }
      setErrorActivacion(data.error || 'No se pudo activar la tarjeta.')
    } catch {
      setErrorActivacion('No se pudo contactar al servidor. Intenta de nuevo en un momento.')
    } finally {
      setActivando(false)
    }
  }

  const marcarPredeterminada = async (tarjetaId: string) => {
    setOcupadaId(tarjetaId)
    setErrorGeneral(null)
    try {
      const resp = await fetch('/api/v1/cliente/pagos/tarjetas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tarjetaId }),
      })
      if (!resp.ok) {
        setErrorGeneral('No se pudo cambiar la tarjeta predeterminada.')
        return
      }
      toast.success('Tarjeta predeterminada actualizada.')
      await recargarTarjetas()
    } catch {
      setErrorGeneral('No se pudo contactar al servidor.')
    } finally {
      setOcupadaId(null)
    }
  }

  const abrirEdicionVencimiento = (card: TarjetaGuardadaUI) => {
    setConfirmandoEliminarId(null)
    setErrorGeneral(null)
    setEditandoId(card.id)
    setNuevoMes(String(card.vencMes ?? 12).padStart(2, '0'))
    const anioBase = new Date().getFullYear()
    setNuevoAnio(String(card.vencAnio && card.vencAnio >= anioBase ? card.vencAnio : anioBase + 1))
  }

  const guardarVencimiento = async (card: TarjetaGuardadaUI) => {
    const vencMes = Number(nuevoMes)
    const vencAnio = Number(nuevoAnio)
    if (!Number.isInteger(vencMes) || vencMes < 1 || vencMes > 12 || !Number.isInteger(vencAnio) || vencAnio < 2000) {
      setErrorGeneral('Ingresa un mes y año de vencimiento válidos.')
      return
    }
    setOcupadaId(card.id)
    setErrorGeneral(null)
    try {
      const resp = await fetch(`/api/pagos/cardnet-token/guardada/tarjetas/${encodeURIComponent(card.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vencMes, vencAnio }),
      })
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean
        requiereActivacion?: boolean
        error?: string
      }
      if (!resp.ok || !data.ok) {
        setErrorGeneral(data.error || 'No se pudo actualizar el vencimiento.')
        return
      }
      setEditandoId(null)
      if (data.requiereActivacion) {
        setPendiente({ marca: card.marca, ultimos4: card.ultimos4 })
        toast.info('Vencimiento actualizado. La tarjeta requiere activación con el código de tu banco.')
      } else {
        toast.success('Vencimiento actualizado.')
      }
      await recargarTarjetas()
    } catch {
      setErrorGeneral('No se pudo actualizar el vencimiento.')
    } finally {
      setOcupadaId(null)
    }
  }

  const confirmarEliminacion = async (tarjetaId: string) => {
    setOcupadaId(tarjetaId)
    setErrorGeneral(null)
    try {
      const resp = await fetch('/api/pagos/cardnet-token/guardar', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tarjetaId }),
      })
      const data = (await resp.json().catch(() => ({}))) as { estado?: string }
      if (!resp.ok) {
        setErrorGeneral('No se pudo eliminar la tarjeta.')
        return
      }
      setConfirmandoEliminarId(null)
      if (data.estado === 'pendiente') {
        toast.message('Tarjeta desactivada. Terminaremos de borrarla en CardNET automáticamente.')
      } else {
        toast.success('Tarjeta eliminada.')
      }
      await recargarTarjetas()
    } catch {
      setErrorGeneral('No se pudo eliminar la tarjeta.')
    } finally {
      setOcupadaId(null)
    }
  }

  const altaOcupada = estadoAlta !== 'listo'
  const anioActual = new Date().getFullYear()
  const tarjetaSeleccionada =
    tarjetas.find((c) => c.id === selectedId) ?? tarjetas[0] ?? null
  const mostrarPanelNueva =
    Boolean(cardnet) && (modoNueva || tarjetas.length === 0)

  return (
    <div className="space-y-4">
      <form id={FORM_ID} className="hidden" aria-hidden="true">
        <input type="hidden" name="PWToken" id="PWToken" />
      </form>

      {pendiente && (
        <section
          className="space-y-3 rounded-2xl border border-warning/40 bg-warning/10 p-4"
          aria-label="Activar tarjeta pendiente"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warning/15 text-warning">
              <ShieldCheck className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-semibold text-foreground">
                Tienes una tarjeta esperando su código de verificación
                {pendiente.ultimos4 ? (
                  <span className="font-normal text-muted-foreground">
                    {' '}· {pendiente.marca ?? 'Tarjeta'} ···· {pendiente.ultimos4}
                  </span>
                ) : null}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Revisa la descripción del cargo de verificación de RD$1.00 en la app de tu banco e ingresa el código de 6 caracteres (por ejemplo, «Cardnet:XXXXXX»).
              </p>
              {cardnet?.ambiente === 'pruebas' && (
                <p className="text-xs font-semibold text-destructive">
                  Pasarela en modo de pruebas: el banco no enviará ningún código real.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label htmlFor={idCodigo} className="sr-only">
              Código de verificación
            </label>
            <input
              id={idCodigo}
              type="text"
              inputMode="text"
              placeholder="Ej: Z2R78V"
              value={codigoActivacion}
              onChange={(e) => setCodigoActivacion(e.target.value)}
              className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm uppercase tracking-widest text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
            <Button
              type="button"
              disabled={activando || !codigoNormalizado}
              onClick={() => void activarYGuardar()}
            >
              {activando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
              Activar y guardar
            </Button>
          </div>
          {errorActivacion && (
            <p className="text-xs text-destructive" role="alert">
              {errorActivacion}
            </p>
          )}
        </section>
      )}

      <div className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
        {tarjetas.length > 0 ? (
          <div className="space-y-2.5" role="radiogroup" aria-label="Selecciona una tarjeta">
            {tarjetas.map((card) => {
              const selected = !mostrarPanelNueva && tarjetaSeleccionada?.id === card.id
              return (
                <button
                  key={card.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={altaOcupada}
                  onClick={() => {
                    setSelectedId(card.id)
                    setModoNueva(false)
                    setEditandoId(null)
                    setConfirmandoEliminarId(null)
                    setErrorGeneral(null)
                    setErrorAlta(null)
                  }}
                  className={`flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${selected ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40'} disabled:opacity-60`}
                >
                  <LogoMarcaTarjeta marca={card.marca} />
                  <span className="min-w-0 flex-1 text-sm font-medium text-foreground">
                    {card.marca || 'Tarjeta'}
                    {card.ultimos4 ? ` ···· ${card.ultimos4}` : ''}
                    <span className="block text-xs font-normal text-muted-foreground">
                      {card.vencMes && card.vencAnio
                        ? `Vence ${String(card.vencMes).padStart(2, '0')}/${card.vencAnio}`
                        : 'Guardada en CardNET'}
                      {card.predeterminada && !card.eliminacionPendiente ? ' · Predeterminada' : ''}
                      {card.vencida && !card.eliminacionPendiente ? (
                        <span className="text-destructive"> · Vencida</span>
                      ) : null}
                      {card.eliminacionPendiente ? (
                        <span className="text-warning"> · Eliminación pendiente</span>
                      ) : null}
                    </span>
                  </span>
                  {selected ? <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden /> : null}
                </button>
              )
            })}

            {cardnet ? (
              <button
                type="button"
                role="radio"
                aria-checked={mostrarPanelNueva}
                disabled={altaOcupada}
                onClick={() => {
                  setModoNueva(true)
                  setEditandoId(null)
                  setConfirmandoEliminarId(null)
                  setErrorGeneral(null)
                  setErrorAlta(null)
                }}
                className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${mostrarPanelNueva ? 'border-primary bg-primary/5 text-foreground' : 'border-border text-foreground hover:border-primary/40'} disabled:opacity-60`}
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden />
                <span>Agregar tarjeta</span>
              </button>
            ) : null}
          </div>
        ) : (
          <p className="text-center text-sm text-muted-foreground">
            Aún no tienes tarjetas guardadas.
          </p>
        )}

        {errorGeneral && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>{errorGeneral}</span>
          </div>
        )}

        {!mostrarPanelNueva && tarjetaSeleccionada && (
          <div className="space-y-3">
            {!tarjetaSeleccionada.eliminacionPendiente && (
              <>
                {!tarjetaSeleccionada.predeterminada && !tarjetaSeleccionada.vencida && (
                  <Button
                    type="button"
                    variant="premium"
                    disabled={ocupadaId === tarjetaSeleccionada.id}
                    onClick={() => void marcarPredeterminada(tarjetaSeleccionada.id)}
                    className="w-full rounded-2xl py-7 text-base font-semibold"
                  >
                    {ocupadaId === tarjetaSeleccionada.id ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                    ) : (
                      <Star className="mr-2 h-4 w-4" aria-hidden />
                    )}
                    Usar como predeterminada
                  </Button>
                )}

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={ocupadaId === tarjetaSeleccionada.id}
                    onClick={() =>
                      editandoId === tarjetaSeleccionada.id
                        ? setEditandoId(null)
                        : abrirEdicionVencimiento(tarjetaSeleccionada)
                    }
                    className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-background/60 px-3 text-sm font-medium text-foreground transition-colors hover:border-primary/40 disabled:opacity-60"
                  >
                    <CalendarClock className="h-4 w-4 shrink-0" aria-hidden />
                    <span>Actualizar vencimiento</span>
                  </button>
                  <button
                    type="button"
                    disabled={ocupadaId === tarjetaSeleccionada.id}
                    onClick={() => {
                      setEditandoId(null)
                      setConfirmandoEliminarId(
                        confirmandoEliminarId === tarjetaSeleccionada.id
                          ? null
                          : tarjetaSeleccionada.id
                      )
                    }}
                    className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-background/60 px-3 text-sm font-medium text-destructive transition-colors hover:border-destructive/40 hover:bg-destructive/5 disabled:opacity-60"
                  >
                    <Trash2 className="h-4 w-4 shrink-0" aria-hidden />
                    <span>Eliminar</span>
                  </button>
                </div>

                {editandoId === tarjetaSeleccionada.id && (
                  <div className="space-y-3 rounded-xl border border-border/60 bg-muted/30 p-3.5">
                    <p className="text-xs font-medium text-foreground">
                      Nueva fecha de vencimiento
                    </p>
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="space-y-1 text-xs text-muted-foreground">
                        <span className="block">Mes</span>
                        <select
                          value={nuevoMes}
                          onChange={(e) => setNuevoMes(e.target.value)}
                          className="h-9 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          {MESES.map((m) => (
                            <option key={m} value={String(m).padStart(2, '0')}>
                              {String(m).padStart(2, '0')}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1 text-xs text-muted-foreground">
                        <span className="block">Año</span>
                        <input
                          type="number"
                          min={anioActual}
                          max={2100}
                          value={nuevoAnio}
                          onChange={(e) => setNuevoAnio(e.target.value)}
                          className="h-9 w-24 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        />
                      </label>
                      <Button
                        type="button"
                        size="sm"
                        disabled={ocupadaId === tarjetaSeleccionada.id}
                        onClick={() => void guardarVencimiento(tarjetaSeleccionada)}
                      >
                        {ocupadaId === tarjetaSeleccionada.id ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden />
                        ) : null}
                        Guardar
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={ocupadaId === tarjetaSeleccionada.id}
                        onClick={() => setEditandoId(null)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                )}

                {confirmandoEliminarId === tarjetaSeleccionada.id && (
                  <div className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5">
                    <p className="text-xs leading-relaxed text-foreground">
                      ¿Quitar esta tarjeta? Si se usa en renovaciones automáticas, se desactivarán.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={ocupadaId === tarjetaSeleccionada.id}
                        onClick={() => void confirmarEliminacion(tarjetaSeleccionada.id)}
                      >
                        {ocupadaId === tarjetaSeleccionada.id ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden />
                        ) : null}
                        Sí, eliminar
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={ocupadaId === tarjetaSeleccionada.id}
                        onClick={() => setConfirmandoEliminarId(null)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}

            <p className="text-xs leading-5 text-muted-foreground">
              Tus tarjetas guardadas agilizan tus compras. Guardar una tarjeta no activa renovaciones automáticas.
            </p>
          </div>
        )}

        {!cardnet ? (
          <p className="rounded-xl border border-border/60 bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
            Agregar tarjetas nuevas no está disponible en este negocio por ahora.
          </p>
        ) : mostrarPanelNueva ? (
          <div className="space-y-4">
            <label className="flex cursor-pointer items-start gap-3.5 rounded-xl border border-border/60 bg-muted/20 p-3.5 transition-colors hover:border-primary/30">
              <span className="relative mt-0.5 inline-flex shrink-0">
                <input
                  type="checkbox"
                  checked={aceptoGuardar}
                  disabled={altaOcupada}
                  onChange={(e) => setAceptoGuardar(e.target.checked)}
                  className="peer sr-only"
                />
                <span
                  className="block h-6 w-11 rounded-full bg-muted transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40"
                  aria-hidden
                />
                <span
                  className="pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-background dark:bg-white shadow-sm transition-transform peer-checked:translate-x-5"
                  aria-hidden
                />
              </span>
              <span className="text-sm">
                <span className="font-semibold text-foreground">{TEXTO_CONSENTIMIENTO.titulo}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                  {TEXTO_CONSENTIMIENTO.detalle}
                </span>
              </span>
            </label>

            {errorAlta && (
              <p className="text-xs text-destructive" role="alert">
                {errorAlta}
              </p>
            )}

            <Button
              type="button"
              variant="premium"
              disabled={!aceptoGuardar || altaOcupada}
              onClick={() => void iniciarAltaTarjeta()}
              className="w-full rounded-2xl py-7 text-base font-semibold"
            >
              {altaOcupada ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Lock className="mr-2 h-4 w-4" aria-hidden />
              )}
              {estadoAlta === 'iniciando'
                ? 'Abriendo ventana segura…'
                : estadoAlta === 'capturando'
                  ? 'Esperando datos en CardNET…'
                  : estadoAlta === 'guardando'
                    ? 'Guardando tarjeta…'
                    : 'Agregar tarjeta'}
            </Button>

            {estadoAlta === 'capturando' && (
              <button
                type="button"
                onClick={() => {
                  setEstadoAlta('listo')
                  setErrorAlta(null)
                }}
                className="mx-auto block text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                ¿Cerraste la ventana de CardNET? Volver a intentar
              </button>
            )}

            {!pendiente && (
              <p className="flex items-start gap-2 rounded-xl border border-border/60 bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>
                  Si tu banco pide verificar la tarjeta, verás un cargo de{' '}
                  <strong className="font-semibold text-foreground">RD$1.00</strong> con un
                  código de 6 caracteres en su descripción. Sirve solo para confirmar que
                  la tarjeta es tuya.
                </span>
              </p>
            )}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs font-medium text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden />
            Encriptación bancaria
          </span>
          <span className="inline-flex items-center gap-1">
            <Lock className="h-3.5 w-3.5 text-success" aria-hidden />
            Ventana de pago segura
          </span>
          <span className="inline-flex items-center gap-1">
            <CreditCard className="h-3.5 w-3.5 text-success" aria-hidden />
            Nunca guardamos tu número
          </span>
        </div>
      </div>
    </div>
  )
}
