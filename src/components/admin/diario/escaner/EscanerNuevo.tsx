'use client'

import dynamic from 'next/dynamic'
import { useId, useState } from 'react'
import { Loader2, ScanLine } from 'lucide-react'
import { textoMotivo } from '@/components/scanner/IndicadorCola'
import { useEscaner, type Modo } from '@/components/scanner/useEscaner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { textoDePendientes } from '@/modules/scanner/resultado-nuevo'
import { Resultado } from './piezas'
import { NoSePuede, ResultadoDeOperacion, ResultadoDePedido, ResultadoDePromocion, ResultadoDeRegalo, ResultadoDeVisita, type Sucursal } from './Resultados'

const Camara = dynamic(() => import('@/components/scanner/QRScanner').then((m) => m.QRScanner), { ssr: false, loading: () => <Loader2 className="animate-spin" aria-label="Abriendo la cámara" /> })

const MODOS = [
  ['camara', 'Cámara', 'Apunta al código QR del cliente'],
  ['lector', 'Lector físico', 'USB, Bluetooth o inalámbrico'],
] as const satisfies readonly (readonly [Modo, string, string])[]

const LECTOR = { ready: 'Lector listo', listening: 'Recibiendo código', received: 'Código recibido' } as const

/** Escanear QR (docs/rediseno · fase 6). Lee, busca y registra con lo mismo que el escáner de siempre (`useEscaner`). */
export function EscanerNuevo({
  sucursales,
  modoDefault,
  puedeConfigurar,
  puedeVerClientes,
  children,
}: {
  sucursales: Sucursal[]
  modoDefault: Modo
  puedeConfigurar: boolean
  puedeVerClientes: boolean
  /** Las visitas de hoy: solo se ven sin un resultado en pantalla. */
  children?: React.ReactNode
}) {
  const e = useEscaner(modoDefault)
  const { modo, cola } = e
  const { inputRef, handleBlur, status } = e.reader
  const nombreDelModo = useId()
  const [quitando, setQuitando] = useState<string | null>(null)

  const salidas = {
    alVolver: e.reset,
    alSeguir: () => {
      e.reset()
      if (modo === 'camara') e.setScanning(true)
    },
  }

  if (e.txRecord) return <ResultadoDeOperacion key={e.txRecord.info.id} tx={e.txRecord.info} esQrUsado={e.txRecord.esQrUsado} {...salidas} />
  if (e.promoCompra) return <ResultadoDePromocion key={e.promoCompra.qrTokenId} compra={e.promoCompra} sucursales={sucursales} {...salidas} />
  if (e.pedido) return <ResultadoDePedido key={e.pedido.token} pedido={e.pedido} {...salidas} />
  if (e.regalo) return <ResultadoDeRegalo key={e.regalo.qrTokenId} regalo={e.regalo} {...salidas} />
  if (e.cliente) return <ResultadoDeVisita key={e.cliente.qrTokenId ?? e.cliente.clienteId} cliente={e.cliente} sucursales={sucursales} encolar={cola.encolar} puedeVerClientes={puedeVerClientes} {...salidas} />
  if (e.errorState) return <NoSePuede codigo={e.errorState.code} mensaje={e.errorState.message} {...salidas} />

  const porQuitar = cola.cola.find((p) => p.id === quitando)
  if (porQuitar) {
    const cerrar = () => setQuitando(null)
    return (
      <Resultado titulo="¿Quitar de la lista?" alVolver={cerrar}>
        <section className="emp-k emp-form">
          <p>
            {porQuitar.etiqueta ?? 'Este canje'}: {textoMotivo(porQuitar.motivo)}. Si lo quitas, no se vuelve a enviar.
          </p>
          <Button
            variant="destructive"
            className="emp-cta"
            data-peligro
            onClick={() => {
              cola.descartar(porQuitar.id)
              cerrar()
            }}
          >
            Sí, quitar de la lista
          </Button>
          <Button variant="secondary" className="emp-cta" onClick={cerrar}>
            No, volver
          </Button>
        </section>
      </Resultado>
    )
  }

  const pendientes = cola.resumen.pendientes + cola.resumen.enviando
  const descartadas = cola.cola.filter((p) => p.estado === 'descartada')
  return (
    <div className="emp-pantalla">
      <div className="emp-cab">
        <h1>Escanear QR</h1>
      </div>
      <div className="emp-cols">
        <section className="emp-k" aria-label="Leer un código">
          <form
            className="emp-lista"
            onSubmit={(ev) => {
              ev.preventDefault()
              e.lookup(String(new FormData(ev.currentTarget).get('codigo') ?? ''))
            }}
          >
            <label className="emp-fl">
              Código del cliente
              <Input name="codigo" required autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="El que está debajo de su QR" />
            </label>
            <Button type="submit" className="emp-cta" disabled={e.pending} aria-busy={e.pending}>
              {e.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Validar
            </Button>
          </form>
          <div className="emp-visor" data-abierto={e.scanning || undefined}>
            {e.scanning && modo === 'camara' ? <Camara onScan={e.lookup} onUseReader={() => e.cambiarModo('lector')} /> : e.pending ? <Loader2 className="animate-spin" aria-label="Validando" /> : <ScanLine aria-hidden />}
          </div>
          <p className="emp-mut">Usa la cámara o un lector. Si se va el internet, la visita se guarda y se envía después.</p>
        </section>

        <div className="emp-lista">
          <section className="emp-k">
            <h2>Cómo escaneas</h2>
            <fieldset className="emp-ops">
              <legend>Modo de escaneo</legend>
              {MODOS.map(([clave, titulo, detalle]) => (
                <label key={clave} className="emp-op">
                  <input type="radio" name={nombreDelModo} className="sr-only" checked={modo === clave} onChange={() => e.cambiarModo(clave)} />
                  <b>{titulo}</b>
                  {detalle}
                </label>
              ))}
            </fieldset>
            {puedeConfigurar ? (
              <Button type="button" variant="link" className="emp-lnk emp-volver" onClick={e.fijarPredeterminado}>
                Usar «{modo === 'camara' ? 'Cámara' : 'Lector físico'}» para todo el negocio
              </Button>
            ) : null}
            {puedeVerClientes ? (
              <form action="/admin/clientes">
                <label className="emp-fl">
                  Buscar sin QR
                  <Input type="search" name="q" required placeholder="Nombre, teléfono o correo" autoComplete="off" />
                </label>
              </form>
            ) : null}
          </section>
          {modo === 'camara' ? (
            <Button className="emp-cta" onClick={() => e.setScanning(!e.scanning)}>
              {e.scanning ? 'Detener cámara' : 'Abrir cámara'}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="emp-cols">
        <section className="emp-k">
          <h2>Lector físico</h2>
          {/* Solo guarda el foco para que una lectura no se pierda: la captura de verdad está en la ventana. */}
          <input ref={inputRef} type="text" inputMode="none" autoComplete="off" spellCheck={false} aria-label="Captura del lector físico" onBlur={handleBlur} className="sr-only" />
          <ul>
            <li className="emp-li">
              <span role="status">
                <b>{e.pending ? 'Validando' : LECTOR[status]}</b>
                <small>Recibe el código solo. Atajo: Alt + L</small>
              </span>
              {e.lectorDetectado ? <Badge variant="success">Conectado</Badge> : modo === 'lector' ? <Badge variant="secondary">Esperando</Badge> : null}
            </li>
            {cola.disponible && (pendientes > 0 || !cola.enLinea) ? (
              <li className="emp-li" data-varios={cola.enLinea || undefined}>
                <span role="status">
                  <b>{cola.enLinea ? 'Por enviar' : 'Sin internet'}</b>
                  <small>{textoDePendientes(pendientes, cola.enLinea)}</small>
                </span>
                {pendientes > 0 ? <Badge variant="warning">Pendiente</Badge> : null}
                {pendientes > 0 && cola.enLinea ? (
                  <span className="emp-acciones">
                    <Button variant="secondary" onClick={cola.reintentarAhora}>
                      Enviar ahora
                    </Button>
                  </span>
                ) : null}
              </li>
            ) : null}
            {descartadas.map((p) => (
              <li key={p.id} className="emp-li" data-varios>
                <span>
                  <b>{p.etiqueta ?? (p.tipo === 'visita' ? 'Visita' : 'Canje')}</b>
                  <small>No se envió: {textoMotivo(p.motivo)}</small>
                </span>
                <Badge variant="destructive">Falló</Badge>
                <span className="emp-acciones">
                  <Button variant="link" className="emp-peligro" onClick={() => setQuitando(p.id)}>
                    Quitar de la lista
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </section>
        {children}
      </div>
    </div>
  )
}
