---
name: nuevo-juego
description: Crea un juego local (un solo móvil) de Brindis al Sol de principio a fin con los subagentes game-designer, game-developer, game-tester y mobile-reviewer.
disable-model-invocation: true
argument-hint: <idea del juego>
---

Idea del juego: $ARGUMENTS

Si la idea está vacía, pide al usuario que la describa y para.

Lee `CLAUDE.md` y `src/games/contrato.ts`. Elige un id corto en minúsculas con guiones (sin repetir
ninguno de `src/games/`). A partir de aquí, la ruta del SPEC es `src/games/<id>/SPEC.md`.

A cada subagente pásale siempre: el id, la ruta del SPEC y los informes anteriores que le afecten
(literalmente, no resumidos de memoria).

## 1. Diseño

Lanza `game-designer` con la idea, el id y la ruta del SPEC. Cuando termine, enseña al usuario el
resumen y la ruta del SPEC y **para hasta que lo apruebe**. Si pide cambios, vuelve a lanzar
`game-designer` con ellos y espera de nuevo.

## 2. Copiar la plantilla

Copia de `src/games/_template/` a `src/games/<id>/`: `config.ts`, `logic.ts`, `view.ts`, `view.css` y
`tests/`. No copies `SPEC.md` ni toques el que ya existe.

## 3. Implementación

Lanza `game-developer`. Debe acabar con typecheck y tests en verde.

## 4. Pruebas

Lanza `game-tester`. Si termina en `NO APTO`, pasa su informe a `game-developer` para que arregle y
vuelve a lanzar `game-tester`. Máximo 3 rondas; si tras la tercera sigue `NO APTO`, para y enseña al
usuario los fallos pendientes.

## 5. Revisión

Lanza `mobile-reviewer`. Si termina en `CAMBIOS NECESARIOS`, pasa su informe a `game-developer`,
y después repite el paso 4 (`game-tester`) y este paso 5. Máximo 3 rondas de revisión; si no se aprueba,
para y enséñale al usuario lo pendiente.

## 6. Registro y cierre

1. Añade el juego a `juegosLocales` en `src/games/registry.ts` (sigue el ejemplo comentado) con un color
   propio, y los textos `games.<id>.name|category|description` en `src/i18n/es.json`.
2. Ejecuta `npm run typecheck`, `npm test` y `npm run build`. Las tres deben pasar.
3. No hagas commit salvo que el usuario lo pida.
4. Informa al usuario: qué juego se ha creado, resultado real de las comprobaciones, veredictos del
   tester y del revisor, y qué probar en un móvil de verdad con `npm run dev` (abrir desde la misma red):
   - que se ve entero en vertical y a 320 px, sin scroll lateral;
   - toques con el dedo: precisión, zonas cómodas, toques muy rápidos;
   - pausa al bloquear la pantalla o cambiar de app, y reanudar;
   - reiniciar, fin de partida y récord;
   - fluidez de las animaciones y con «reducir movimiento» activado en el sistema;
   - sonido y vibración según los ajustes, si el juego los usa.
