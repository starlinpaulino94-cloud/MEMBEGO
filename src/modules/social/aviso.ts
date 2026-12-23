/** Lo que se dice junto a «Seguir»: seguir une, y la empresa pasa a ver estos datos (decisión 0.1). */
export const avisoAlSeguir = (empresa?: string) =>
  `Al seguir ${empresa ? `a ${empresa}` : 'un negocio'} te unes a sus clientes: podrá ver tu nombre, teléfono y correo.`

/** Lo mismo en el registro por el enlace de una empresa: registrarse allí ya la sigue. */
export const avisoAlRegistrarse = (empresa?: string) =>
  `Al registrarte sigues a ${empresa ?? 'este negocio'}: podrá ver tu nombre, teléfono y correo.`
