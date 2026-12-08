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

<div class="flow relation-flow" aria-label="Cada TodoItem pertenece a un TodoList; cada TodoList agrupa sus TodoItem">
  <span class="node">TodoList</span>
  <span class="arrow">items →<br>← list</span>
  <span class="node">TodoItem</span>
</div>

```typescript
// TodoItem · fields
list: f.existingRef(TodoList),

// TodoList · relations
items: r.hasMany(entity.ref('TodoItem'), {
  via: 'list',
  ordered: true,
  onDelete: 'cascade',
}),
```

Note:
Recorte de la declaración de servidor, con field y relation abreviados como f y r.
La referencia a TodoItem omite el argumento de tipo que hoy usa el código de Todo
para resolver la inferencia circular. Todo expone la relación con items: self.items.

---

<!-- .slide: id="montar-todo" data-location="I · Ontahí / Construir" -->

## Componer la Aplicación

```typescript
const storage = createInMemoryDataGraphStorage();
// Alternativa para el mismo modelo:
// const storage = createPostgresDataGraphStorage({ pool });

const TodoApplication = ontahi({
  storage,
  entities: [TodoList, Tag, TodoItem],
});
```

<div class="adapter-list">
  <div><strong><svg viewBox="0 0 18 18" aria-hidden="true"><ellipse cx="9" cy="4" rx="6" ry="2.5"/><path d="M3 4v10c0 3.3 12 3.3 12 0V4M3 9c0 3.3 12 3.3 12 0"/></svg>Persistencia</strong><span>Memoria</span><span>PostgreSQL</span><span>MySQL</span><span>Supabase</span></div>
  <div><strong><svg viewBox="0 0 18 18" aria-hidden="true"><rect x="2.5" y="3" width="13" height="5" rx="1"/><rect x="2.5" y="10" width="13" height="5" rx="1"/><path d="M5 5.5h1m-1 7h1"/></svg>Hosts</strong><span>Express</span><span>Next.js</span></div>
</div>

Note:
Composición mínima basada en la guía de persistencia y en src/graph.ts de Todo Express.
La app completa también configura tareas, eventos y capacidades. Cambiar de persistencia
consiste en pasar otro adaptador a storage.
PostgreSQL requiere una conexión y un esquema provisionado. Revisar la matriz de capacidades
antes de prometer transacciones o garantías equivalentes entre adaptadores.

---

<!-- .slide: id="express-todo" data-location="I · Ontahí / Construir" -->

## Crear un runtime Express para la aplicación

```typescript
const server = express();

server.use(ontahiExpress(TodoApplication, {
  // … configuración del runtime, auth y policies
}));
```

Express monta la aplicación y la expone por HTTP.

Note:
Recorte del montaje HTTP de Todo Express. El ejemplo completo configura el receptor
del Runtime Protocol, las políticas y la identidad de cada solicitud.

---

<!-- .slide: id="usar-todo" data-location="I · Ontahí / Construir" -->

## Usando entidades

<div class="entity-examples">
  <div>
    <h3>Node</h3>
    <pre><code class="language-typescript">const items = yield* TodoList
  .selection(list =&gt; list.id.eq(listId))
  .items
  .run();</code></pre>
  </div>
  <div>
    <h3>React</h3>
    <pre><code class="language-typescript">const itemsQuery = useGraphQuery(
  TodoList
    .selection(list =&gt; list.id.eq(listId))
    .items,
);</code></pre>
  </div>
</div>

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

<!-- .slide: id="caminos-de-lectura" data-location="I · Ontahí / Construir" -->

## Dos caminos para leer desde React

<div class="read-paths">
  <div class="read-browser">
    <span class="read-zone">Navegador</span>
    <div class="read-component read-client">
      <strong>React</strong>
      <pre><code class="language-typescript">const itemsQuery = useGraphQuery(
  TodoList
    .selection(list =&gt;
      list.id.eq(listId),
    )
    .items,
);</code></pre>
    </div>
    <div class="read-fork" aria-hidden="true"></div>
    <div class="read-local-edge" aria-hidden="true"></div>
    <div class="read-local-edge read-adapter-edge"><span>Adaptador<br>Supabase</span></div>
  </div>
  <div class="read-remote">
    <span class="read-zone">Servicios remotos</span>
    <div class="read-branch">
      <span class="read-transport"><span>HTTP<br>Runtime Protocol</span></span>
      <div class="read-component"><strong>Backend de Ontahí</strong><small>Express</small></div>
      <span class="read-transport"><span>Adaptador de<br>persistencia</span></span>
      <div class="read-component read-database"><svg viewBox="0 0 18 18" aria-hidden="true"><ellipse cx="9" cy="4" rx="6" ry="2.5"/><path d="M3 4v10c0 3.3 12 3.3 12 0V4M3 9c0 3.3 12 3.3 12 0"/></svg><strong>Base de datos</strong></div>
    </div>
    <div class="read-branch">
      <span class="read-transport"><span>HTTPS<br>Sin backend propio</span></span>
      <div class="read-component read-database"><svg viewBox="0 0 18 18" aria-hidden="true"><ellipse cx="9" cy="4" rx="6" ry="2.5"/><path d="M3 4v10c0 3.3 12 3.3 12 0V4M3 9c0 3.3 12 3.3 12 0"/></svg><strong>Supabase</strong></div>
    </div>
  </div>
</div>

Note:
Todo usa la rama superior. En la rama inferior, una lectura compatible puede ir del navegador
a PostgREST sin pasar por un backend propio de Ontahí. El adaptador traduce la selección
en el cliente y PostgreSQL ejecuta la consulta con permisos y RLS. El montaje directo
de este mismo hook queda por verificar en Todo. Comparar solo lecturas.

---

<!-- .slide: id="demo-todo" data-location="I · Ontahí / Construir" -->

## Todo en ejecución

<div class="todo-demo-action"><a class="todo-demo-link" href="http://localhost:3001/?demo=micelio" target="_blank" rel="noopener noreferrer"><span class="todo-demo-play" aria-hidden="true"></span>Ver demo</a></div>

Note:
Abrir Todo en modo manual. Crear una lista y agregar tareas para mostrar el CRUD incorporado.
Volver a esta slide y avanzar al bloque de operaciones. Al volver a Todo, usar Complete all
para mostrar una operación de dominio sobre esa lista. En DevTools, Settings → Asistente de Todo
revela el chat y Suggest en la misma sesión.

---

<!-- .slide: id="operacion-completar-lista" data-location="I · Ontahí / Construir" -->

## Completar las tareas de una lista

```typescript
const TodoList = entity({
  name: 'TodoList',
  // … campos y relaciones
  operations: ({ self, operation }) => ({
    completeAll: operation({
      input: { list: s.ref(self) },
      output: CompleteAllOutput,
      durable: { runtime: 'in-process', progress: CompleteAllProgress },
      run: runCompleteAll,
    }),
  }),
});
```

Completa las tareas pendientes y devuelve cuántas cambió.

<div class="adapter-list durable-runtimes">
  <div><strong><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M4 3.5v11l9-5.5z"/></svg>Ejecución durable</strong><span>In-process</span><span>Worker con PostgreSQL</span><span>Vercel Workflows</span></div>
</div>

Note:
Recorte de src/todo.ts con graphSchema abreviado como s. runCompleteAll se prepara dentro
de operations. En la implementación, run agrega el evento
de lista completada al resultado. Mostrar la invocación desde React y repetirla desde Console.
Retomar la configuración durable cuando mostremos progreso. El runner actual reporta la fase
updating, espera un segundo para que se vea el progreso y luego hace una actualización masiva.

---

<!-- .slide: id="completar-lista-react" data-location="I · Ontahí / Construir" -->

## La misma operación desde React y Console

<div class="entity-examples">
  <div>
    <h3>React</h3>
    <pre><code class="language-tsx">const completeAll = useDurableOperation(
  TodoList.domain.completeAll,
);&#10;
&lt;button onClick={() =&gt;
  completeAll.executeAsync({
    list: TodoList.refById(listId),
  })
}&gt;
  Complete all
&lt;/button&gt;</code></pre>
  </div>
  <div>
    <h3>Console · TS</h3>
    <pre><code class="language-typescript">TodoList.completeAll({
  "list": { "id": "list-later" }
})</code></pre>
  </div>
</div>

Note:
Mostrar primero los dos puntos de entrada a TodoList.completeAll. En vivo, pulsar
Complete all sobre Inbox desde React. Abrir Ontahí DevTools → Console → TS e invocar
la misma operación sobre Later con Start & observe. Mostrar el progreso, el resultado
completed y cómo cambia Later en la interfaz. El asistente ofrece otra entrada a la
misma operación en el bloque siguiente.
