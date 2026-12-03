# Línea Roja · DESIGN.md

Marca ficticia de noches de conducción en circuito. La web es una vuelta nocturna en 3D: el scroll, o el botón Acelerar, mueve el coche.

**De dónde sale la dirección.** No está basada en webs reales de referencia: UXKIN no estaba conectado. Sale del brief (coches, fotos reales, mucho movimiento) y del mundo de un circuito de noche: asfalto, torres de focos LED, pianos rojos y blancos, semáforos de salida y luces de freno.

Las variables viven en `styles.css` (`:root`). Las páginas usan siempre los nombres, nunca valores sueltos.

## Color

Un solo modo, oscuro. El rojo es el del semáforo: indica acción o estado activo, nunca decora.

| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#0b0b0d` | Fondo de toda la página |
| `--s1` | `#121215` | Campos y tarjetas |
| `--s2` | `#17171b` | Huecos de imagen mientras carga |
| `--s3` | `#1e1e23` | Interruptores y asfalto del plano |
| `--line` | `#2b2b31` | Separadores |
| `--line-2` | `#3a3a42` | Bordes de controles |
| `--ink` | `#f3f1ec` | Texto principal (tiza, no blanco puro) |
| `--ink-2` | `#b9b6bf` | Texto secundario |
| `--ink-3` | `#8d8a93` | Etiquetas y notas (5,6:1 sobre `--bg`) |
| `--red` | `#ff2d20` | Luz roja: línea roja, semáforos, estado activo |
| `--red-deep` | `#d71a0f` | Fondo del botón principal, con texto blanco (5,2:1) |
| `--red-ink` | `#ff5a4f` | Rojo para texto sobre oscuro (6,4:1) |
| `--led` | `#d7e6ff` | Luz de focos y brillos del HUD |
| `--green`, `--yellow` | `#1fc77a`, `#ffd21f` | Solo luces de cambio del HUD |
| `--chalk` / `--chalk-ink` | `#f3f1ec` / `#0b0b0d` | Banda clara final y pase de boxes |

## Tipografía

Dos familias, las dos de Google Fonts.

- **Archivo** (ejes de anchura y peso): titulares y texto.
- **Chakra Petch** 500–700: solo etiquetas cortas del HUD y de los formularios.
- Las cifras del HUD usan Archivo con `tabular-nums`, para que no bailen.

| Nivel | Estilo | Tamaño |
|---|---|---|
| Portada | Archivo 860, anchura 125 %, mayúsculas, interlineado .86 | 56–190 px, en dos líneas |
| Banda final | Archivo 860, interlineado .9 | 48–136 px |
| Capítulo de la vuelta | Archivo 820, anchura 112 %, interlineado .94 | 42–100 px |
| Título de sección | Archivo 800, interlineado .98 | 38–76 px |
| Subtítulo | Archivo 800–850 | 28–44 px |
| Precios y cifras | Archivo 800, `tabular-nums` | 32–42 px |
| Texto | Archivo 400–500, interlineado 1.5, 26–30 em de ancho | 17–22 px |
| Etiquetas | Chakra Petch 600, interlineado 1.2 | 11–13 px |

## Espacio

- Base 4: `--s-2` 8 · `--s-3` 12 · `--s-4` 16 · `--s-5` 24 · `--s-6` 32 · `--s-7` 48 · `--s-8` 64 · `--s-9` 96 px.
- Margen lateral `--pad`: de 16 a 56 px.
- Ancho máximo del contenido `--maxw`: 1240 px.
- Barra de navegación `--nav-h`: 60 px (56 px en móvil).

## Forma y profundidad

- Radios: `--r1` 3 px en botones, campos y fotos; `--r2` 10 px en el pase de boxes.
- Sin sombras de tarjeta. Una sola luz, `--glow`: el halo rojo del botón principal y de la línea roja.
- La profundidad la dan las fotos y la escena 3D, no los efectos.

## Componentes

- **Botones.** Principal: rojo `--red-deep`, texto blanco, halo al pasar el ratón. Secundario: fantasma con borde `--line-2`. Tamaños sm 38 px, normal y lg 56 px. Foco visible: contorno claro de 2 px. Deshabilitado: opacidad al 45 %. Las fechas completas se tachan.
- **Navegación.** Fija y oscura. Marca a la izquierda; enlaces, Sonido y Reservar a la derecha. En móvil quedan la marca, el sonido y Reservar.
- **HUD de la vuelta.** Cuentavueltas en arco, luces de cambio (verde, amarillo, rojo), marcha, velocidad, cronómetro con mejor vuelta, minimapa y nombre de la curva.
- **Botón de arranque.** Un aro rojo en el centro abajo. Primero arranca el motor; luego, si lo mantienes pulsado, acelera.
- **Experiencias.** Filas editoriales alternas: foto a un lado, datos y precio al otro. No son tres tarjetas iguales.
- **Reserva.** La experiencia se elige con radios en forma de bloque. Luego vienen las fechas, un contador de tandas, extras con interruptor y el nombre. A la vez se rellena un pase de boxes con código de barras.
- **Preguntas.** `<details>` nativos con un signo + que gira.

## Imagen e iconos

- Fotos reales de coches y circuitos de noche o al atardecer (licencia de Unsplash).
- En 3D aparecen en pantallas gigantes junto a la pista. Sin 3D, ocupan todo el ancho detrás de cada capítulo.
- Nada de fotos de stock de gente sonriendo. Ningún logo ni marca real.
- Sin set de iconos. Los pocos que hay (sonido, flecha, más) son trazos de SVG o CSS. Nunca emojis.

## Movimiento

- El scroll suave es de Lenis.
- La vuelta tiene física: aceleración, frenada antes de cada curva y 6 marchas.
- El V8 se sintetiza con Web Audio y solo suena después de un clic.
- Con «reducir movimiento» la página es estática: no hay 3D ni animaciones, y las fotos van a sangre.

## Contenido de ejemplo

La marca, los precios, las fechas, el teléfono y el correo son de ejemplo. Se avisa una vez en la sección de experiencias.
