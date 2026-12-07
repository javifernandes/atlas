<!-- .slide: id="modelo" data-location="I · Ontahí / Entender" -->

## Del modelo al sistema ejecutable

<div class="diagram diagram-stack">
  <div class="diagram-box">
    <strong>Modelo semántico</strong>
    <div class="diagram-row">
      <div class="diagram-box">Entidades</div>
      <div class="diagram-box">Relaciones</div>
      <div class="diagram-box">Operaciones</div>
      <div class="diagram-box">Selecciones</div>
    </div>
  </div>
  <div class="diagram-stem" aria-hidden="true"></div>
  <div class="runtime-layer">
    <div class="diagram-box runtime-core"><strong>Runtime de Ontahí</strong><small>Ejecución y reflexión</small></div>
    <div class="diagram-box research runtime-concerns">
      <strong>Durante la ejecución</strong>
      <small>Autorización · Gobernanza de recursos · Observabilidad</small>
    </div>
  </div>
  <div class="diagram-stem" aria-hidden="true"></div>
  <div class="diagram-branch" aria-hidden="true"></div>
  <div class="diagram-row runtime-adapters">
    <div class="diagram-box">Persistencia</div>
    <div class="diagram-box">Transporte</div>
    <div class="diagram-box">Tareas</div>
    <div class="diagram-box">Eventos</div>
    <div class="diagram-box">Modelos y servicios</div>
  </div>
</div>

Note:
Minutos 4–7. Una entidad aporta identidad y estado, una relación expresa estructura,
una operación declara comportamiento y una selección define qué se quiere leer.
El runtime ejecuta o expone ese modelo usando los mecanismos configurados para la aplicación.
Las operaciones se autorizan, pueden consumir recursos gobernados y dejan señales observables.
Anticipar Todo como una forma de ver esa distinción en código.

---

<!-- .slide: id="dimensiones" data-location="I · Ontahí / Entender" -->

## Cuatro dimensiones de Ontahí

<a class="concept-reference" href="/?full=atlas:ontahi.model.system-model-lenses" target="_top">System Model Lenses ↗</a>

<div class="diagram diagram-map">
  <div class="diagram-box north"><strong>Representación</strong><small>Semántica, lenguaje y forma canónica</small></div>
  <div class="diagram-box west"><strong>Ejecución</strong><small>Intérpretes, compiladores<br>runtimes y protocolo</small></div>
  <div class="diagram-box hub"><strong>Ontahí</strong><small>Modelo de sistema</small></div>
  <div class="diagram-box east"><strong>Composición</strong><small>Computaciones, subgrafos<br>y concerns</small></div>
  <div class="diagram-box south"><strong>Evolución</strong><small>Implementación progresiva, variantes y experimentos</small></div>
</div>

Note:
Minutos 7–10. Usar el mapa para plantear cuatro preguntas: qué expresamos, cómo lo
ejecutamos, cómo combinamos sus partes y qué puede cambiar con el tiempo. Los intérpretes
alternativos y la compilación son preguntas de investigación que retomamos después de Atlas.
Para pasar a Todo, preguntar qué hay que declarar para que el mismo modelo se pueda consultar
desde un script local y desde React.
