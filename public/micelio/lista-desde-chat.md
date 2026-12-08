<!-- .slide: id="lista-desde-chat" data-location="I · Ontahí / Construir" -->

## Crear una lista desde el chat

> Armame la lista programada para la charla de Uqbar, con dependencias y ventanas de disponibilidad.

**Propuesta · Preparar la charla de Uqbar**

- Confirmar el proyector · disponible entre 18 y 20 horas después de confirmar
- Ensayar la demo · depende del proyector
- Pulir la portada · disponible ahora y por dos horas después de confirmar

**Revisar → Confirmar → Crear la lista y sus tareas en una transacción**

<a class="demo-launch" href="http://127.0.0.1:34673/?demo=micelio&amp;experiment=uqbar" target="_blank" rel="noopener">Abrir Todo</a>

Note:
Abrir Todo, desplegar Controles de la demo, activar Asistente de Todo y enviar el pedido. Mostrar que la lista todavía
no aparece en el tablero mientras el chat espera confirmación. Al aprobar, verificar
que aparezca con sus tres tareas. Si se rechaza, el tablero queda igual. La confirmación fija las ventanas relativas y guarda los vínculos de agenda con las
tareas. En el experimento se selecciona la lista recién creada.

---

<!-- .slide: id="variantes-contexto-todo" data-location="I · Ontahí / Construir" -->

## ¿Qué puedo hacer ahora?

El chat recomienda **una tarea que ya existe**. Repetimos la pregunta con la misma lista y hora de referencia.

| Corrida | Contexto agregado | Qué esperábamos | Qué respondió DeepSeek en el ensayo |
| --- | --- | --- | --- |
| Base | Títulos y estado | Cualquier tarea pendiente era candidata. | **Confirmar el proyector.** Asumió que podía hacerse ahora sin conocer su horario. |
| Dependencias | Ensayar requiere confirmar el proyector. | Proyector o portada. Ensayar queda bloqueado. | **Confirmar el proyector.** Dijo que era la única tarea sin dependencias. **Error:** la portada tampoco tiene dependencias. |
| Disponibilidad | Proyector más adelante. Portada disponible ahora. | Solo la portada se puede hacer ahora. | **Pulir la portada.** Su ventana incluye la hora de referencia. |

Note:
Las tres tareas siguen pendientes. Confirmar el proyector abre la dependencia del ensayo,
pero la ventana del proyector todavía no empezó. Por ventana entendemos cuándo se puede
hacer una tarea. Mantenemos fijos el modelo, las instrucciones y la hora de referencia.
Antes de cada consulta, anticipar qué dato se agrega y qué recomendación esperamos.
Comparar también el motivo: el modelo puede inferir una dependencia por los títulos
o afirmar algo que los datos no sostienen.

---

<!-- .slide: id="variantes-contexto-devtools" data-location="I · Ontahí / Construir" -->

## Cambiar el contexto, volver a preguntar

<div class="diagram diagram-row three">
  <div class="diagram-box"><strong>Configurar el contexto</strong><small>Variantes que DevTools descubre del runtime</small></div>
  <div class="diagram-box atlas"><strong>Preguntar en el chat</strong><small>¿Qué puedo hacer ahora?</small></div>
  <div class="diagram-box research"><strong>Revisar la corrida</strong><small>La respuesta en el chat y la variante efectiva en Activity</small></div>
</div>

<a class="demo-launch" href="http://127.0.0.1:34673/?demo=micelio&amp;experiment=uqbar" target="_blank" rel="noopener">Abrir experimento en Todo</a>

Note:
En Controles de la demo de Todo, elegir la lista creada por el chat.
En DevTools → Settings → Variants, dejar Runtime default (base). Cerrar DevTools y pedirle al chat que recomiende una tarea. Por ejemplo, «¿Con cuál de las pendientes arranco?».
Recorrer la respuesta con el cursor y darle tiempo a la audiencia para leerla.
Antes de la segunda pregunta, explicar que ensayar depende de confirmar el proyector.
Antes de la tercera, explicar que la ventana del proyector todavía no abrió y que
la portada ya está disponible. Cambiar el contexto en Settings → Variants y cerrar DevTools
antes de volver al chat. En Activity, abrir la corrida y leer Context variant en Response. La etiqueta
muestra qué variante ejecutó el runtime y si salió del default o de un override. Comparar la recomendación y el motivo con el criterio de viabilidad.
