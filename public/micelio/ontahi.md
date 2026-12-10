<!-- .slide: id="modelo" data-location="I · Ontahí / Entender" -->

## Del modelo al sistema ejecutable

<div class="diagram diagram-stack system-map">
  <div class="diagram-box">
    <strong>Modelo semántico</strong>
    <div class="diagram-row">
      <a class="diagram-box system-map-node" href="/?full=atlas:ontahi.model.entity" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="6" fill="currentColor" stroke="none"/></svg><span>Entidades</span></a>
      <a class="diagram-box system-map-node" href="/?full=atlas:ontahi.model.relation" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M10 22l12-12"/><circle cx="8" cy="24" r="4"/><circle cx="24" cy="8" r="4"/></svg><span>Relaciones</span></a>
      <a class="diagram-box system-map-node" href="/?full=atlas:ontahi.model.domain-operation" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 23h6l6-14h10m-5-5 5 5-5 5"/><circle cx="5" cy="23" r="2" fill="currentColor"/></svg><span>Operaciones</span></a>
      <a class="diagram-box system-map-node" href="/?full=atlas:ontahi.model.selection" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="5" width="26" height="22" rx="3"/><circle cx="10" cy="12" r="2"/><circle cx="21" cy="15" r="2"/><circle cx="13" cy="21" r="2"/></svg><span>Selecciones</span></a>
    </div>
  </div>
  <div class="diagram-stem" aria-hidden="true"></div>
  <div class="runtime-layer">
    <div class="diagram-box runtime-core"><strong>Runtime de Ontahí</strong><small>Ejecución y reflexión</small></div>
    <div class="diagram-box research runtime-concerns">
      <strong>Durante la ejecución</strong>
      <small><a href="/?full=atlas:ontahi.authority-policies" target="_top">Autorización</a> · <a href="/?full=atlas:ontahi.runtime-observability" target="_top">Observabilidad</a></small>
      <small class="system-map-governance"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 25h22M7 20v-5m6 5V9m6 11v-7m6 7V6"/></svg><a href="/?full=atlas:ontahi.model.resource" target="_top">Recursos</a><span>y</span><a href="/?full=atlas:ontahi.resource-quota" target="_top">cuotas</a></small>
    </div>
  </div>
  <div class="diagram-stem" aria-hidden="true"></div>
  <div class="diagram-branch" aria-hidden="true"></div>
  <div class="diagram-row runtime-adapters">
    <a class="diagram-box system-map-node" href="/?full=atlas:ontahi.runtime-persistence" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="8" rx="10" ry="4"/><path d="M6 8v16c0 5 20 5 20 0V8M6 16c0 5 20 5 20 0"/></svg><span>Persistencia</span></a>
    <a class="diagram-box system-map-node" href="/?full=atlas:ontahi.runtime-transport" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 10h18M7 22h18M4 8v16m24-16v16"/><circle cx="16" cy="16" r="3" fill="currentColor" stroke="none"/></svg><span>Transporte</span></a>
    <a class="diagram-box system-map-node" href="/?full=atlas:ontahi.model.durable-operation" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="11"/><path d="M16 9v7l5 3"/></svg><span>Ejecución durable</span></a>
    <a class="diagram-box system-map-node" href="/?full=atlas:ontahi.model.event" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><rect x="4" y="8" width="24" height="16" rx="3"/><path d="m5 10 11 8 11-8"/></svg><span>Eventos</span></a>
    <a class="diagram-box system-map-node" href="/?full=atlas:ontahi.runtime-resource-binding" target="_top"><svg viewBox="0 0 32 32" aria-hidden="true"><rect x="4" y="10" width="10" height="12" rx="2"/><rect x="22" y="10" width="6" height="12" rx="2"/><path d="M14 16h8"/></svg><span>Modelos y servicios</span></a>
  </div>
</div>

<a class="concept-reference system-map-next" href="#/definir-todo">Ver TodoList →</a>

Note:
Minutos 4–7. Una entidad aporta identidad y estado, una relación expresa estructura,
una operación declara comportamiento y una selección define qué se quiere leer.
El runtime ejecuta o expone ese modelo usando los mecanismos configurados para la aplicación.
Las operaciones se autorizan, pueden consumir recursos gobernados y dejan señales observables.
Ir a TodoList en la siguiente slide. Volver a este mapa al explicar los dos caminos de lectura
desde React y al mirar recursos y cuotas en DevTools.
