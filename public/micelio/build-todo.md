<!-- .slide: id="definir-todo" data-location="I · Ontahí / Construir" -->

## Entidades · TodoList

<div class="entity-zoom">
  <div class="entity-zoom-model">
    <div class="entity-zoom-node">
      <svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="6" fill="currentColor"/></svg>
      <code>TodoList</code>
    </div>
    <pre><code class="language-typescript">const TodoList = entity({
  name: 'TodoList',
  fields: {
    id: f.generated(f.id(), 'uuid'),
    name: f.nonEmptyString({
      trim: true,
      exclude: {
        values: ['archive'],
        caseInsensitive: true,
      },
    }),
  },
});</code></pre>
  </div>
  <div class="entity-zoom-contract">
    <h3>Qué asegura el contrato</h3>
    <dl>
      <dt>Identidad</dt>
      <dd>Al crear la lista se genera su <code>id</code>. Cambiar el nombre conserva la identidad.</dd>
      <dt>Estado válido</dt>
      <dd>El nombre queda sin espacios en los extremos y debe tener contenido. «Archive» está reservado.</dd>
    </dl>
    <a class="concept-reference" href="/?full=atlas:ontahi.model.entity" target="_top">Entity en Atlas ↗</a>
  </div>
</div>

Note:
Es la misma bolita del mapa, ampliada. En una alta, «  Inbox  » queda como «Inbox»;
«  » y «Archive» se rechazan. El recorte conserva las reglas de id y name del ejemplo
real; omite color, el mensaje personalizado y el resto de la declaración.
La siguiente slide agrega items a esta misma entidad.

---

<!-- .slide: id="relacion-todo" data-location="I · Ontahí / Construir" -->

## Relaciones · Una lista agrupa sus tareas

<div class="relation-zoom-graph" aria-label="TodoList contiene sus TodoItem a través de items">
  <div><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="6"/></svg><code>TodoList</code></div>
  <div class="relation-zoom-edge"><code>items</code><svg viewBox="0 0 88 16" aria-hidden="true"><path d="M2 8h82m-7-6 7 6-7 6"/></svg></div>
  <div><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="6"/></svg><code>TodoItem</code></div>
</div>

<div class="relation-zoom-content">
  <div>
    <h3>Declarar el vínculo</h3>
    <pre><code class="language-typescript">// TodoItem · fields
list: f.existingRef(TodoList),

// TodoList · relations
items: r.hasMany(entity.ref('TodoItem'), {
  via: 'list',
  ordered: true,
  onDelete: 'cascade',
}),</code></pre>
    <p>Al borrar la lista, se borran sus tareas.</p>
  </div>
  <div>
    <h3>Usar la relación</h3>
    <p><strong>Leer</strong> las tareas de una lista.</p>
    <pre><code class="language-typescript">TodoList.selection(l =&gt; l.id.eq(listId))
  .items</code></pre>
    <p><strong>Reordenar</strong> una tarea dentro de la lista.</p>
    <pre><code class="language-typescript">relationship(TodoList, 'items', list)
  .move(task, { before: otherTask })</code></pre>
    <a href="/?full=atlas:ontahi.model.relation" target="_top">Relación en Atlas ↗</a>
  </div>
</div>

Note:
Ampliar las dos bolitas del mapa. La referencia a una lista existente vive en TodoItem.
La relación inversa permite navegar las tareas desde TodoList. La selección usa items: self.items.
Todo usa move para reordenar en la interfaz. La expresión construye el comando que luego se ejecuta.
El recorte abrevia field y relation a f y r y omite el argumento de tipo de la referencia circular.

---

<!-- .slide: id="demo-todo" data-location="I · Ontahí / Construir" -->

## Todo en ejecución

<div class="todo-demo-action"><a class="todo-demo-link" href="http://127.0.0.1:34714/?demo=micelio&amp;experiment=uqbar" target="_blank" rel="noopener noreferrer"><span class="todo-demo-play" aria-hidden="true"></span>Ver demo</a></div>

Note:
Abrir Todo con el asistente desactivado. Crear una lista y agregar dos tareas desde la interfaz
para mostrar qué representan las entidades y la relación que acabamos de ver. Dejar abierta la
pestaña de Todo. Al volver a la charla, usar «Componer la Aplicación» para explicar qué hace
falta para poner ese modelo en ejecución. Retomar la misma pestaña para Complete all y luego
habilitar el chat desde DevTools → Settings → Application → Asistente de Todo.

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
