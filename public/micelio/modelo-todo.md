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

```json
{
  "id": "list-1",
  "name": "Preparar la charla de Uqbar",
  "items": [
    { "id": "todo-1", "title": "Ensayar el recorrido de Todo",
      "completed": false },
    { "id": "todo-2", "title": "Elegir el ejemplo de apertura",
      "completed": true }
  ]
}
```

**Instrucción** · Proponer una sola tarea útil que la lista todavía no contenga.

Note:
Este es el contexto comprobado en la prueba con DeepSeek. La vista incluye tareas
pendientes y completas. La propuesta queda como borrador hasta que la persona la agrega.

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

<div class="todo-demo-action"><a class="todo-demo-link" href="http://127.0.0.1:34712/" target="_blank" rel="noopener"><span class="todo-demo-play" aria-hidden="true"></span>Ver demo</a></div>

Note:
Abrir la instancia del spike con DeepSeek. Pulsar Suggest
y mostrar la propuesta en el campo de alta. Abrir DevTools → Activity y seleccionar la
corrida de TodoList.suggestNextItem. Mostrar el proveedor, el modelo y los tokens de
entrada y salida reportados. Volver a las slides sin agregar la tarea propuesta.
