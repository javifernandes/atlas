<!-- .slide: id="suggest-next-item" data-location="I · Ontahí / Construir" -->

## Sugerir la próxima tarea

```typescript
export const TodoList = entity({
  // Campos y relaciones…
  operations: ({ self, operation }) => ({
    suggestNextItem: operation.model({
      input: { list: s.ref(self) },
      output: TodoItemSuggestion,
      context: suggestionContext, // lista y tareas actuales
      instructions: 'Suggest one useful task not already in the list.',
      validate: rejectDuplicateSuggestion,
      fallback: ({ context }) => suggestTodoItemWithCode(context),
    }),
  }),
})
```

**Suggest** propone una tarea nueva. La lista cambia cuando la agregamos.

Note:
Recorte de TodoList en src/todo.ts. Se extraen en dos funciones la lectura del contexto
y la validación de duplicados para leer el cableado. El código real las declara en línea.
Se omiten la descripción y el receiver y se acortan las instrucciones. La entidad
declara input y output una sola vez. Ontahí deriva la identidad desde la entidad y
el nombre de la operación. El host configura el proveedor. Si falta, el fallback
recibe el mismo contexto.

---

<!-- .slide: id="suggest-next-item-construir-contexto" data-location="I · Ontahí / Construir" -->

## Cómo se arma el contexto

```typescript
const suggestionContext = ({ list }: SuggestNextItemInputValue) =>
  Effect.gen(function* () {
    const listId = String(list.locator.id)
    const lists = yield* commands.where(row => row.id.eq(listId)).run()
    const selected = [...lists][0]
    const items = yield* todoCommands.where(item => item.list.eq(list)).run()

    return {
      list: { id: selected.id, name: selected.name },
      items: [...items].map(({ id, title, completed }) => ({ id, title, completed })),
    }
  })
```

Note:
Recorte de la implementación de Todo. commands consulta TodoList y todoCommands
consulta TodoItem. En el código completo se verifica que la lista exista y que
tenga como máximo 50 tareas.

---

<!-- .slide: id="suggest-next-item-contexto" data-location="I · Ontahí / Construir" -->

## Qué recibe el modelo para Inbox

```json
{
  "list": { "id": "list-inbox", "name": "Inbox" },
  "items": [
    { "id": "todo-explorer",
      "title": "Explore instance windows", "completed": false },
    { "id": "todo-inline-editing",
      "title": "Edit fields inline", "completed": false },
    { "id": "todo-done",
      "title": "Try inline editing", "completed": true }
  ]
}
```

**Instrucción** · Proponer una sola tarea útil que la lista todavía no contenga.

Note:
suggestionContext lee la lista seleccionada y construye este objeto con los datos iniciales de Inbox.
modelOperation también envía la instrucción y el contrato de salida. El estado de las
tareas completas cuenta como contexto. La propuesta solo se guarda si la persona la agrega.

---

<!-- .slide: id="suggest-next-item-consumo" data-location="I · Ontahí / Construir" -->

## De la sugerencia al consumo

<div class="diagram diagram-triptych">
  <div class="diagram-box"><strong>Todo</strong><small>Pulsar Suggest en Inbox</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box atlas"><strong>DevTools</strong><small>Activity · TodoList.suggestNextItem</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box research"><strong>Resource usage</strong><small>Proveedor, modelo y tokens reportados</small></div>
</div>

<a href="http://127.0.0.1:34264/" target="_blank" rel="noopener">Abrir Todo</a>

Note:
Abrir la instancia del spike con DeepSeek. Pulsar Suggest
y mostrar la propuesta en el campo de alta. Abrir DevTools → Activity y seleccionar la
corrida de TodoList.suggestNextItem. Mostrar el proveedor, el modelo y los tokens de
entrada y salida reportados. Volver a las slides sin agregar la tarea propuesta.
