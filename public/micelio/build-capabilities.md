<!-- .slide: id="eventos-y-trabajo" data-location="I · Ontahí / Construir" -->

## ¿Qué pasa cuando Todo empieza a cambiar?

| Concern | Qué mostrar |
| --- | --- |
| <a href="/?full=atlas:ontahi.model.domain-operation" target="_top">Operations</a> | `TodoList.completeAll` expresa la intención de completar una lista. |
| <a href="/?full=atlas:ontahi.model.event" target="_top">Events</a>, <a href="/?full=atlas:ontahi.model.reaction" target="_top">Reactions</a> | Al crear una lista, una reacción emite `TodoListCreated`. |
| <a href="/?full=atlas:ontahi.model.unit-of-work" target="_top">Unit of Work</a> | Crear una lista junto con sus tareas prueba el contexto transaccional y el rollback. |
| <a href="/?full=atlas:ontahi.model.durable-operation" target="_top">Durable Operation</a> | `TodoList.export` permite mostrar una ejecución que espera antes de continuar. |

Note:
Usar el ejemplo de ejecución durable sólo si se puede ensayar la espera y la continuación.
Pasar de leer tareas a cambiar el mismo modelo. Mostrar un caso en profundidad y usar
el resto para ubicar las abstracciones. Separar Unit of Work de la ejecución durable.

---

<!-- .slide: id="capabilities" data-location="I · Ontahí / Construir" -->

## Cómo entra trabajo desde fuera

| Entrada | Ejemplo para mostrar |
| --- | --- |
| Lenguaje natural | Chat de Todo para mostrar <a href="/?full=atlas:ontahi.model.model-backed-operation-execution" target="_top">Model-Backed Operation Execution</a>. Mostrar el asistente de Atlas como segundo caso. |
| <a href="/?full=atlas:ontahi.model.event" target="_top">Eventos externos</a> | Un ingress recibe un webhook, verifica la entrada y la lleva al modelo de eventos. |
| <a href="/?full=atlas:ontahi.model.replicated-versioned-model" target="_top">Replicated Versioned Model</a> | Atlas incorpora registros de otra autoridad, como GitHub o Markdown, con observación, reconciliación incremental y evidencia de origen. |

Note:
Mostrar los dos chats sólo si están disponibles. Identificar qué contrato y capacidades activa
cada uno. Mencionar ingress y réplicas brevemente y dejar su demostración en profundidad para
Atlas. Si hay un snippet real que responda la pregunta, mostrar sólo el punto donde se declara
el concern y el runtime o adaptador que lo interpreta.
