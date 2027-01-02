'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react'
import { toast } from 'sonner'
import { useColaOffline } from '@/components/scanner/useColaOffline'
import { useHidScanner } from '@/components/scanner/useHidScanner'
import type { PedidoQrLookup } from '@/modules/orders/escaner'
import { confirmarCanjePromocion } from '@/modules/promociones/canjeActions'
import { guardarEscanerModoEmpresa } from '@/modules/scanner/actions'
import { aFormData, type Pendiente } from '@/modules/scanner/colaOffline'
import type { CodigoDeError } from '@/modules/scanner/errores'
import type { TransaccionScanInfo } from '@/modules/transacciones/actions'
import { buscarPorToken, confirmarVisita, type ClienteLookup, type PromoCompraLookup, type RegaloLookup } from '@/modules/visitas/actions'

/**
 * TODO LO QUE HACE EL ESCÁNER, SIN CÓMO SE VE. Lo comparten la pantalla de siempre (`ScannerClient`) y la del diseño nuevo, para que
 * leer, buscar, cambiar de modo y reenviar lo pendiente sea exactamente lo mismo en las dos.
 */

export type Modo = 'camara' | 'lector'

const STORAGE_KEY = 'membego.scanner.modo'

const emptySubscribe = () => () => {}

function leerModoGuardado(): Modo | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return v === 'camara' || v === 'lector' ? v : null
  } catch {
    return null
  }
}

export function useEscaner(modoDefault: Modo) {
  // Preferencia por usuario (persistida) sobre el predeterminado de la empresa.
  // Patrón "mounted" para no romper la hidratación ni llamar setState en efecto:
  // el servidor y el 1er render usan modoDefault; tras montar, aplica localStorage.
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const [override, setOverride] = useState<Modo | null>(null)
  const guardado = mounted ? leerModoGuardado() : null
  const modo: Modo = override ?? guardado ?? modoDefault

  const [scanning, setScanning] = useState(false)
  const [cliente, setCliente] = useState<ClienteLookup | null>(null)
  const [promoCompra, setPromoCompra] = useState<PromoCompraLookup | null>(null)
  const [regalo, setRegalo] = useState<RegaloLookup | null>(null)
  const [pedido, setPedido] = useState<PedidoQrLookup | null>(null)
  const [txRecord, setTxRecord] = useState<{ info: TransaccionScanInfo; esQrUsado: boolean } | null>(null)
  const [errorState, setErrorState] = useState<{ message: string; code: CodigoDeError | null } | null>(null)
  const [lectorDetectado, setLectorDetectado] = useState(false)
  const [pending, startTransition] = useTransition()
  const guardadoRef = useRef(false)

  const cambiarModo = useCallback((m: Modo) => {
    setOverride(m)
    setScanning(false)
    try { localStorage.setItem(STORAGE_KEY, m) } catch { /* ignore */ }
  }, [])

  const hayResultado = !!(cliente || promoCompra || regalo || pedido || txRecord)

  const lookup = useCallback((token: string) => {
    const clean = token.trim()
    if (!clean) return
    setErrorState(null)
    setScanning(false)
    startTransition(async () => {
      try {
        const res = await buscarPorToken(clean)
        if (res.transaccion) {
          setTxRecord({ info: res.transaccion, esQrUsado: res.errorCode === 'QR_INACTIVE' })
        } else if (res.promoCompra) {
          setPromoCompra(res.promoCompra)
        } else if (res.regalo) {
          setRegalo(res.regalo)
        } else if (res.pedido) {
          setPedido(res.pedido)
        } else if (res.error) {
          setErrorState({ message: res.error, code: res.errorCode ?? null })
        } else if (res.cliente) {
          setCliente(res.cliente)
        } else {
          setErrorState({ message: 'Respuesta vacía del servidor.', code: 'INTERNAL' })
        }
      } catch (err) {
        // Aquí caen DOS cosas distintas: que el mostrador se quedó sin internet
        // y que el servidor falló al responder. Culpar a la conexión manda al
        // cajero a revisar el wifi cuando el problema está del otro lado —
        // pasó el 17-08-2026 con el escáner del car wash. El mensaje dice lo
        // único que se sabe de verdad, y el resto lo cuenta el log.
        console.error('[scanner] lookup error:', err)
        setErrorState({
          message:
            'No se pudo completar la búsqueda. Revisa tu conexión; si hay internet y sigue fallando, avisa al administrador.',
          code: 'INTERNAL',
        })
      }
    })
  }, [startTransition])

  // Lector físico HID: mismo flujo que la cámara (buscarPorToken → …).
  // La captura global procesa la ráfaga en CUALQUIER estado, así una sola
  // lectura basta: en modo cámara cambia solo a lector; con un resultado en
  // pantalla pasa directo al siguiente cliente (escaneo continuo).
  const onReaderScan = useCallback(
    (token: string, fromReader: boolean) => {
      // En cámara o sobre un resultado solo actúa una ráfaga inequívoca de
      // lector físico (cadencia), nunca tecleo humano suelto.
      if ((modo === 'camara' || hayResultado) && !fromReader) return
      if (modo === 'camara') cambiarModo('lector')
      if (hayResultado) {
        setCliente(null)
        setPromoCompra(null)
        setRegalo(null)
        setPedido(null)
        setTxRecord(null)
      }
      if (fromReader && !lectorDetectado) {
        setLectorDetectado(true)
        toast.success('Lector físico detectado')
      }
      lookup(token)
    },
    [modo, hayResultado, cambiarModo, lookup, lectorDetectado]
  )

  const reader = useHidScanner({
    focusActive: modo === 'lector' && !hayResultado,
    disabled: pending,
    onScan: onReaderScan,
  })

  function reset() {
    setCliente(null)
    setPromoCompra(null)
    setRegalo(null)
    setPedido(null)
    setTxRecord(null)
    setErrorState(null)
    setScanning(false)
  }

  const scanNext = useCallback(() => {
    setCliente(null)
    setPromoCompra(null)
    setPedido(null)
    setTxRecord(null)
    setErrorState(null)
    // En cámara volvemos directo a la cámara; en lector, el foco se recupera solo.
    setScanning((prev) => (modo === 'camara' ? true : prev))
  }, [modo])

  // Atajos de accesibilidad: Alt+C → cámara, Alt+L → lector.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!e.altKey || e.ctrlKey || e.metaKey) return
      const k = e.key.toLowerCase()
      if (k === 'c') { e.preventDefault(); cambiarModo('camara') }
      else if (k === 'l') { e.preventDefault(); cambiarModo('lector') }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [cambiarModo])

  async function fijarPredeterminado() {
    if (guardadoRef.current) return
    guardadoRef.current = true
    const res = await guardarEscanerModoEmpresa(modo)
    if (res.error) { toast.error(res.error); guardadoRef.current = false }
    else toast.success('Predeterminado de la empresa actualizado.')
  }

  /**
   * COLA SIN CONEXIÓN (Fase 7 · punto 28).
   *
   * Vive aquí, en el componente que está montado durante toda la sesión del
   * escáner, y no dentro de ConfirmVisit/ConfirmPromo: esos se desmontan en
   * cuanto el empleado pasa al siguiente coche, y con ellos se iría el bucle
   * de reenvío. Además, dos instancias del hook escribirían sobre el mismo
   * `localStorage` y se pisarían.
   */
  const cola = useColaOffline(
    useCallback(async (p: Pendiente) => {
      const fd = aFormData(p)
      return p.tipo === 'canje'
        ? confirmarCanjePromocion({}, fd)
        : confirmarVisita({}, fd)
    }, [])
  )

  return {
    modo,
    cambiarModo,
    scanning,
    setScanning,
    cliente,
    promoCompra,
    regalo,
    pedido,
    txRecord,
    errorState,
    lectorDetectado,
    pending,
    lookup,
    reader,
    reset,
    scanNext,
    fijarPredeterminado,
    cola,
  }
}
