<!-- .slide: id="suggest-next-item" data-location="I · Ontahí / Construir" -->

## Sugerir una tarea nueva

```typescript
export const TodoList = entity({
  // Campos y relaciones…
  operations: ({ self, operation }) => ({
    suggestNextItem: operation.model({
      input: { list: s.ref(self) },
      output: TodoItemSuggestion,
      context: suggestNextItemContext,
      instructions: 'Suggest one useful task not already in the list.',
    }),
  }),
})
```

**Suggest** propone una tarea nueva. La lista cambia cuando la agregamos.

Note:
Recorte de TodoList en src/todo.ts. Se acortan las instrucciones y se omiten los
detalles de validación y fallback. El manual para desarrolladores explica esos puntos
de extensión. Seguir con la vista que lee suggestNextItemContext.

---

<!-- .slide: id="suggest-next-item-construir-contexto" data-location="I · Ontahí / Construir" -->

## El contexto es una vista del grafo

```typescript
const SuggestionContext = createRecursiveEntityView(self, 'SuggestionContext', {
  id: true,
  name: true,
  items: { id: true, title: true, completed: true },
})

const suggestNextItemContext = ({ list }) =>
  list.read(SuggestionContext)
```

La referencia fija la lista. La vista decide qué campos y relaciones recibe el modelo.

Note:
self es TodoList. list.read usa el runtime de la operación. El recorte omite el tipo
del parámetro y las guardas. La implementación rechaza listas que no existen o tienen
más de 50 tareas.

---

<!-- .slide: id="suggest-next-item-contexto" data-location="I · Ontahí / Construir" -->

## Qué recibe el modelo para sugerir una tarea

<div class="entity-examples">
  <div>
    <h3>Contexto enviado al modelo</h3>
    <pre><code class="language-json">{
  "id": "list-1",
  "name": "Preparar la charla de Uqbar",
  "items": [
    {
      "id": "todo-1",
      "title": "Ensayar el recorrido de Todo",
      "completed": false
    },
    {
      "id": "todo-2",
      "title": "Elegir el ejemplo de apertura",
      "completed": true
    }
  ]
}</code></pre>
  </div>
  <div>
    <h3>Salida validada · TodoItemSuggestion</h3>
    <pre><code class="language-json">{
  "title": "Confirmar el proyector",
  "reason": "Falta verificar el equipo."
}</code></pre>
    <p><code>title</code> requerido · <code>reason</code> opcional</p>
  </div>
</div>

**Instrucción** · Proponer una tarea útil que la lista todavía no tenga.

Todo usa el título para mostrar la sugerencia como borrador.

Note:
El contexto ilustra la vista que recibe DeepSeek. La salida es un ejemplo con la
forma exacta del contrato TodoItemSuggestion. Ontahí valida la salida y el cliente
usa el título para mostrar la propuesta como borrador. El esquema de salida es el
contrato de la operación. Runtime Protocol transporta el resultado de la invocación
hasta Todo. La persona decide si agrega la tarea.

---

<!-- .slide: id="suggest-next-item-consumo" data-location="I · Ontahí / Construir" -->

## De la sugerencia al consumo

<div class="diagram diagram-triptych">
  <div class="diagram-box"><strong>Todo</strong><small>Pulsar Suggest en «Preparar la charla de Uqbar»</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box atlas"><strong>DevTools</strong><small>Activity · TodoList.suggestNextItem</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box research"><strong>Resource usage</strong><small>Proveedor, modelo y tokens reportados</small></div>
</div>

<div class="todo-demo-action"><a class="todo-demo-link" href="http://127.0.0.1:34714/?demo=micelio&amp;experiment=uqbar" target="_blank" rel="noopener"><span class="todo-demo-play" aria-hidden="true"></span>Ver demo</a></div>

Note:
Volver a la pestaña de Todo con DeepSeek. Pulsar Suggest
y mostrar la propuesta en el campo de alta. Abrir DevTools → Activity y seleccionar la
corrida de TodoList.suggestNextItem. Mostrar el proveedor, el modelo y los tokens de
entrada y salida reportados. Volver a las slides sin agregar la tarea propuesta.
