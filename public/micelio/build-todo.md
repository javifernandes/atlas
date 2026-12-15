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
      <dd>El <code>id</code> se genera al crear la lista y se conserva al renombrarla.</dd>
      <dt>Estado válido</dt>
      <dd>El nombre se recorta, debe tener contenido y no puede ser «Archive».</dd>
    </dl>
    <h3>Seleccionar la lista Inbox</h3>
    <pre class="entity-zoom-use"><code class="language-typescript">TodoList.selection(list =&gt;
  list.name.eq('Inbox'),
)</code></pre>
    <a class="concept-reference" href="/?full=atlas:ontahi.model.entity" target="_top">Entity en Atlas ↗</a>
  </div>
</div>

Note:
Es la misma bolita del mapa, ampliada. En una alta, «  Inbox  » queda como «Inbox»;
«  » y «Archive» se rechazan. El recorte conserva las reglas de id y name del ejemplo
real; omite color, el mensaje personalizado y el resto de la declaración.
La selección usa el campo tipado name para describir qué listas buscamos.
Todavía no ejecuta una lectura. La siguiente slide muestra cómo leer esa selección.

---

<!-- .slide: id="usar-todo" data-location="I · Ontahí / Construir" -->

## Usando entidades

<div class="entity-examples">
  <div>
    <h3>Node</h3>
    <pre><code class="language-typescript">const lists = yield* TodoList
  .selection(list =&gt; list.name.eq('Inbox'))
  .run();</code></pre>
  </div>
  <div>
    <h3>React</h3>
    <pre><code class="language-typescript">const lists = useGraphQuery(
  TodoList.selection(list =&gt; list.name.eq('Inbox'))
    .toQuery(),
);</code></pre>
  </div>
</div>

La misma selección describe qué listas leer desde Node o React.

Note:
Ejecutar la selección de la slide anterior. En Node, usar la Entity vinculada a la aplicación
dentro de un Effect. En React, usar la Entity del cliente y pasar la Query al hook.
La siguiente slide agrega la relación items para navegar de una lista a sus tareas.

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

---

<!-- .slide: id="montar-todo" data-location="I · Ontahí / Arquitectura" -->

## El montaje de Todo Express

```typescript
const storage = createInMemoryDataGraphStorage();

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
La app completa también configura tareas, eventos y capacidades. Este recorte muestra una
composición con un Data Graph runtime. El modelo permanece igual si elegimos otro adaptador
compatible. La siguiente comparación cambia quién ejecuta una operación.
PostgreSQL requiere una conexión y un esquema provisionado. Revisar la matriz de capacidades
antes de prometer transacciones o garantías equivalentes entre adaptadores.

---

<!-- .slide: id="express-todo" data-location="I · Ontahí / Arquitectura" -->

## Cómo llega una invocación por HTTP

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

<!-- .slide: id="topologia-declarativa-todo" data-location="I · Ontahí / Arquitectura" -->

## Elegir dónde corre una operación

```typescript
const deployment = topology({
  targets: {
    main: inProcess({ receiver: mainReceiver }),
    compute: nodeWorker({ entry, data }),
  },
  defaultTarget: 'main',
  placements: { 'Submission.evaluate': 'compute' },
});
```

La aplicación declara qué runtime ejecuta la operación. El receptor aplica su política de admisión.

Note:
Este recorte es del experimento de placement del Plan 142j. Usamos los nombres del fixture.
Se verificó un control local, un worker de Node por MessagePort y un proceso independiente por HTTP.
La topología selecciona el receptor por ID de operación. En la comparación, el almacenamiento
se mantuvo fijo. Todo Express usa el montaje de la slide anterior.
Fuentes: ontahi://plans/142j-node-worker-operation-placement y
ontahi://plans/142l-independent-node-process-placement.

---

<!-- .slide: id="caminos-de-lectura" data-location="I · Ontahí / Arquitectura" -->

## Un grafo con dos placements

<p>Ejemplo de diseño para una aplicación con dos segmentos de datos.</p>

<div class="diagram-box"><strong>React</strong><small>Describe las lecturas sobre el modelo de la aplicación</small></div>

<div class="diagram diagram-row micelio-graph-placements">
  <div class="diagram-box atlas"><strong>Segmento de lectura</strong><small>Navegador y adaptador Supabase<br>Lectura autorizada en Supabase</small></div>
  <div class="diagram-box research"><strong>Segmento de operaciones</strong><small>Runtime de Node en un worker<br>Lecturas y cambios en su PostgreSQL</small></div>
</div>

Note:
Escenario de diseño. Los dos segmentos pertenecen al mismo modelo conceptual de aplicación.
Cada lectura necesita una ruta y una autoridad. Si una Selection cruza segmentos, hay que
definir resolución de referencias, autorización, consistencia y comportamiento ante fallos.
El experimento de workers verifica placement de Operations con un almacenamiento fijo.
La combinación Supabase y PostgreSQL en este dibujo requiere una prueba propia.
Fuentes: ontahi://plans/142h-distributed-execution-topologies y
ontahi://plans/154-semantic-program-kernel-and-distributed-evaluation.
