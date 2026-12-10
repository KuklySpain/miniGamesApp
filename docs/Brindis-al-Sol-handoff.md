# Brindis al Sol — brief para Claude Code

Construye una **PWA móvil en español** de juegos de fiesta llamada **Brindis al Sol**. Mobile-first (390×844 de referencia), con **modo día y noche** en toda la app.

Archivos que acompañan este brief:
- `logo-brindis-al-sol.jpg` — ilustración de la portada (sol con gafas brindando). Fondo blanco.
- `referencia-diseno-Main.dc.html` — el prototipo del diseño. Es un formato propio del editor de diseño, NO es HTML estándar: úsalo solo como referencia de medidas, colores, textos e ilustraciones SVG (están dentro). No lo copies tal cual.

## Stack sugerido
Vite + TypeScript (React o vanilla, a tu criterio) + `vite-plugin-pwa`. Sin backend por ahora. Estado en `localStorage` (tema, sonido, vibración).

## Requisitos PWA
- `manifest.webmanifest`: name "Brindis al Sol", short_name "Brindis al Sol", `lang: "es"`, `display: "standalone"`, `orientation: "portrait"`, `start_url: "/"`.
- Iconos 192, 512 y maskable 512 (generar desde el logo; fondo crema #FFF3D6).
- Service worker con precache: funciona offline.
- `<meta name="theme-color">` que cambie con el modo día/noche (#FFF3D6 / #150F31).
- Respetar safe areas (`env(safe-area-inset-*)`). No dibujar barra de estado falsa.
- Respetar `prefers-reduced-motion`.

## Pantallas y comportamiento
**1. Portada**
- Logo en disco de 310px que flota suavemente (animación `bob`). En noche, el disco es crema (#FFF6E2) con halo ámbar; en día no hay disco y la imagen usa `mix-blend-mode: multiply` sobre el fondo.
- Título "Brindis al Sol" (Fredoka 700, 46px), subtítulo "Juegos de fiesta para toda la mesa".
- Texto "Toca para empezar" que **parpadea** (no es un botón visual).
- **Tocar en cualquier sitio de la pantalla** (menos los botones de la barra superior) va al menú.
- En noche: cielo con estrellas.

**2. Menú de juegos (carrusel a pantalla completa)**
- Cada juego ocupa **toda la pantalla**; se desliza horizontal con el dedo (`scroll-snap-type: x mandatory`, un juego por pantalla). En escritorio también se arrastra con el ratón.
- Arriba, a pantalla completa: ilustración del juego sobre color sólido. Abajo: panel blanco/oscuro con esquinas superiores redondeadas (radio 32) que contiene: categoría (chip), nº de jugadores con icono, nombre (Fredoka 600, 32px), explicación y botón "Jugar".
- Puntos indicadores abajo (el activo se alarga a 24px).
- El botón "Jugar" abre la pantalla de **crear sala** (ver sección «Salas privadas y QR»). Las pantallas de cada juego en sí vendrán después.

| Juego | Categoría | Jugadores* | Color | Explicación |
|---|---|---|---|---|
| Yo nunca nunca | Confesiones | 3 a 15 | #D93A3A | Alguien dice algo que nunca ha hecho. Quien sí lo ha hecho, bebe. Cuanto más atrevido, mejor. |
| Verdad o reto | Retos | 3 a 12 | #6B4BC8 | Elige entre contestar una pregunta sin mentir o cumplir el reto que te toque. Negarse tiene castigo. |
| Cultura chupística | Preguntas | 2 a 10 | #137A70 | Preguntas de cultura general contra reloj. Quien falla, bebe; quien acierta, reparte. |
| ¿Quién es más probable? | Votación | 3 a 12 | #2F6FCF | Se lee una frase y todos señalan a quien mejor encaja. El más votado bebe. |
| El rey de copas | Cartas | 3 a 10 | #B76A00 | Cada carta trae una norma distinta. Quien saque el último rey se bebe la copa del centro. |
| Ruleta del brindis | Azar | 2 a 12 | #C42B6B | Gira la ruleta y deja que el azar decida quién brinda, quién reparte y quién se libra. |

*Jugadores y textos son propuestas; confirmar con el dueño del proyecto.

Las ilustraciones de cada juego son SVG de 390×480 (viewBox) dentro del archivo de referencia, estilo dibujo con trazo #4A2A0E de 5px y relleno crema #FFF6E2 / ámbar #FFC247 / naranja #F5A623. Extráelas a archivos `.svg` por juego.

**3. Ajustes** (tuerca arriba a la derecha; botón volver a la izquierda)
- Apariencia: selector Día / Noche.
- Sonido y vibración: dos interruptores (`role="switch"`).
- Idioma: Español (único por ahora, pero prepara i18n con claves, no textos sueltos).

**Barra superior (todas las pantallas)**: botón modo día/noche (luna en día, sol en noche) y botón ajustes (tuerca), 44×44, redondos. Flotan sobre el carrusel.

## Salas privadas y QR (multijugador)

Al pulsar "Jugar" en un juego, el jugador crea una **sala privada** y los demás se unen escaneando un **código QR**.

### Pantalla «Crea tu sala privada»
- Muestra el juego elegido (punto de color + nombre).
- Dos campos obligatorios, cada uno con su `<label>`: **Nombre de jugador** (máx. 20 caracteres, placeholder "Ej. Marta") y **Nombre de la sala privada** (máx. 30, placeholder "Ej. Cumple de Pablo").
- Si falta alguno, al pulsar "Crear sala" aparece el aviso (`role="alert"`): "Escribe tu nombre y el de la sala para continuar." No se avanza.
- Botón "Crear sala" (56px, acento). Flecha de volver arriba a la izquierda → menú.

### Pantalla de sala (lobby) del anfitrión
- Chip con el juego, nombre de la sala como título y la etiqueta "Sala privada".
- **QR grande (200px)** sobre tarjeta blanca (el QR siempre oscuro sobre blanco, también en modo noche), con el texto: "Pide a tus amigos que escaneen este código con la cámara del móvil para unirse."
- Lista **Jugadores**: avatar redondo con la inicial (color del juego) + nombre + chip "Anfitrión". Debajo, "Esperando a más jugadores…" (parpadeo suave). Los jugadores que se unan deben aparecer **en tiempo real**.
- Botón "Empezar partida" (aún sin acción).

### Cómo funciona el QR (a implementar)
1. Al crear la sala, el cliente pide al backend crear una sala con `{ juego, nombreSala, nombreAnfitrion }`. El backend devuelve un **código de sala corto, único y difícil de adivinar** (6–8 caracteres alfanuméricos, p. ej. `K7QX4M`), y un token de anfitrión que se guarda en el dispositivo del anfitrión.
2. El **enlace de unión** es `https://<dominio-de-la-app>/sala/<CODIGO>`.
3. El QR **codifica ese enlace** y se genera **en el cliente** (librería `qrcode` o `qrcode-generator`, salida SVG, corrección de errores "M"). No se usa ningún servicio externo.
4. Quien escanea con la cámara del móvil abre ese enlace: si la PWA está instalada se abre en ella, si no, en el navegador. La ruta `/sala/:codigo` lleva a la **pantalla de unirse** (nombre de jugador + botón "Unirme"); al entrar, el jugador aparece en la lista del anfitrión.
5. Si el código no existe o la sala está cerrada o caducada → mensaje claro ("Esta sala ya no existe") y botón para volver al inicio.

### Backend / tiempo real (no existe aún)
Hace falta un servicio de tiempo real; se deja la elección a Claude Code, proponiendo la opción más simple que sirva:
- Opciones razonables: **Supabase Realtime**, **Firebase Realtime Database/Firestore**, o un **WebSocket propio** (p. ej. Cloudflare Durable Objects o Node + `ws`).
- Modelo mínimo de sala: `{ codigo, juego, nombreSala, anfitrionId, jugadores: [{id, nombre}], estado: "esperando" | "en_juego" | "cerrada", creadaEn }`.
- Reglas: sala privada = solo se entra con el código; caducar a las pocas horas; límite de jugadores según el juego; no guardar datos personales más allá del nombre elegido.
- La PWA debe seguir cargando offline (portada, menú, ajustes), pero crear o unirse a una sala **requiere conexión**: mostrar un aviso si no hay red.
- Atención al service worker: la ruta `/sala/:codigo` debe resolver al `index.html` de la app (SPA fallback) y no quedar cacheada con datos de la sala.

### Aviso sobre el diseño de referencia
En el prototipo, el QR es **un ejemplo fijo** (apunta a una dirección de muestra y no depende del nombre de la sala) y la lista de jugadores solo muestra al anfitrión. Es solo para ver el aspecto: hay que generarlo de verdad como se describe arriba.

## Diseño
- Tipografías (Google Fonts): **Fredoka** (500/600/700) para títulos y botones, **Nunito** (500/600/700) para texto. Autoalojarlas para que funcione offline.
- Día: fondo #FFF3D6, superficie #FFFFFF, texto #3B2310, texto secundario #7A5632, acento #F5A623 (texto sobre acento #3B2310), borde rgba(59,35,16,.14).
- Noche: fondo #150F31, superficie #221A4A, texto #FFF1D6, texto secundario #C9BEEA, acento #FFC247 (texto sobre acento #2A1A05), borde rgba(255,241,214,.16).
- Botones principales: altura 56px, radio 28px. Zonas táctiles mínimo 44px.
- Contraste mínimo 4.5:1 en texto.
- Transición suave de 0.3s al cambiar de tema.

## Pendiente de diseñar (no hacer todavía)
- Pantalla de **unirse a una sala** (la que ve quien escanea el QR).
- Pantallas de cada juego, empezando por "Yo nunca nunca".
