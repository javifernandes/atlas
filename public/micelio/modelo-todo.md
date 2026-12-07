<!-- .slide: id="suggest-next-item" data-location="I · Ontahí / Construir" -->

## Una operación que usa un modelo

```typescript
suggestNextItem: operation({
  input: s.object({ list: s.ref(self) }),
  output: TodoItemSuggestion,
  run: runSuggestion,
})
```

Recibe una lista y devuelve el título de una tarea nueva, con una razón opcional.

Note:
Recorte de TodoList.suggestNextItem, con graphSchema abreviado como s. runSuggestion usa
la implementación model-backed si el host configuró un proveedor. Todo tiene una
implementación en código para el modo sin proveedor.

---

<!-- .slide: id="suggest-next-item-contexto" data-location="I · Ontahí / Construir" -->

## ¿Qué ve el modelo?

```typescript
modelOperation({
  provider: app.runtime.model.provider,
  operation: { id: 'TodoList.suggestNextItem', /* contrato */ },
  instructions, // Proponer una sola tarea nueva.
  context: suggestionContext,
  validate,     // Rechazar sugerencias duplicadas.
})
```

El contexto contiene la lista (ID y nombre) y sus tareas (ID, título y estado).

Note:
Recorte de la implementación, con instrucciones y validación abreviadas. El runtime
construye el contexto leyendo la lista seleccionada y sus tareas pendientes y completas.
La operación devuelve una propuesta. La persona decide si la agrega a la lista.

---

<!-- .slide: id="suggest-next-item-consumo" data-location="I · Ontahí / Construir" -->

## De la sugerencia al consumo

<div class="diagram diagram-triptych">
  <div class="diagram-box"><strong>Todo</strong><small>Pulsar Suggest en una lista</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box atlas"><strong>DevTools</strong><small>Activity · TodoList.suggestNextItem</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box research"><strong>Resource usage</strong><small>Proveedor, modelo y tokens reportados</small></div>
</div>

Note:
En la misma pestaña de Todo, habilitar Asistente de Todo si está apagado. Pulsar Suggest
y mostrar la propuesta en el campo de alta. Abrir DevTools → Activity y seleccionar la
corrida de TodoList.suggestNextItem. Mostrar el proveedor, el modelo y los tokens de
entrada y salida reportados. Volver a las slides sin agregar la tarea propuesta.
