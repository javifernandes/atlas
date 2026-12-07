<!-- .slide: id="investigacion" data-location="III · Investigación" -->

## ¿Qué más se vuelve posible?

<div class="diagram work-grid">
  <div class="diagram-box research"><strong><a href="/?full=plan:ontahi://plans/144-executable-ontologies" target="_top">Ontologías ejecutables</a></strong><small>Lenguaje canónico e intérpretes</small></div>
  <div class="diagram-box research"><strong><a href="/?full=plan:ontahi://plans/142h-distributed-execution-topologies" target="_top">Ejecución distribuida</a></strong><small>Subgrafos y runtimes heterogéneos</small></div>
  <div class="diagram-box research"><strong><a href="/?full=plan:ontahi://plans/169-replicated-versioned-models-kernel-and-materializer-spi" target="_top">Modelos replicados</a></strong><small>Versiones y cambios incrementales</small></div>
  <div class="diagram-box research"><strong><a href="/?full=plan:ontahi://plans/163-operation-implementation-bindings-and-variants" target="_top">Evolución del comportamiento</a></strong><small>Variantes y experimentos</small></div>
  <div class="diagram-box research"><strong><a href="/?full=plan:ontahi://plans/117-alive-ui-from-reflected-selections" target="_top">Alive UI</a></strong><small>El volumen y las capacidades del storage orientan la interfaz</small></div>
  <div class="diagram-box research"><strong><a href="/?full=plan:atlas://plans/160-release-stories-and-item-evolution" target="_top">Evolución trazable en Atlas</a></strong><small>Relacionar el modelo, el trabajo y los releases</small></div>
</div>

Note:
Cada tarjeta abre un plan existente. En Alive UI, el plan 126 define la reflexión de datos
en ejecución: si hay doce resultados, una lista puede servir. Si hay millones y se pueden
buscar, el mismo campo pide un selector con búsqueda. Para Atlas, conectar la trazabilidad
de releases con Interaction Model y la cobertura de la ontología. CLI, trabajo offline y
convergencia quedan como preguntas del guion para delimitar antes de darles un plan propio.

---

<!-- .slide: id="patrones-de-aplicacion" data-location="III · Investigación" -->

## Dos patrones para probar en más de una app

<div class="diagram work-grid">
  <div class="diagram-box research"><strong><a href="/?full=plan:ontahi://plans/164-derived-models-projections-and-provenance" target="_top">Modelos derivados</a></strong><small>Traducciones en BookOps y Atlas. Conservar el origen, su revisión y la vigencia del contenido traducido.</small></div>
  <div class="diagram-box research"><strong><a href="/?full=plan:ontahi://plans/160-semantic-modules-composition-and-system-boundaries" target="_top">Capacidades de dominio reutilizables</a></strong><small>Reusar los hilos de comentarios de BookOps sobre los ítems de Atlas.</small></div>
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
