'use client'

import dynamic from 'next/dynamic'

/** El editor de encuadre solo hace falta cuando alguien elige una foto: se descarga entonces y no con cada página que puede subir una. */
export const EditorDeImagen = dynamic(() => import('./EditorDeImagen').then((m) => m.EditorDeImagen), { ssr: false })
