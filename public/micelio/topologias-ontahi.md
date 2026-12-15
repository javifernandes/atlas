<!-- .slide: id="topologias-ontahi" data-location="I · Ontahí / Diseño" -->

## Un modelo en tres topologías

<div class="diagram-box topology-contract">
  <strong>Contrato común del diario</strong>
  <small>Agregar una gratitud, conservar el orden y rechazar texto en blanco</small>
</div>

<div class="topology-grid">
  <div class="topology-column">
    <h3>Client-only</h3>
    <div class="topology-node"><strong>UI</strong><small>Navegador</small></div>
    <div class="topology-flow">
      <div class="topology-lane">
        <div class="topology-node"><strong>Runtime</strong><small>Navegador</small></div>
        <div class="topology-node"><strong>Datos</strong><small>Almacenamiento local</small></div>
      </div>
    </div>
  </div>
  <div class="topology-column">
    <h3>Cliente y servidor</h3>
    <div class="topology-node"><strong>UI</strong><small>Navegador</small></div>
    <div class="topology-flow">
      <div class="topology-lane">
        <div class="topology-node remote"><strong>Runtime</strong><small>Servidor</small></div>
        <div class="topology-node remote"><strong>Datos</strong><small>Base del servidor</small></div>
      </div>
    </div>
  </div>
  <div class="topology-column">
    <h3>Híbrida</h3>
    <div class="topology-node"><strong>UI</strong><small>Navegador</small></div>
    <div class="topology-flow topology-fork">
      <div class="topology-lane">
        <div class="topology-node"><strong>Runtime</strong><small>Navegador</small></div>
        <div class="topology-node"><strong>Datos</strong><small>Locales</small></div>
      </div>
      <div class="topology-lane">
        <div class="topology-node remote"><strong>Runtime</strong><small>Worker Node</small></div>
        <div class="topology-node remote"><strong>Datos</strong><small>PostgreSQL</small></div>
      </div>
    </div>
  </div>
</div>

<p class="topology-takeaway">La UI sigue en el navegador. Cada operación puede tomar una ruta distinta.</p>

Note:
Leer de arriba abajo y señalar cada cambio. Primero todo vive en el navegador. Después
el navegador invoca al servidor. En el híbrido, cada operación se evalúa donde hay
capacidades y autoridad suficientes. La columna híbrida describe una opción de diseño.
El contrato común explica el comportamiento buscado, con independencia semántica de la
tecnología. La independencia de ejecución se verifica comparando ese comportamiento en
placements concretos. El piloto observó el mismo orden y rechazo de texto en blanco en
Node y Chromium. Los experimentos Node también movieron una operación a un worker con
almacenamiento fijo. La distribución de datos exige una prueba aparte.
Fuentes: Planes 142h, 142j, 179 y artefacto Gratitude Journal del Plan 165.
