<!-- .slide: id="interprete-pedido-directo" data-location="I · Ontahí / Construir" -->

## Del texto a una operación

<div class="diagram diagram-triptych">
  <div class="diagram-box atlas"><strong>Pedido</strong><small>«Agregá “Confirmar el proyector” a Inbox»</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box"><strong>Intérprete</strong><small>Identifica la acción, la lista y el título</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box"><strong>TodoItem.addItem</strong><small>El ítem aparece en Inbox</small></div>
</div>

Note:
Volver a Todo. En DevTools → Settings habilitar Asistente de Todo. Elegir ES en el chat.
Enviar el pedido y mostrar el ítem en Inbox. Si queremos inspeccionar la invocación, abrir
Activity. El intérprete traduce la intención a una operación ya declarada por Todo.

---

<!-- .slide: id="interprete-elegir-lista" data-location="I · Ontahí / Construir" -->

## ¿En qué lista?

<div class="diagram diagram-triptych">
  <div class="diagram-box atlas"><strong>Pedido</strong><small>«Agregá “Ensayar la demo”»</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box research"><strong>Falta la lista</strong><small>¿En qué lista?<br>Inbox · Later</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box"><strong>TodoItem.addItem</strong><small>Usa la lista elegida y el título del pedido</small></div>
</div>

Note:
Con Inbox y Later disponibles, enviar el pedido sin nombrar una lista y elegir Later cuando
aparezcan las opciones. Verificar que el ítem aparece en Later. Los textos de estas slides son
guion de ensayo. La redacción exacta de la pregunta depende del modelo. La elección completa
el argumento de la operación y el runtime continúa la ejecución.
