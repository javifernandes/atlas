<!-- .slide: id="lista-desde-chat" data-location="I · Ontahí / Construir" -->

## Crear una lista desde el chat

<div class="list-interaction" role="group" aria-label="Interacción entre usuario, runtime y modelo">
  <div class="list-interaction-head" style="--lane: 1">Usuario</div>
  <div class="list-interaction-head" style="--lane: 3">Runtime de Ontahí</div>
  <div class="list-interaction-head" style="--lane: 5">Modelo</div>
  <div class="list-interaction-line" style="--lane: 1" aria-hidden="true"></div>
  <div class="list-interaction-line" style="--lane: 3" aria-hidden="true"></div>
  <div class="list-interaction-line" style="--lane: 5" aria-hidden="true"></div>
  <div class="list-message list-message-user" style="--from: 1; --to: 4; --row: 2"><span>«Creame una lista para preparar la charla de Ontahí»</span><i aria-hidden="true"></i></div>
  <div class="list-message list-message-model fragment" data-fragment-index="0" style="--from: 3; --to: 6; --row: 3"><span>Pedido + operaciones disponibles</span><i aria-hidden="true"></i></div>
  <div class="list-message list-message-model list-message-return fragment" data-fragment-index="0" style="--from: 3; --to: 6; --row: 4"><small>Invocación propuesta · pendiente de aprobación</small><code class="list-proposal">{
  "kind": "invoke",
  "operationId": "TodoList.createWithItems",
  "input": { "name": "Preparar la charla",
    "titles": ["Confirmar el proyector",
               "Ensayar la demo"] }
}</code><i aria-hidden="true"></i></div>
  <div class="list-message list-message-user list-message-return fragment" data-fragment-index="1" style="--from: 1; --to: 4; --row: 5"><span>Vista previa · Preparar la charla<small>Confirmar el proyector · Ensayar la demo</small></span><i aria-hidden="true"></i></div>
  <div class="list-message list-message-user fragment" data-fragment-index="2" style="--from: 1; --to: 4; --row: 6"><span>Confirma la propuesta</span><i aria-hidden="true"></i></div>
  <div class="list-interaction-commit fragment" data-fragment-index="2"><strong>Ejecuta la invocación aprobada</strong><small>Crea la lista y sus tareas en una transacción · Sin otra llamada al modelo</small></div>
</div>

<div class="todo-demo-action list-interaction-actions">
  <a class="todo-demo-link" href="http://127.0.0.1:34714/?demo=micelio&amp;experiment=uqbar" target="_blank" rel="noopener"><span class="todo-demo-play" aria-hidden="true"></span>Ver demo</a>
  <a class="demo-launch" href="/?full=atlas:ontahi.examples.todo.create-list-from-chat" target="_blank" rel="noopener">Creación inteligente de listas <span aria-hidden="true">↗</span></a>
</div>

Note:
La slide muestra una propuesta de dos tareas. En la demo de Uqbar, la propuesta tiene tres y activa la opción de agenda. El diagrama muestra el campo request de la propuesta estructurada del intérprete. La interacción de aprobación del Runtime Protocol lleva esa propuesta al chat. Todo renderiza la vista previa con el nombre y los títulos del input. Al confirmar, ejecuta la propuesta guardada sin consultar otra vez al modelo. La operación emite los comandos de creación dentro de una transacción y calcula la agenda en ese momento: proyector entre 18 y 20 horas después de confirmar, ensayo dependiente del proyector y portada disponible hasta dos horas después de confirmar.
Volver a la pestaña de Todo y comprobar que Asistente de Todo esté activo. Pedir «Armame la lista programada para la charla de Uqbar, con dependencias y ventanas de disponibilidad». Mostrar el tablero antes y después de confirmar. Si se rechaza, el tablero queda igual. Desde «Creación inteligente de listas», abrir el grafo en Atlas y seleccionar «Lista y tareas creadas», «Propuesta rechazada» y «Creación fallida» para mostrar cada story en el inspector. Para el experimento, seleccionar la lista recién creada.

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

<div class="todo-demo-action"><a class="todo-demo-link" href="http://127.0.0.1:34714/?demo=micelio&amp;experiment=uqbar" target="_blank" rel="noopener"><span class="todo-demo-play" aria-hidden="true"></span>Ver demo</a></div>

Note:
En DevTools → Settings → Application, seleccionar la lista creada por el chat en «Lista para las recomendaciones».
En DevTools → Settings → Variants, dejar Runtime default (base). Cerrar DevTools y pedirle al chat que recomiende una tarea. Por ejemplo, «¿Con cuál de las pendientes arranco?».
Recorrer la respuesta con el cursor y darle tiempo a la audiencia para leerla.
Antes de la segunda pregunta, explicar que ensayar depende de confirmar el proyector.
Antes de la tercera, explicar que la ventana del proyector todavía no abrió y que
la portada ya está disponible. Cambiar el contexto en Settings → Variants y cerrar DevTools
antes de volver al chat. En Activity, abrir la corrida y leer Context variant en Response. La etiqueta
muestra qué variante ejecutó el runtime y si salió del default o de un override. Comparar la recomendación y el motivo con el criterio de viabilidad.
