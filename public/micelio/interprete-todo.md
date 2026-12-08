<!-- .slide: id="interprete-pedido-directo" data-location="I · Ontahí / Construir" -->

## Del texto a una operación

<div class="interpretation">
  <div class="interpretation-inputs">
    <div class="diagram-box atlas"><strong>Texto libre</strong><small>«Agregá “Confirmar el proyector” a Inbox»</small></div>
    <div class="diagram-box"><strong>Ontología expuesta al intérprete</strong><small><code>TodoItem.addItem</code> recibe un título y una referencia a <code>TodoList</code>.</small></div>
  </div>
  <span class="arrow fragment" data-fragment-index="0">→</span>
  <div class="fragment" data-fragment-index="0"><strong>Invocación interpretada</strong><code class="interpretation-call">TodoItem.addItem({
  title: "Confirmar el proyector",
  list: { id: "list-inbox" }
})</code></div>
</div>
<div class="interpretation-followup fragment" data-fragment-index="1"><p><strong>Ontahí ejecuta la operación.</strong> La tarea aparece en Inbox.</p></div>

Note:
El modelo recibe el subconjunto del modelo semántico expuesto al asistente. El código representa la invocación, sin el envoltorio del protocolo. Volver a Todo. En DevTools → Settings habilitar Asistente de Todo. Elegir ES en el chat. Enviar el pedido y mostrar el ítem en Inbox. Si queremos inspeccionar la invocación, abrir Activity.

---

<!-- .slide: id="interprete-elegir-lista" data-location="I · Ontahí / Construir" -->

## Cuando falta un argumento

<div class="interpretation">
  <div class="interpretation-inputs">
    <div class="diagram-box atlas"><strong>Texto libre</strong><small>«Agregá arvejas»</small></div>
    <div class="diagram-box"><strong>Ontología expuesta al intérprete</strong><small><code>list</code> es una referencia obligatoria a <code>TodoList</code>.</small></div>
  </div>
  <span class="arrow fragment" data-fragment-index="0">→</span>
  <div class="fragment" data-fragment-index="0"><strong>Aplicación parcial</strong><code class="interpretation-call">TodoItem.addItem({
  title: "Arvejas",
  list: <span class="interpretation-value"><span class="interpretation-hole">???</span><span class="fragment" data-fragment-index="2">{ id: "list-later" }</span></span>
})</code></div>
</div>
<div class="interpretation-followup">
  <p class="fragment" data-fragment-index="1"><strong>Intérprete</strong> · ¿En qué lista? <span class="interpretation-hole">Inbox · Later</span></p>
  <p class="fragment" data-fragment-index="2"><strong>Usuario</strong> · Later</p>
  <p class="fragment" data-fragment-index="3"><strong>Runtime</strong> · Ejecuta la operación con la referencia resuelta.</p>
</div>

Note:
La aplicación parcial es una forma de leer la interacción: el modelo interpreta el pedido, el usuario aporta el argumento que falta y el runtime ejecuta la invocación completa. El hueco es una notación visual. En la demo, enviar el pedido con Inbox y Later disponibles, elegir Later cuando aparezcan las opciones y verificar que el ítem se creó en esa lista.
