<!-- .slide: id="definir-todo" data-location="I · Ontahí / Construir" -->

## Definir una lista y sus tareas

```typescript
const TodoList = entity({
  name: 'TodoList',
  fields: {
    id: f.id(),
    name: f.nonEmptyString({ trim: true }),
  },
});
```

Cada lista tiene una identidad propia.

Note:
La declaración es el primer ejemplo de la guía de Ontahí. Mostrar la entidad, su identidad
y el campo de referencia en el modelo completo de Todo. Abrir una lista con dos tareas.

---

<!-- .slide: id="relacion-todo" data-location="I · Ontahí / Construir" -->

## Una lista agrupa sus tareas

<div class="flow" aria-label="Cada TodoItem pertenece a un TodoList; cada TodoList agrupa sus TodoItem">
  <span class="node">TodoList</span>
  <span class="arrow">items →<br>← list</span>
  <span class="node">TodoItem</span>
</div>

Cada tarea pertenece a una lista. Desde la lista, la <a href="/?full=atlas:ontahi.model.relation" target="_top">relación</a>
`items` permite recorrer sus tareas. Todo la expone como selección contextual con `items: self.items`.

Note:
Mostrar la declaración de servidor si surge la pregunta por los detalles de implementación.
El tipado de referencias cíclicas sigue en investigación en el spike de Todo.

---

<!-- .slide: id="montar-todo" data-location="I · Ontahí / Construir" -->

## Componer TodoApplication

```typescript
const storage = createInMemoryDataGraphStorage();
// Alternativa para el mismo modelo:
// const storage = createPostgresDataGraphStorage({ pool });

const TodoApplication = ontahi({
  storage,
  entities: [TodoList, Tag, TodoItem],
});
```

**Persistencia:** memoria, PostgreSQL, MySQL y Supabase según las capacidades requeridas.
**Hosts:** Express y Next.js.

Note:
Composición mínima basada en la guía de persistencia y en src/graph.ts de Todo Express.
La app completa también configura tareas, eventos y capacidades. Cambiar de persistencia
consiste en pasar otro adaptador a storage.
PostgreSQL requiere una conexión y un esquema provisionado. Revisar la matriz de capacidades
antes de prometer transacciones o garantías equivalentes entre adaptadores.

---

<!-- .slide: id="express-todo" data-location="I · Ontahí / Construir" -->

## Montar Todo en Express

```typescript
const server = express();
const receiver = createApplicationRuntimeProtocol({
  application: TodoApplication,
  policies: todoRuntimePolicies,
});

server.use(ontahiExpress(TodoApplication, {
  runtimeProtocol: {
    receiver,
    context: request => ({ principal: authentication.principal(request) }),
  },
}));
```

El receptor une el modelo y sus políticas. Express aporta la identidad de quien hace la solicitud.

Note:
Extracto del montaje HTTP en examples/todo-express/src/application.ts. La autenticación se
configura y se monta previamente. La app completa añade observación, eventos y metadatos de
invocación. legacyRuntimeEndpoints controla únicamente el montaje de rutas de compatibilidad.

---

<!-- .slide: id="usar-todo" data-location="I · Ontahí / Construir" -->

## Usando entidades

```typescript
// Node · entidad vinculada al runtime local
const tasks = TodoList.selection(list => list.id.eq(listId)).items;
const items = yield* tasks.run();

// React · entidad de la proyección generada
const tasks = TodoList.selection(list => list.id.eq(listId)).items;
const itemsQuery = useGraphQuery(tasks);
```

Con el host y el cliente configurados, el <a href="/?full=atlas:ontahi.runtime-protocol" target="_top">Runtime Protocol</a>
transporta la consulta de React.
La aplicación usa la misma forma de selección sin escribir un endpoint o un `fetch` por consulta.

Note:
Los dos fragmentos navegan la selección contextual items declarada por TodoList.
En Node, TodoList está vinculada con app.graph.defineEntity y la lectura corre dentro de un
Effect con el runtime de la aplicación. En React, TodoList viene de la proyección generada
y el hook deriva la clave a partir de Graph Read v2.
El host debe autorizar el salto por items en selectionRelations y usar un adaptador compatible.
Mostrar la consulta en DevTools y seguir el recorrido hasta la respuesta. La composición,
el montaje del protocolo y las políticas de acceso siguen siendo explícitos.

---

<!-- .slide: id="demo-todo" data-location="I · Ontahí / Construir" -->

## Todo en ejecución

<a class="demo-launch" href="http://localhost:3001/?demo=micelio" target="_blank" rel="noopener noreferrer">Abrir Todo ↗</a>

Note:
Abrir Todo en modo manual. Crear una lista y agregar tareas para mostrar el CRUD incorporado.
Volver a esta slide y avanzar al bloque de operaciones. Al volver a Todo, usar Complete all
para mostrar una operación de dominio sobre esa lista. En DevTools, Settings → Asistente de Todo
revela el chat y Suggest en la misma sesión.

---

<!-- .slide: id="operacion-completar-lista" data-location="I · Ontahí / Construir" -->

## Completar las tareas de una lista

```typescript
completeAll: operation({
  input: s.object({ list: s.ref(self) }),
  output: CompleteAllOutput,
  durable: { runtime: 'in-process', progress: CompleteAllProgress },
  run: runCompleteAll,
}),
```

Recibe una lista, completa sus tareas pendientes y devuelve cuántas cambió.

Note:
Recorte de src/todo.ts con graphSchema abreviado como s. En la implementación, run agrega el evento
de lista completada al resultado. Mostrar la invocación desde React y repetirla desde Console.
Retomar la configuración durable cuando mostremos progreso. El runner actual reporta la fase
updating, espera un segundo para que se vea el progreso y luego hace una actualización masiva.

---

<!-- .slide: id="completar-lista-react" data-location="I · Ontahí / Construir" -->

## Invocar la operación desde React

```tsx
const completeAll = useDurableOperation(TodoList.domain.completeAll);

<button onClick={() => completeAll.executeAsync({
  list: TodoList.refById(listId),
})}>
  Complete all
</button>
```

Note:
Recorte del hook y el botón reales. La app usa completeAllOperation.executeAsync y maneja
errores y progreso. Volver a Todo y pulsar Complete all sobre Inbox. Dejar Later con tareas
pendientes para la siguiente demostración.

---

<!-- .slide: id="completar-lista-console" data-location="I · Ontahí / Construir" -->

## Invocar la misma operación desde Console

```typescript
TodoList.completeAll({ "list": { "id": "list-later" } })
```

El contrato de la operación también le permite al asistente proponer esa acción.

Note:
Abrir Ontahí DevTools → Console → TS. Pegar la expresión y pulsar Start & observe.
Mostrar el resultado completed y cómo cambia Later en la interfaz. Console construye la
referencia de lista a partir del localizador y del esquema de entrada. El asistente de Todo
expone explícitamente esta operación y traduce «Completá todas las tareas de Later» a una
propuesta de invocación. Dejar la invocación por chat para el bloque del asistente.
