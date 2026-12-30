// Datos de ejemplo y reglas que comparten las tres partes de la demo.
const DIA = 864e5;
const enDias = n => new Date(Date.now() + n * DIA).toLocaleDateString('es-DO', { day: 'numeric', month: 'short' });

function datosIniciales() {
  return {
    cats: [
      { id: 'comida', n: 'Comida', img: 'burger', f: '#7A2A0C' }, { id: 'belleza', n: 'Belleza', img: 'serum', f: '#3E4A2C' }, { id: 'autos', n: 'Autos', img: 'lavado', f: '#8E1420' },
      { id: 'moda', n: 'Moda', img: 'moda', f: '#7B5A3E' }, { id: 'hogar', n: 'Hogar', img: 'licuadora', f: '#2F7D63' }, { id: 'tecno', n: 'Tecno', img: 'celular', f: '#C2410C' },
      { id: 'salidas', n: 'Salidas', img: 'tortuga2', f: '#045E86' }, { id: 'regalos', n: 'Regalos', img: 'ramo', f: '#9C2F4F' }
    ],
    emps: [
      { id: 'ct', n: 'CARTOWN Wash', i: 'CT', col: '#8E1420', cov: 'auto', cat: 'autos', ciu: 'Bávaro', est: 'activa', desc: 'Lavado, detallado y accesorios para tu carro.', envio: 150, r: 4.7, hor: 'Lunes a sábado, 8:00 a. m. a 6:00 p. m.', apps: ['carwash', 'citas'], esc: 1, cobros: ['Efectivo', 'Transferencia', 'Tarjeta'], equipo: [['Luis Peña', 'Gerente'], ['Karina Díaz', 'Caja'], ['Pedro Mota', 'Escáner']], suc: ['Bávaro', 'Verón'] },
      { id: 'fo', n: 'El Fogón', i: 'EF', col: '#B4430C', cov: 'horno', cat: 'comida', ciu: 'Bávaro', est: 'activa', desc: 'Pizzas al horno de leña, hamburguesas y alitas.', envio: 100, r: 4.8, hor: 'Todos los días, 11:00 a. m. a 10:00 p. m.', apps: ['caja'], esc: 1.4, cobros: ['Efectivo', 'Tarjeta'], equipo: [['Ana Reyes', 'Gerente']], suc: ['Bávaro'] },
      { id: 'b2', n: 'Barbería 27', i: '27', col: '#1C2B2A', cov: 'salon', cat: 'belleza', ciu: 'Verón', est: 'activa', desc: 'Cortes, barba y equipos para cuidarte en casa.', envio: 120, r: 4.9, hor: 'Martes a domingo, 9:00 a. m. a 8:00 p. m.', apps: ['citas'], esc: .6, cobros: ['Efectivo', 'Transferencia'], equipo: [['Joel Cruz', 'Gerente']], suc: ['Verón'] },
      { id: 'lo', n: 'Café Loma', i: 'CL', col: '#5A3218', cov: 'barra', cat: 'comida', ciu: 'Bávaro', est: 'activa', desc: 'Café de montaña tostado cada semana.', envio: 100, r: 4.6, hor: 'Lunes a sábado, 7:00 a. m. a 5:00 p. m.', apps: [], esc: .4, cobros: ['Efectivo', 'Transferencia'], equipo: [['Marcos Gil', 'Gerente']], suc: ['Bávaro'] },
      { id: 'pf', n: 'Lino Boutique', i: 'LB', col: '#7B5A3E', cov: 'perchero', cat: 'moda', ciu: 'Bávaro', est: 'activa', desc: 'Ropa fresca y zapatos para todos los días.', envio: 150, r: 4.5, hor: 'Lunes a sábado, 9:00 a. m. a 7:00 p. m.', apps: ['inventario'], esc: .9, cobros: ['Efectivo', 'Transferencia', 'Tarjeta'], equipo: [['Rosa Mejía', 'Gerente']], suc: ['Bávaro'] },
      { id: 'te', n: 'Tecno Bávaro', i: 'TB', col: '#C2410C', cov: 'monitor', cat: 'tecno', ciu: 'Bávaro', est: 'activa', desc: 'Celulares, laptops y accesorios con garantía.', envio: 150, r: 4.4, hor: 'Lunes a sábado, 9:00 a. m. a 7:00 p. m.', apps: [], esc: .8, cobros: ['Efectivo', 'Transferencia', 'Tarjeta'], equipo: [['Iván Soto', 'Gerente']], suc: ['Bávaro'] },
      { id: 'ho', n: 'Hogar Caribe', i: 'HC', col: '#2F7D63', cov: 'electro', cat: 'hogar', ciu: 'Bávaro', est: 'activa', desc: 'Electrodomésticos para una casa más fácil.', envio: 200, r: 4.6, hor: 'Lunes a sábado, 9:00 a. m. a 7:00 p. m.', apps: ['inventario'], esc: 1.1, cobros: ['Efectivo', 'Transferencia', 'Tarjeta'], equipo: [['Nelson Báez', 'Gerente']], suc: ['Bávaro'] },
      { id: 'pc', n: 'Piel Clara', i: 'PC', col: '#3E4A2C', cov: 'serum', cat: 'belleza', ciu: 'Bávaro', est: 'activa', desc: 'Cuidado de la piel y maquillaje.', envio: 120, r: 4.8, hor: 'Lunes a sábado, 9:00 a. m. a 6:00 p. m.', apps: [], esc: .5, cobros: ['Efectivo', 'Transferencia', 'Tarjeta'], equipo: [['Diana Mora', 'Gerente']], suc: ['Bávaro'] },
      { id: 'ma', n: 'Mar Adentro', i: 'MA', col: '#045E86', cov: 'arrecife', cat: 'salidas', ciu: 'Cabeza de Toro', est: 'activa', desc: 'Buceo y snorkel con guías certificados.', envio: 0, r: 4.9, hor: 'Todos los días, 8:00 a. m. a 5:00 p. m.', apps: ['excursiones', 'citas'], esc: 1.6, cobros: ['Efectivo', 'Transferencia', 'Tarjeta'], equipo: [['Omar Rijo', 'Gerente']], suc: ['Cabeza de Toro'] },
      { id: 'fl', n: 'Flores del Este', i: 'FE', col: '#9C2F4F', cov: 'flores', cat: 'regalos', ciu: 'Bávaro', est: 'activa', desc: 'Ramos frescos con entrega el mismo día.', envio: 150, r: 4.9, hor: 'Todos los días, 8:00 a. m. a 6:00 p. m.', apps: [], esc: .3, cobros: ['Efectivo', 'Transferencia', 'Tarjeta'], equipo: [['Laura Then', 'Gerente']], suc: ['Bávaro'] },
      { id: 'da', n: 'Dulces Ana', i: 'DA', col: '#7A3B2E', cov: 'dulces', cat: 'comida', ciu: 'Verón', est: 'pendiente', desc: 'Bizcochos y postres por encargo.', envio: 120, r: 0, hor: 'Lunes a viernes, 9:00 a. m. a 5:00 p. m.', apps: [], esc: 0, cobros: ['Transferencia'], equipo: [['Ana Luisa Vargas', 'Dueña']], suc: ['Verón'] },
      { id: 'gp', n: 'Gym Power', i: 'GP', col: '#22262B', cov: 'gym', cat: 'belleza', ciu: 'Bávaro', est: 'pendiente', desc: 'Gimnasio con planes mensuales.', envio: 0, r: 0, hor: 'Todos los días, 6:00 a. m. a 10:00 p. m.', apps: [], esc: 0, cobros: ['Efectivo'], equipo: [['Raúl Peña', 'Dueño']], suc: ['Bávaro'] }
    ],
    prods: [
      { id: 'tort', e: 'ma', n: 'Buceo con tortugas', cat: 'salidas', pr: 3800, img: 'tortuga2', im2: ['tortuga', 'arrecife'], srv: 1, d: 'Dos horas en el arrecife con guía, equipo completo y fotos. No necesitas experiencia.', r: 4.9, nr: 204 },
      { id: 'pizza', e: 'fo', n: 'Pizza familiar de pepperoni', cat: 'comida', pr: 700, img: 'pizza', im2: ['horno'], st: 60, d: 'Ocho pedazos, masa hecha en casa y horno de leña.', r: 4.8, nr: 345 },
      { id: 'moch', e: 'pf', n: 'Jeans rectos de tiro alto', cat: 'moda', pr: 1950, img: 'jeans', st: 12, op: ['26', '28', '30', '32'], d: 'Algodón con un poco de elasticidad. No pierde la forma.', r: 4.4, nr: 89 },
      { id: 'licu', e: 'ho', n: 'Licuadora personal', cat: 'hogar', pr: 2450, img: 'licuadora', st: 21, op: ['Menta', 'Negro', 'Blanco'], d: 'Licúa y llévate el mismo vaso. Motor de 300 W.', r: 4.7, nr: 158 },
      { id: 'lavp', e: 'ct', n: 'Lavado premium', cat: 'autos', pr: 850, img: 'lavado', im2: ['sol'], srv: 1, d: 'Lavado por fuera y por dentro, aspirado y brillo de gomas. Dura una hora.', r: 4.8, nr: 291 },
      { id: 'serum', e: 'pc', n: 'Sérum facial de noche', cat: 'belleza', pr: 1650, img: 'serum', st: 16, d: 'Aceites ligeros que hidratan mientras duermes.', r: 4.8, nr: 76 },
      { id: 'mofo', e: 'fo', n: 'Alitas BBQ, 12 unidades', cat: 'comida', pr: 550, img: 'alitas', st: 40, d: 'Salsa de la casa, con papas o tostones.', r: 4.7, nr: 164 },
      { id: 'tenis', e: 'pf', n: 'Vestido de lino', cat: 'moda', pr: 3900, img: 'vestido', im2: ['vestido2'], st: 9, op: ['XS', 'S', 'M', 'L'], d: 'Fresco, con lazo en la cintura. Se lava a mano.', r: 4.7, nr: 138 },
      { id: 'ramo', e: 'fl', n: 'Ramo de temporada', cat: 'regalos', pr: 1800, img: 'ramo', im2: ['flores'], st: 11, d: 'Flores frescas del día con tarjeta escrita a mano.', r: 4.9, nr: 97 },
      { id: 'aud', e: 'te', n: 'Celular de 6.1 pulgadas, 128 GB', cat: 'tecno', pr: 24500, img: 'celular', st: 7, op: ['Naranja', 'Negro'], d: 'Doble cámara y batería para todo el día. Un año de garantía.', r: 4.5, nr: 126 },
      { id: 'corte', e: 'b2', n: 'Corte de cabello', cat: 'belleza', pr: 500, img: 'corte', im2: ['salon'], srv: 1, d: 'Corte a tu gusto con lavado incluido.', r: 4.9, nr: 430 },
      { id: 'burg', e: 'fo', n: 'Hamburguesa doble con queso', cat: 'comida', pr: 480, img: 'burger', st: 50, d: 'Carne a la parrilla, queso derretido y papas.', r: 4.8, nr: 217 },
      { id: 'frei', e: 'ho', n: 'Freidora de aire, 4 litros', cat: 'hogar', pr: 5900, img: 'freidora', st: 8, d: 'Cocina crujiente casi sin aceite. Pantalla digital.', r: 4.6, nr: 143 },
      { id: 'cera', e: 'ct', n: 'Aspiradora inalámbrica', cat: 'autos', pr: 4200, img: 'aspiradora', st: 18, d: 'Liviana y potente, para el carro y la casa. 40 minutos de batería.', r: 4.7, nr: 38 },
      { id: 'crema', e: 'pc', n: 'Crema corporal de caléndula', cat: 'belleza', pr: 780, img: 'crema', st: 14, d: 'Para piel seca, se absorbe rápido.', r: 4.6, nr: 121 },
      { id: 'cafe', e: 'lo', n: 'Café en grano, 1 libra', cat: 'comida', pr: 500, img: 'cafe', im2: ['latte'], st: 80, d: 'Tueste medio de Jarabacoa, en grano o molido.', r: 4.7, nr: 253 },
      { id: 'tuli', e: 'fl', n: 'Tulipanes, 12 tallos', cat: 'regalos', pr: 1450, img: 'tulipanes', st: 6, d: 'Llegan cerrados para que duren más.', r: 4.8, nr: 41 },
      { id: 'inte', e: 'ct', n: 'Limpieza de interior', cat: 'autos', pr: 1900, img: 'interior', srv: 1, d: 'Asientos, techo y alfombras con vapor. Toma tres horas.', r: 4.8, nr: 64 },
      { id: 'espr', e: 'lo', n: 'Cafetera espresso automática', cat: 'hogar', pr: 28900, img: 'espresso', st: 3, d: 'Muele el grano y prepara espresso con un toque.', r: 4.8, nr: 22 },
      { id: 'taco', e: 'pf', n: 'Tacones destalonados', cat: 'moda', pr: 2700, img: 'tacones', st: 10, op: ['36', '37', '38', '39'], d: 'Tacón de 5 cm, cómodos para todo el día.', r: 4.5, nr: 47 },
      { id: 'poma', e: 'b2', n: 'Máquina para barba', cat: 'belleza', pr: 2900, img: 'maquina', st: 25, d: 'Veinte niveles de corte y una hora de batería.', r: 4.9, nr: 112 },
      { id: 'lapt', e: 'te', n: 'Laptop de 14 pulgadas', cat: 'tecno', pr: 46900, img: 'laptop', st: 4, d: '16 GB de memoria y 512 GB de disco.', r: 4.6, nr: 58 },
      { id: 'cama', e: 'fo', n: 'Camarones al sartén', cat: 'comida', pr: 890, img: 'camarones', st: 20, d: 'Con vegetales y ajo, servidos en hierro caliente.', r: 4.8, nr: 83 },
      { id: 'gafa', e: 'pf', n: 'Gafas de sol ámbar', cat: 'moda', pr: 1250, img: 'gafas', st: 15, d: 'Lente degradado con protección UV.', r: 4.6, nr: 71 },
      { id: 'robo', e: 'ho', n: 'Aspiradora robot', cat: 'hogar', pr: 13900, img: 'robot', st: 5, d: 'Limpia sola y vuelve a su base a cargar.', r: 4.5, nr: 66 },
      { id: 'labi', e: 'pc', n: 'Labial mate', cat: 'belleza', pr: 650, img: 'labial', st: 30, op: ['Rosa seco', 'Rojo', 'Nude'], d: 'Color intenso que no reseca.', r: 4.7, nr: 190 },
      { id: 'blaz', e: 'pf', n: 'Blazer camel', cat: 'moda', pr: 4600, img: 'blazer', st: 6, op: ['S', 'M', 'L'], d: 'Corte recto con forro ligero.', r: 4.7, nr: 33 },
      { id: 'motor', e: 'ct', n: 'Limpieza de motor', cat: 'autos', pr: 950, img: 'motor', srv: 1, d: 'Limpieza al vapor, segura para las partes eléctricas.', r: 4.5, nr: 47 },
      { id: 'croi', e: 'lo', n: 'Croissants, caja de 6', cat: 'comida', pr: 420, img: 'croissant', st: 18, d: 'Salen del horno a las 7 y a las 3.', r: 4.8, nr: 88 },
      { id: 'moni', e: 'te', n: 'Monitor de 27 pulgadas', cat: 'tecno', pr: 13500, img: 'monitor', st: 6, d: 'Resolución QHD y base ajustable.', r: 4.6, nr: 39 },
      { id: 'aban', e: 'ho', n: 'Abanico de pedestal', cat: 'hogar', pr: 2900, img: 'abanico', st: 17, d: 'Tres velocidades y casi sin ruido.', r: 4.4, nr: 72 },
      { id: 'kit', e: 'b2', n: 'Kit de corte 9 en 1', cat: 'belleza', pr: 3600, img: 'kit', st: 9, d: 'Para cabello, barba y cuerpo, con todos los peines.', r: 4.8, nr: 54 },
      { id: 'llan', e: 'ct', n: 'Brillo de aros y gomas', cat: 'autos', pr: 600, img: 'llanta', srv: 1, d: 'Limpieza profunda de aros y goma negra por semanas.', r: 4.7, nr: 52 }
    ],
    ofs: [
      { id: 1, t: 'desc', p: 'cera', v: 20, q: 'todos', h: 6, on: 1, vd: 44 }, { id: 2, t: 'desc', p: 'cafe', v: 15, q: 'todos', h: 3, on: 1, vd: 71 },
      { id: 3, t: 'desc', p: 'aud', v: 23, q: 'todos', h: 9, on: 1, vd: 83 }, { id: 4, t: '2x1', p: 'labi', v: 0, q: 'todos', h: 4, on: 1, vd: 38 },
      { id: 5, t: 'cupo', p: 'pizza', v: 399, costo: 350, cant: 100, vend: 62, q: 'todos', h: 12, on: 1 }, { id: 6, t: 'desc', p: 'licu', v: 30, q: 'todos', h: 5, on: 1, vd: 56 }, { id: 7, t: 'desc', p: 'moch', v: 18, q: 'todos', h: 5, on: 1, vd: 29 }
    ],
    planes: [
      { id: 'pl1', e: 'ct', n: 'Plan mensual', img: 'sol', pr: 1600, us: 4, un: 'lavados', inc: ['4 lavados al mes', '10 % menos en todo lo demás'] },
      { id: 'pl2', e: 'ct', n: 'Plan SUV', img: 'auto', pr: 2400, us: 6, un: 'lavados', inc: ['6 lavados al mes para SUV', '10 % menos en todo lo demás'] },
      { id: 'pl3', e: 'b2', n: 'Siempre al día', img: 'corte', pr: 900, us: 2, un: 'cortes', inc: ['2 cortes al mes', '10 % menos en productos'] },
      { id: 'pl4', e: 'lo', n: 'Café diario', img: 'latte', pr: 1200, us: 20, un: 'cafés', inc: ['20 cafés al mes', '10 % menos en granos y cafeteras'] },
      { id: 'pl5', e: 'fo', n: 'Club del Fogón', img: 'pizza', pr: 500, us: 1, un: 'postres gratis', inc: ['Un postre gratis al mes', '10 % menos en cada pedido'] }
    ],
    mems: [{ plan: 'pl1', q: 2, ven: 18 }],
    promos: [{ id: 'seg', e: 'ct', img: 'sol', t: 'Tu segundo lavado al 50 %', d: 'En tu segunda visita pagas la mitad del lavado. Obtén el cupón y muéstralo en el local.', h: 15 }],
    cups: [{ id: 'C-4821', t: 'Postre gratis', e: 'fo', ven: 9, us: 0 }, { id: 'C-3307', t: 'RD$100 en tu próxima compra', e: 'pf', ven: 20, us: 0 }],
    port: [
      { id: 1, t: 'Tu segundo lavado al 50 %', img: 'sol', e: 'ct', d: 'En tu segunda visita', b: 'Obtener', f: '#B4540F', go: ['promo', 'seg'], on: 1 },
      { id: 2, t: 'Nada con tortugas este sábado', img: 'tortuga', e: 'ma', d: 'RD$3,800 por persona', b: 'Reservar', f: '#045E86', go: ['producto', 'tort'], on: 1 },
      { id: 3, t: 'Pizza familiar del horno a tu casa', img: 'horno', e: 'fo', d: 'RD$399, antes RD$700', b: 'Pedir', f: '#7A2A0C', go: ['producto', 'pizza'], on: 1 },
      { id: 4, t: 'Batidos para llevar', img: 'licuadora', cl: 1, e: 'ho', d: 'RD$1,715, antes RD$2,450', b: 'Ver', f: '#A9DCC6', go: ['producto', 'licu'], on: 1 },
      { id: 5, t: 'Flores que llegan hoy', img: 'flores', e: 'fl', d: 'Desde RD$1,450', b: 'Ver tienda', f: '#1F5F78', go: ['tienda', 'fl'], on: 1 }
    ],
    cart: DESDE.map(i => ({ ...i })), carv: 1, tarjs: [{ m: 'Visa', n: '4242' }],
    peds: [
      { id: 1048, e: 'lo', its: [{ p: 'cafe', q: 2, pr: 425 }], ent: 'casa', env: 100, pago: 'Efectivo', est: 'camino', cli: 'Marta Pérez', f: 'Hoy, 9:12 a. m.' },
      { id: 1047, e: 'ct', its: [{ p: 'lavp', q: 1, pr: 850 }], ent: 'cita', env: 0, pago: 'Efectivo', est: 'nuevo', cli: 'José Ramírez', f: 'Hoy, 8:55 a. m.', cita: 'Hoy, 3:00 p. m.' },
      { id: 1046, e: 'ct', its: [{ p: 'cera', q: 1, pr: 3360 }], ent: 'recoger', env: 0, pago: 'Transferencia', est: 'prep', cli: 'Elena Santos', f: 'Hoy, 8:30 a. m.' },
      { id: 1045, e: 'fo', its: [{ p: 'pizza', q: 2, pr: 399 }], ent: 'casa', env: 100, pago: 'Efectivo', est: 'nuevo', cli: 'Luis Tavárez', f: 'Hoy, 8:10 a. m.' },
      { id: 1041, e: 'pc', its: [{ p: 'labi', q: 2, pr: 325 }], ent: 'recoger', env: 0, pago: 'Efectivo', est: 'ok', cli: 'Marta Pérez', f: 'Ayer' },
      { id: 1039, e: 'pf', its: [{ p: 'moch', q: 1, pr: 1950 }], ent: 'casa', env: 150, pago: 'Transferencia', est: 'ok', cli: 'Carla Núñez', f: 'Ayer', rec: 1 },
      { id: 1036, e: 'ct', its: [{ p: 'motor', q: 1, pr: 950 }], ent: 'cita', env: 0, pago: 'Efectivo', est: 'ok', cli: 'Elena Santos', f: enDias(-2), cita: enDias(-2) }
    ],
    res: [
      { p: 'cera', c: 'Rosa M.', n: 5, t: 'Recoge la arena de la playa en una pasada.' }, { p: 'cera', c: 'Julio P.', n: 4, t: 'Buena batería. El depósito podría ser más grande.' },
      { p: 'pizza', c: 'Carla N.', n: 5, t: 'Llegó caliente y con el borde crujiente.' }, { p: 'lavp', c: 'Elena S.', n: 5, t: 'Muy detallados con el interior.' }, { p: 'aud', c: 'Iván R.', n: 4, t: 'La cámara sorprende y la batería dura.' }, { p: 'tort', c: 'Paola G.', n: 5, t: 'Vimos tres tortugas. El guía muy atento.' }, { p: 'licu', c: 'Nicole V.', n: 5, t: 'La llevo al gimnasio todos los días.' }
    ],
    recs: [{ id: 1, ped: 1039, m: 'Los jeans llegaron con el cierre roto.', cli: 'Carla Núñez', est: 'abierto' }],
    citas: [{ p: 'corte', c: enDias(3) + ', 10:00 a. m.', est: 'Confirmada' }],
    favs: ['tenis', 'frei', 'tort'], sig: ['ct', 'lo'],
    dirs: [{ n: 'Casa', d: 'Calle Los Corales 12, Bávaro' }, { n: 'Trabajo', d: 'Plaza Brisas, local 8' }], dir: 0,
    avs: [{ t: 'Tu café va en camino', d: 'Hoy, 9:40 a. m.', go: ['pedido', 1048], nv: 1 }, { t: 'Te quedan 2 lavados este mes', d: 'Ayer', go: ['membresias'], nv: 1 }, { t: 'Lino Boutique publicó una oferta', d: enDias(-2), go: ['tienda', 'pf'] }],
    tks: [{ id: 1, a: 'No me llega el código para entrar', de: 'Marta Pérez', est: 'abierto', ms: [['ella', 'Hola, pedí el código dos veces y no llega.']] }, { id: 2, a: 'Quiero cambiar mi número de cuenta', de: 'Café Loma', est: 'abierto', ms: [['ella', 'Necesito actualizar la cuenta donde recibo las transferencias.']] }],
    chat: { 'Elena Santos': [['ella', '¿Mi cera ya está lista?']], 'José Ramírez': [] },
    acs: [{ id: 1, t: 'Cupo Membego', e: 'fo', p: 'pizza', de: '100 a RD$350, se venden a RD$399', est: 'activo' }, { id: 2, t: 'Descuento patrocinado', e: 'ct', p: 'lavp', de: 'Membego paga RD$150 por cupón', tope: 15000, uso: 4200, est: 'activo' }, { id: 3, t: 'Cupo Membego', e: 'pf', p: 'moch', de: '30 a RD$1,300, se venden a RD$1,550', est: 'propuesto' }],
    cola: [{ c: 'Toyota Corolla, gris', s: 'Lavado premium', e: 'Lavando' }, { c: 'Honda CR-V, negra', s: 'Limpieza de motor', e: 'En espera' }, { c: 'Kia Picanto, rojo', s: 'Lavado premium', e: 'En espera' }],
    pros: [{ n: 'Hotel Coral', d: '12 vehículos para lavado semanal', e: 'Contactado' }, { n: 'Rent a car Este', d: 'Pidió precios por flotilla', e: 'Nuevo' }, { n: 'Yanelis Mota', d: 'Escribió por Instagram, quiere el Plan SUV', e: 'Interesado' }, { n: 'Taxi Bávaro', d: '9 carros, espera la propuesta', e: 'Propuesta' }, { n: 'Ramón Sosa', d: 'Flotilla de 12 vehículos', e: 'Ganado' }, { n: 'Carlos Díaz', d: 'Preguntó por los domingos', e: 'Nuevo' }],
    pagada: {}, com: 8, log: [['Hoy, 8:02 a. m.', 'Dulces Ana envió su solicitud'], ['Ayer', 'Se aprobó Tecno Bávaro']], reg: { registro: 1, tarjeta: 1, entrega: 1 }, seq: 1049
  };
}

// ---- Ayudas ----
const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rd = n => 'RD$' + Math.round(n).toLocaleString('en-US');
const D = () => S.db;
const emp = id => D().emps.find(x => x.id === id) || D().emps[0];
const prod = id => D().prods.find(x => x.id === id);
const plan = id => D().planes.find(x => x.id === id);
const img = s => /^data:/.test(s) ? s : (window.FOTO && FOTO[s]) || 'img/' + s + (s === 'logo' ? '.svg' : '.webp');
// Las fotos con fondo blanco se montan sobre un color para que parezcan de estudio.
const BL = { aspiradora: '#E3E7EF', blazer: '#EFE3D3', celular: '#FFE3D1', electro: '#E4EEE9', jeans: '#DDE6F0', laptop: '#E1E7F2', tacones: '#F4E3D6', vestido: '#EDE6DA', monitor: '#E2E9EC' };
const foto = (s, alt = '', x = '') => `<span class="ph ${BL[s] ? 'bl' : ''}" style="background:${BL[s] || '#E9E6EE'}" ${x}><img src="${img(s)}" alt="${e(alt)}" decoding="sync"></span>`;
const av = (m, g) => `<span class="av ${g ? 'g' : ''}" style="background:${m.col}">${e(m.i)}</span>`;
// Si hay una oferta para miembros y otra para todos, al miembro le toca la suya.
const oferta = p => { const l = D().ofs.filter(o => o.p === p.id && o.on && !o.hf); return (soyMiembro(p.e) && l.find(o => o.q === 'miembros')) || l.find(o => (o.q || 'todos') === 'todos'); };
const soyMiembro = id => D().mems.some(m => plan(m.plan)?.e === id);

// Un solo precio para la ficha, el carrito y el pedido.
function precio(p) {
  const o = oferta(p); let a = p.pr, tag = '';
  if (o) {
    if (o.t === 'desc') { a = Math.round(p.pr * (1 - o.v / 100)); tag = `-${o.v} %`; }
    if (o.t === 'monto' || o.t === 'fijo') { a = Math.min(p.pr, o.t === 'fijo' ? o.v : p.pr - o.v); tag = `-${Math.round((1 - a / p.pr) * 100)} %`; }
    if (o.t === 'cupo' || o.t === 'miembro') { a = o.v; tag = o.t === 'cupo' ? 'Precio Membego' : 'Precio de miembro'; }
    if (o.t === '2x1') tag = '2 por 1';
    if (o.t === 'regalo') tag = 'Con regalo';
  }
  const fijo = o && (o.t === 'cupo' || o.t === 'miembro');
  const m = !fijo && soyMiembro(p.e) ? Math.round(a * .9) : a;
  return { a, m, old: a < p.pr ? p.pr : 0, tag, o };
}
// Formas de pago que aceptan todas las tiendas del carrito, y entrega solo si la administración la tiene encendida.
const pagosDe = es => { const l = ['Efectivo', 'Transferencia', 'Tarjeta'].filter(c => (c !== 'Tarjeta' || D().reg.tarjeta) && es.every(k => emp(k).cobros.includes(c))); return l.length ? l : ['Efectivo']; };
const pagoDe = es => { const l = pagosDe(es); return l.includes(S.f.pg) ? S.f.pg : l[0]; };
const entDe = () => D().reg.entrega ? S.f.ent || 'casa' : 'recoger';
const linea = (p, q) => { const x = precio(p); return x.m * (x.o?.t === '2x1' ? Math.ceil(q / 2) : q); };
const totPed = d => d.its.reduce((s, i) => s + i.pr * i.q, 0) + d.env + (d.prop || 0) - (d.dc || 0) - (d.aj?.ok ? d.its.reduce((s, i) => s + i.pr * i.q, 0) - d.aj.v : 0);
// Lo que vende la tienda. Si el descuento es de Membego, la tienda cobra completo.
const vende = d => totPed(d) - d.env - (d.prop || 0) + (d.dm ? d.dc : 0);
const EST = { nuevo: ['Por aceptar', 'a'], prep: ['Preparando', 'v'], camino: ['En camino', 'v'], listo: ['Listo para recoger', 'v'], ok: ['Entregado', 'g'], no: ['Cancelado', 'r'] };
const estado = d => d.ent === 'local' ? `<span class="e ${estL(d)[1]}">${estL(d)[0]}</span>` : `<span class="e ${EST[d.est][1]}">${d.ent === 'cita' && d.est === 'prep' ? 'Cita confirmada' : d.ent === 'cita' && d.est === 'ok' ? 'Realizada' : EST[d.est][0]}</span>`;
const ENT = { casa: 'Entrega a domicilio', recoger: 'Recoge en la tienda', cita: 'Cita en el local', local: 'Come en el local' };

const ICO = {
  pts: '<g fill="currentColor" stroke="none"><circle cx="12" cy="5" r="1.900"/><circle cx="12" cy="12" r="1.900"/><circle cx="12" cy="19" r="1.900"/></g>', lis: '<path d="M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01"/>', arr: '<path d="M6 15l6-6 6 6"/>', reg: '<path d="M4 12h16v8H4zM3 8h18v4H3zM12 8v12M12 8C8 8 7 3.500 9.500 3.500S12 8 12 8zM12 8c4 0 5-4.500 2.500-4.500S12 8 12 8z"/>', tar: '<rect x="3" y="5" width="18" height="14" rx="2.500"/><path d="M3 10h18M7 15h4"/>', ban: '<path d="M4 9l8-5 8 5zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16"/>', bil: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.500"/><path d="M6.500 12h.01M17.500 12h.01"/>',
  cam: '<path d="M3 9a2.500 2.500 0 0 1 2.500-2.500H8L9.500 4h5L16 6.500h2.500A2.500 2.500 0 0 1 21 9v8.500a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 17.500z"/><circle cx="12" cy="13" r="3.600"/>', bas: '<path d="M4 6.500h16M9 6.500V4h6v2.500M6 6.500 7 20h10l1-13.500M10 11v5M14 11v5"/>', fue: '<path stroke="none" d="M12.500 1.500c.6 3.600-1 5.200-2.700 7C8 10.300 5 12.300 5 16a7 7 0 0 0 14 0c0-3.300-1.600-5.700-3.200-7.300-.2 1.600-.8 2.600-1.900 3.200.6-4-.2-7.800-1.400-10.400z"/>',
  casa: '<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/>', cat: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  qr: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M8 8h3v3H8zM13 13h3v3h-3z"/>', car: '<path d="M3 4h2l2.500 11h10L20 7H6"/><circle cx="9" cy="19" r="1.500"/><circle cx="16" cy="19" r="1.500"/>',
  yo: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>', bus: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', camp: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 8H4c0-1 2-2 2-8zM10 20h4"/>',
  mes: '<path d="M3 9h18M6 9l-1.500 10M18 9l1.500 10M12 9v10M9 19h6M8 5h8"/>', pin: '<path d="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>', izq: '<path d="M15 5l-7 7 7 7"/>', der: '<path d="M9 5l7 7-7 7"/>', cor: '<path d="M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', est: '<path d="M12 3l2.800 6 6.200.700-4.600 4.300 1.300 6.300L12 17l-5.700 3.300 1.300-6.300L3 9.700 9.200 9z"/>', ok: '<path d="M4 12l5 6L20 6"/>', mas: '<path d="M12 5v14M5 12h14"/>', rayo: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>', moto: '<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M9 17h6l2-9h-3M4 11h6l2 6"/>', bolsa: '<path d="M5 8h14l1 13H4zM8 8a4 4 0 0 1 8 0"/>', hora: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', aba: '<path d="M6 9l6 6 6-6"/>'
};
const ic = (n, z = 21, lleno) => `<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="${lleno ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICO[n]}</svg>`;

// Dibujo con aspecto de QR; el código escrito debajo es el que se usa en la demo.
function qr(txt) {
  let h = 7, r = ''; for (const c of txt) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const ojo = (x, y) => `<path d="M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5z" fill-rule="evenodd"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3"/>`;
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) { h = (h * 1103515245 + 12345) >>> 0; if ((x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12)) continue; if ((h >>> 16) & 1) r += `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>`; }
  return `<svg viewBox="0 0 21 21" role="img" aria-label="Código ${e(txt)}">${r}${ojo(0, 0)}${ojo(14, 0)}${ojo(0, 14)}</svg>`;
}
const sel = (n, ops, v) => `<select class="in" id="f-${n}" data-f="${n}">${ops.map(([a, b]) => `<option value="${e(a)}" ${String(v) === String(a) ? 'selected' : ''}>${e(b)}</option>`).join('')}</select>`;
const campo = (l, n, v, x = '') => `<label class="fl">${l}<input class="in" id="f-${n}" data-f="${n}" value="${e(v)}" ${x}></label>`;
const fondo = p => BL[p.img] || D().cats.find(c => c.id === p.cat)?.f || '#4B1FD1';
