# Línea Roja

Web de demostración de una marca ficticia: noches de conducción en un circuito iluminado. Es una vuelta nocturna en 3D. El scroll o el botón Acelerar mueven el coche.

## Verla en local

Hace falta un servidor estático, porque abrir el archivo con doble clic no basta:

```bash
cd linea-roja
python3 -m http.server 8000
```

Después abre `http://localhost:8000`.

## Archivos

- `index.html`: contenido y orden de las secciones.
- `styles.css`: estilos. Las variables siguen `DESIGN.md`.
- `js/world.js`: circuito, luces y cámara en Three.js.
- `js/engine.js`: el V8, sintetizado con Web Audio. No hay archivos de audio.
- `js/app.js`: scroll, física de la vuelta, HUD, cronómetro y formulario de reserva.
- `img/`: fotos de Unsplash (licencia de Unsplash). Las marcas y los nombres reales están difuminados.

Three.js 0.149, Lenis 1.1.20 y las fuentes (Archivo y Chakra Petch) se cargan desde jsDelivr y Google Fonts.

## Datos de ejemplo

La marca, los precios, las fechas, el teléfono y el correo son inventados. El formulario no envía nada.
