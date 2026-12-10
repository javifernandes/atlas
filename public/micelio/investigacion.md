<!-- .slide: id="investigacion" data-location="III · Investigación" -->

## ¿Qué más se vuelve posible?

<div class="research-lines">
  <a href="/?full=plan:ontahi://plans/144-executable-ontologies" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 6h10l6 6v14H8zM18 6v6h6m-12 5h8m-8 4h5"/></svg><span><strong>Ontologías ejecutables</strong><small>Lenguaje canónico e intérpretes</small></span><span class="research-line-arrow" aria-hidden="true">↗</span></a>
  <a href="/?full=plan:ontahi://plans/142h-distributed-execution-topologies" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 16h6m5 0h4m-8-2 6-6m-6 10 6 6"/><circle cx="6" cy="16" r="3"/><circle cx="25" cy="5" r="3"/><circle cx="27" cy="16" r="3"/><circle cx="25" cy="27" r="3"/></svg><span><strong>Ejecución distribuida</strong><small>Subgrafos y runtimes heterogéneos</small></span><span class="research-line-arrow" aria-hidden="true">↗</span></a>
  <a href="/?full=plan:ontahi://plans/169-replicated-versioned-models-kernel-and-materializer-spi" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 6h10v18H4zm14 2h10v18H18zm-9 7h14"/><circle cx="9" cy="15" r="2" fill="currentColor"/><circle cx="23" cy="15" r="2"/></svg><span><strong>Modelos replicados</strong><small>Versiones y cambios incrementales</small></span><span class="research-line-arrow" aria-hidden="true">↗</span></a>
  <a href="/?full=plan:ontahi://plans/163-operation-implementation-bindings-and-variants" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 16h8c6 0 5-8 11-8h3m-5-4 5 4-5 4m-9 4c6 0 5 8 11 8h3m-5-4 5 4-5 4"/></svg><span><strong>Evolución del comportamiento</strong><small>Variantes y experimentos</small></span><span class="research-line-arrow" aria-hidden="true">↗</span></a>
  <a href="/?full=plan:ontahi://plans/117-alive-ui-from-reflected-selections" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><rect x="4" y="6" width="24" height="20" rx="3"/><path d="M4 12h24M9 22v-4m7 4v-7m7 7v-5"/></svg><span><strong>Alive UI</strong><small>El volumen y las capacidades del storage orientan la interfaz</small></span><span class="research-line-arrow" aria-hidden="true">↗</span></a>
  <a href="/?full=plan:atlas://plans/160-release-stories-and-item-evolution" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 7v18m8-9h8M8 16h8"/><circle cx="8" cy="6" r="3"/><circle cx="8" cy="26" r="3"/><circle cx="25" cy="16" r="3"/></svg><span><strong>Evolución trazable en Atlas</strong><small>Relacionar el modelo, el trabajo y los releases</small></span><span class="research-line-arrow" aria-hidden="true">↗</span></a>
</div>

Note:
Cada línea abre su plan. En Alive UI, el plan 126 define la reflexión de datos
en ejecución: si hay doce resultados, una lista puede servir. Si hay millones y se pueden
buscar, el mismo campo pide un selector con búsqueda. Para Atlas, conectar la trazabilidad
de releases con Interaction Model y la cobertura de la ontología. CLI, trabajo offline y
convergencia quedan como preguntas del guion para delimitar antes de darles un plan propio.

---

<!-- .slide: id="patrones-de-aplicacion" data-location="III · Investigación" -->

## Dos patrones para probar en más de una app

<div class="research-lines">
  <a href="/?full=plan:ontahi://plans/164-derived-models-projections-and-provenance" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 4h10v13H5zm12 11h10v13H17zM10 20v4h4m-2-2 2 2-2 2M8 8h4m-4 4h4m8 7h4m-4 4h4"/></svg><span><strong>Modelos derivados</strong><small>Traducciones en BookOps y Atlas. Conservar el origen, su revisión y la vigencia del contenido traducido.</small></span><span class="research-line-arrow" aria-hidden="true">↗</span></a>
  <a href="/?full=plan:ontahi://plans/160-semantic-modules-composition-and-system-boundaries" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 7h15v10h-8l-4 3v-3H4zm18 7h6v10h-4v3l-4-3h-6v-4m-6-8h7m3 8h6"/></svg><span><strong>Capacidades de dominio reutilizables</strong><small>Reusar los hilos de comentarios de BookOps sobre los ítems de Atlas.</small></span><span class="research-line-arrow" aria-hidden="true">↗</span></a>
</div>

Note:
Las traducciones son casos existentes para estudiar contenido derivado. Reusar los hilos
sobre ítems de Atlas es una prueba propuesta. Hipótesis de investigación: contrastar el
núcleo de Ontahí con un recorte del catálogo de Fowler e identificar qué piezas se expresan
con el modelo, qué aporta el runtime y qué sigue siendo específico de cada aplicación.

---

<!-- .slide: id="resources" data-location="III · Investigación" -->

## Gobernanza de recursos

<div class="diagram diagram-triptych">
  <div class="diagram-box research"><strong><a href="/?full=plan:ontahi://plans/125a-model-execution-resource-governance" target="_top">Recurso gobernado</a></strong><small>Modelo o servicio de traducción</small></div>
  <span class="arrow"><small>usa</small><br>←</span>
  <div class="diagram-box"><strong>Operación durable</strong><small>Traducir una revisión</small></div>
  <span class="arrow"><small>crea</small><br>→</span>
  <div class="diagram-box atlas"><strong>Traducción</strong><small>Contenido derivado de una revisión fuente</small></div>
</div>

La gobernanza decide si la operación puede consumir el recurso y atribuye el uso a la corrida.

Note:
Composición propuesta a partir de los casos de traducción de BookOps y Atlas. Un servicio
de traducción y un modelo pueden cumplir el mismo contrato si el host los adapta.
Para un índice de búsqueda, Algolia sería otro tipo de recurso y el derivado sería el índice.
Vincular el plan 125a de gobernanza con el 165 de bindings y el 164 de modelos derivados.

---

<!-- .slide: id="modelos-replicados" data-location="III · Investigación" -->

## Modelos replicados

<div class="diagram diagram-triptych">
  <div class="diagram-box"><strong>Autoridad</strong><small>GitHub o una fuente Markdown</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box research"><strong>Cambios</strong><small>Detectar y reconciliar diferencias</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box atlas"><strong>Atlas</strong><small>Proyección actualizada con trazabilidad de origen</small></div>
</div>

Note:
Usar este diagrama como ejemplo de lo que ya existe. Abrir la pregunta de qué garantías
necesitamos cuando varias réplicas pueden editar sin conexión.
