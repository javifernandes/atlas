<!-- .slide: id="variantes-contexto-todo" data-location="Respaldo / Variants" -->

## ¿Qué puedo hacer ahora?

El chat recomienda **una tarea que ya existe**. Repetimos la pregunta con la misma lista y hora de referencia.

| Corrida | Contexto agregado | Qué esperábamos | Qué respondió DeepSeek en el ensayo |
| --- | --- | --- | --- |
| Base | Títulos y estado | Cualquier tarea pendiente. | **Proyector.** Asumió que ya estaba disponible. |
| Dependencias | El ensayo requiere el proyector. | Proyector o portada. | **Proyector.** Afirmó por error que era el único sin dependencias. |
| Disponibilidad | Proyector más tarde, portada ahora. | Solo la portada es viable ahora. | **Portada.** Su ventana incluye la hora de referencia. |

Note:
Las tres tareas siguen pendientes. Confirmar el proyector abre la dependencia del ensayo,
pero la ventana del proyector todavía no empezó. Por ventana entendemos cuándo se puede
hacer una tarea. Mantenemos fijos el modelo, las instrucciones y la hora de referencia.
Antes de cada consulta, anticipar qué dato se agrega y qué recomendación esperamos.
Comparar también el motivo: el modelo puede inferir una dependencia por los títulos
o afirmar algo que los datos no sostienen.
