# Fase 9, ronda 2: preparación para implementar

Veredicto del revisor: **Listo con arreglos menores**. No hay hallazgos
bloqueantes; hay 12 importantes. Comprobé contra el código las pruebas de
R2-3, R2-5, R2-8 y R2-12, y se confirman.

| Id | Problema | Arreglo propuesto |
|----|----------|-------------------|
| R2-1 | El punto 32 está en F2, pero usa `forzarReservado`, que es de F4, y `reparto`, que es de F3. | En F2 se usa solo `esExtraccionVacia`. `reparto` pasa a F3 y `forzarReservado` a F4. La ronda 1 se mide sin las dos. |
| R2-2 | En F1, el `tipo` obligatorio rompe `fichas.ts:201` y `ecos/llegada.ts:71`, que el plan pone en F5. En F3, `cita` rompe `registro.ts:270`, que no aparece en ninguna lista. La prueba de `TIPOS_VINCULO` está en F0, antes de que exista la columna. | Los literales de esos dos archivos pasan a F1. `registro.ts:270` entra en el punto 39, en F3. La prueba de `TIPOS_VINCULO` pasa a F1. |
| R2-3 | Los hechos «X tiene Y» que crea `aplicarObjetos` (`registro.ts:263`) no tienen cita ni pasan por el validador. | Se guardan con `cita: null` y quedan exentos de validar. La regla y la verificación pasan a hablar de «hechos del extractor». |
| R2-4 | Entre F1 y F5 se acepta `romantico` sin guardia. Mientras tanto, el prompt sigue diciendo «nunca romance», así que el banco mide con un prompt contradictorio. El Director no recibe la explicación de `tipo` hasta F5. | Cambiar los prompts del extractor y del Director en F1. Además, elegir una de dos: (a) adelantar a F1 el muro de `tipo`, o (b) no unir la rama ni jugar U.A. hasta F5. |
| R2-5 | El `ON CONFLICT ... WHERE tipo='otro'` también rellenaría el tipo en relaciones del mismo par que creó el extractor, no solo en las sembradas. | Añadir `AND relacion.id = EXCLUDED.id` y una prueba que lo compruebe. |
| R2-6 | `npm run coste` cuenta los 86 turnos antiguos, que no tienen llamadas registradas, y eso baja la media. Tampoco da un total por ventana de tiempo para compararlo con la consola. | El alcance son solo los turnos que tienen filas registradas. Se añaden `--desde`/`--hasta` con `gastoEntre`, y esa es la cifra que usa la puerta de F0. |
| R2-7 | Los Non-Goals dicen que el Director y el Narrador «ven» el `tipo`, pero ningún punto lo implementa. | Añadir `tipo` a `EntradaDirector.vinculos` y a los prompts, o quitar esa frase. |
| R2-8 | `narrar` (`narrador.ts:220`) convierte el nuevo fragmento `inicio` en un `fin`. | `narrar` descarta `inicio`. |
| R2-9 | El banco fija el nombre del protagonista y carga un solo mundo para todos los casos. | Añadir `CasoExtractor.nombreJugador` y una caché de mundos por `mundoId`. |
| R2-10 | El banco no repite la llamada cuando la extracción sale vacía, así que G5 no se puede medir. | `pasarCaso` repite una vez y el informe da la cifra antes y después de repetir. |
| R2-11 | Los parentescos sacados del expediente llegan al extractor y pueden filtrarse en la `naturaleza` de los vínculos, que se ve en la ficha. | `fijos` solo admite lo que ya es público. Lo secreto lleva `secreto: true`: la regla 4 lo usa, pero no se imprime en el prompt. |
| R2-12 | La prueba de «ningún paso `otro`» no llega a ejecutar `rumores` con un turno cualquiera. | Usar un turno guionado que cierre la escena, o llamar a `pasadaDeEcos` directamente. |
