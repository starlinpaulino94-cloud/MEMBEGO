'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { IMAGENES_ACEPTADAS, motivoParaNoSubir, subirImagenDeCatalogo } from '@/components/catalogo/subir-imagen'
import { FotoProducto } from '@/components/cliente/inicio-nuevo/FotoProducto'
import { EditorDeImagen } from '@/components/imagen/editor-a-demanda'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DeleteButton } from '@/components/ui/delete-button'
import { FORMATOS, type Encuadre } from '@/lib/imagen/formatos'
import { eliminarImagenCatalogo, ponerPortadaCatalogo, reencuadrarImagenCatalogo } from '@/modules/catalog/actions'

/** El botón que abre el archivo y deja encuadrarlo antes de nada. Qué se hace con la foto lo decide quien lo usa. */
export function ElegirFoto({ texto, confirmar, procesando = false, onFoto }: { texto: string; confirmar: string; procesando?: boolean; onFoto: (archivo: File, encuadre: Encuadre) => void | Promise<unknown> }) {
  const entrada = useRef<HTMLInputElement>(null)
  const [elegida, setElegida] = useState<{ archivo: File; url: string } | null>(null)
  const cerrar = () => {
    if (elegida) URL.revokeObjectURL(elegida.url)
    setElegida(null)
    if (entrada.current) entrada.current.value = ''
  }
  return (
    <>
      <input
        ref={entrada}
        type="file"
        accept={IMAGENES_ACEPTADAS.join(',')}
        className="hidden"
        onChange={(e) => {
          const archivo = e.target.files?.[0]
          if (!archivo) return
          const motivo = motivoParaNoSubir(archivo)
          if (motivo) return void toast.error(motivo)
          setElegida({ archivo, url: URL.createObjectURL(archivo) })
        }}
      />
      <Button type="button" variant="secondary" className="emp-cta" disabled={procesando} aria-busy={procesando} onClick={() => entrada.current?.click()}>
        {procesando ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {texto}
      </Button>
      {elegida ? (
        <EditorDeImagen
          key={elegida.url}
          open
          onOpenChange={(abierto) => {
            if (!abierto) cerrar()
          }}
          fuente={elegida.url}
          formato={FORMATOS.catalogo}
          textoConfirmar={confirmar}
          procesando={procesando}
          onConfirmar={(encuadre) => void Promise.resolve(onFoto(elegida.archivo, encuadre)).then(cerrar)}
        />
      ) : null}
    </>
  )
}

/** En un producto que ya existe, la foto sube en cuanto se encuadra. */
export function SubirFoto({ itemId, texto }: { itemId: string; texto: string }) {
  const router = useRouter()
  const [subiendo, setSubiendo] = useState(false)
  return (
    <ElegirFoto
      texto={texto}
      confirmar="Subir foto"
      procesando={subiendo}
      onFoto={async (archivo, encuadre) => {
        setSubiendo(true)
        const error = await subirImagenDeCatalogo(itemId, archivo, encuadre)
        setSubiendo(false)
        if (error) return void toast.error(error)
        toast.success('Foto subida.')
        router.refresh()
      }}
    />
  )
}

export interface FotoDelProducto {
  id: string
  url: string | null
  /** El original, para poder encuadrarla otra vez. */
  originalUrl: string | null
  crop: Encuadre | null
}

export function ListaDeFotos({ nombre, fotos, editable }: { nombre: string; fotos: readonly FotoDelProducto[]; editable: boolean }) {
  const router = useRouter()
  const [pendiente, empezar] = useTransition()
  const [encuadrando, setEncuadrando] = useState<FotoDelProducto | null>(null)
  const hacer = (accion: () => Promise<{ ok: true } | { ok: false; error: string }>, bien: string) =>
    empezar(async () => {
      const r = await accion()
      if (!r.ok) return void toast.error(r.error)
      toast.success(bien)
      setEncuadrando(null)
      router.refresh()
    })
  return (
    <>
      <ul className="emp-fotos">
        {fotos.map((f, i) => (
          <li key={f.id}>
            <FotoProducto src={f.url} nombre={`${nombre}, foto ${i + 1}`} sizes="(max-width: 640px) 90vw, 240px" className="emp-foto" />
            <span className="emp-acciones">
              {i === 0 ? (
                <Badge variant="secondary">Portada</Badge>
              ) : editable ? (
                <Button type="button" variant="secondary" disabled={pendiente} onClick={() => hacer(() => ponerPortadaCatalogo(f.id), 'Portada cambiada.')}>
                  Hacer portada
                </Button>
              ) : null}
              {editable && f.originalUrl ? (
                <Button type="button" variant="secondary" disabled={pendiente} onClick={() => setEncuadrando(f)}>
                  Encuadrar
                </Button>
              ) : null}
              {editable ? (
                <span className="emp-quitar">
                  <DeleteButton
                    label={`Quitar la imagen ${i + 1}`}
                    title="¿Quitar la imagen?"
                    description="Se borra de este producto."
                    confirmText="Quitar la imagen"
                    successMessage="Imagen quitada."
                    size="default"
                    action={async () => {
                      const r = await eliminarImagenCatalogo(f.id)
                      if (!r.ok) return { error: r.error }
                      router.refresh()
                    }}
                  >
                    Quitar la imagen
                  </DeleteButton>
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      {encuadrando ? (
        <EditorDeImagen
          key={encuadrando.id}
          open
          onOpenChange={(abierto) => {
            if (!abierto) setEncuadrando(null)
          }}
          fuente={encuadrando.originalUrl ?? ''}
          formato={FORMATOS.catalogo}
          encuadreInicial={encuadrando.crop}
          textoConfirmar="Guardar encuadre"
          procesando={pendiente}
          onConfirmar={(encuadre) => hacer(() => reencuadrarImagenCatalogo(encuadrando.id, encuadre), 'Encuadre guardado.')}
        />
      ) : null}
    </>
  )
}
