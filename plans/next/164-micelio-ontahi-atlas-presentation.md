# 164. Micelio: presentación de Ontahí y Atlas

Status: next

## Summary

Preparar una charla técnica para la comunidad de Uqbar que presente Ontahí y Atlas como dos capas
relacionadas de una misma investigación: Ontahí hace explícito el modelo computacional de un
sistema; Atlas hace explícito el conocimiento y el trabajo mediante los cuales ese sistema se
comprende y evoluciona.

La entrega inmediata es una presentación rigurosa, demostrable y visualmente coherente. La charla
también será el primer pressure test de un Living Knowledge Artifact en Atlas, pero ese experimento
no debe retrasar la presentación ni convertirla en un proyecto general de authoring.

Este plan preserva dos carriles de conocimiento con autoridades diferentes:

| Carril | Autoridad | Contenido |
| --- | --- | --- |
| Modelo durable | Ontahí y Atlas Items | dimensiones del sistema, composición, granularidad computacional, evolución del comportamiento, Living Knowledge Artifacts |
| Iniciativa de la charla | este Plan y sus artefactos | audiencia, tesis narrativa, selección, timing, demos, storyboard, diagramas, estética, ensayo y entrega |

Las ideas arquitectónicas no se definen dentro del storyboard. El storyboard las referencia y las
proyecta para esta audiencia.

## Context

La audiencia incluye docentes, investigadores, ayudantes y estudiantes de informática cercanos a
programación orientada a objetos, Alan Kay y Smalltalk. Puede discutir críticamente modelos
computacionales, lenguajes, sistemas distribuidos, herramientas y pedagogía. La charla debe usar
código, evidencia, diagramas y demos reales; evitar marketing; y distinguir con precisión lo
implementado, lo experimental y las direcciones de investigación.

Título de trabajo: **Ontahí: del modelo de dominio al sistema en ejecución**.

Idioma de autoría y exposición: castellano (`es`, etiqueta BCP 47).

Hipótesis narrativa: **si hacemos explícita la semántica de un sistema, podemos independizar,
componer y hacer evolucionar distintas dimensiones de su construcción**.

El formato de trabajo es de 75 minutos de exposición y 20–30 minutos de discusión. El
[presupuesto por acto](../../atlas/items/spec-workstream-atlas/atlas-experiences/micelio-presentation.md#presupuesto-de-tiempo)
reserva 32 minutos para investigación. El ensayo define los recortes y confirma el tiempo disponible.

## Research / Evidence

### Conocimiento durable ya localizado

1. [`System Model Lenses`](../../../ontahi/atlas/items/model/system-model-lenses.md) preserva
   Representation, Execution, Composition y Evolution; los tres problemas de composición; la
   escala computacional; y evolución de comportamiento como lentes, no como capacidades entregadas.
2. [`Semantic Module`](../../../ontahi/atlas/items/model/semantic-module.md) separa contribución
   semántica, composición, subgrafo y topología de ejecución.
3. [`Semantic Program Kernel`](../../../ontahi/atlas/items/model/semantic-program-kernel.md) registra
   evaluación tipada, sustitución, waits, observación y distribución como hipótesis con pruebas
   incrementales.
4. [`Living Knowledge Artifact`](../../atlas/items/spec-workstream-atlas/atlas-experiences/living-knowledge-artifact.md)
   preserva la hipótesis general que la presentación debe probar sin apropiarse del conocimiento
   que comunica.
5. [`Interaction`](../../atlas/items/spec-workstream-atlas/atlas-model/interaction.md) distingue el
   comportamiento actor-sistema de Operations, realizaciones UI y ejecución durable.

Al materializar este plan, las referencias entre repositorios deben convertirse en URIs canónicas
(`ontahi://...`) en las superficies ingeridas por Atlas. Los enlaces relativos anteriores son sólo
ayudas de lectura local del plan.

### Inventario de evidencia a completar

Antes del storyboard final, construir una matriz por afirmación con: Item canónico, estado,
implementación, tests, documentación, aplicación consumidora, demo posible y responsable de
validación. Como mínimo relevar:

- Entities, Relations, Selections, Queries, Operations, Events y Unit of Work;
- Runtime Protocol, adapters y reflexión;
- durable operations y waits;
- replicated/versioned models y el caso Atlas–GitHub;
- implementation bindings/variants, Model Support y resource governance;
- Semantic Module, lenguaje, representación canónica y topologías heterogéneas;
- Interaction en Atlas y su relación todavía abierta con Ontahí.

No usar mensajes de commits o títulos de PR como prueba técnica suficiente. Contrastar código,
tests, documentación y comportamiento observable.

## Scope

1. Relevar y clasificar afirmaciones con evidencia actual.
2. Refinar una narrativa de tres niveles: dominio, computación y evolución del sistema.
3. Seleccionar demos reales y preparar fallbacks grabados o estáticos.
4. Escribir storyboard, notas del orador y presupuesto de tiempo.
5. Diseñar un sistema visual reusable y los diagramas esenciales.
6. Implementar la charla en Reveal.js con el mecanismo más pequeño compatible con los repositorios.
7. Representar la presentación en Atlas mediante la anatomía mínima de Living Knowledge Artifact.
8. Ensayar, ajustar alcance y preservar una revisión de lo efectivamente presentado.

## Non-Goals

1. No implementar las líneas de investigación para poder mencionarlas.
2. No diseñar ahora un lenguaje, compilador, runtime Rust o sistema general de presentaciones.
3. No crear un editor visual ni generación automática de slides.
4. No promover Slide o Section a tipos de Item sin evidencia de anatomía u operaciones propias.
5. No duplicar Items de Ontahí dentro de Atlas ni convertir este Plan en su fuente canónica.
6. No afirmar equivalencia entre Interaction, Durable Operation, Workflow y Unit of Work.
7. No bloquear la charla por una integración completa de Atlas.

## Proposed Form

### Maqueta inicial

La primera revisión está registrada como [artefacto en Atlas](../../atlas/items/spec-workstream-atlas/atlas-experiences/micelio-presentation.md).

| Slide | Texto en pantalla | Visual y referencia |
| --- | --- | --- |
| Apertura | Micelio | Portada y mapa del recorrido: Ontahí, Atlas e investigación. |
| Desarrollo | Una aplicación Todo | Entidades, relación, persistencia, Express y lectura desde Node y React. |
| Atlas | Ontología y trabajo | Aplicación real, fuentes de conocimiento y evidencia de cambios. |

### Primer ejemplo de autoría

Probar `Presentation` como una identidad con una versión lingüística que contiene título, audiencia,
propósito, secciones y referencias. Usar `language: es` en esa versión. Una traducción podría tener
su propia etiqueta `language` y enlazar la revisión de origen, conservando la identidad compartida
de la presentación. Distinguir edición y traducción permite revisar una traducción cuando cambia
su fuente. Estos nombres son una propuesta de autoría para probar con la maqueta.

Usar un artefacto existente como primera representación en Atlas. Si Micelio revela una necesidad
reutilizable de ejecución, tipado o composición, modelar esa capacidad en Ontahí a partir del caso
concreto. El significado de `Presentation` como artefacto de conocimiento pertenece a Atlas.

**Hipótesis de autoría por convenciones.** Usar Micelio como caso para probar si una
presentación puede declarar su estructura en Markdown: portada, secciones ordenadas,
IDs de slides, notas, referencias y recursos visuales. La estructura se podría validar
antes de proyectarla en Reveal. Registrar qué convenciones resultan útiles en este caso
antes de proponer una capacidad reutilizable de Ontahí.

### Arco narrativo

1. **Dos preguntas sobre desarrollar software**. ¿Qué constituye un sistema y cómo se organiza
   su definición? ¿Cómo construimos, probamos, comunicamos y cambiamos esa definición en el
   tiempo? La primera introduce Ontahí y la segunda introduce Atlas.
2. **Construir con Ontahí**. Todo empieza como un dominio familiar y gana complejidad cuando
   intentamos ayudar a una persona a decidir con qué seguir.
3. **Evolucionar con Atlas**. Seguir cómo la hipótesis, las corridas y la decisión terminan
   modificando el modelo. Mostrar cómo Ontahí sostiene a Atlas y Atlas ayuda a desarrollar ambos.
4. **Abrir la investigación**. A partir de los sistemas en uso, volver a las cuatro dimensiones y
   profundizar en lenguaje y Runtime Protocol, composición, granularidad, ejecución durable y
   evolución del comportamiento.
5. **Invitar a colaborar**. Cerrar con preguntas abiertas y mostrar la propia charla como una
   proyección del conocimiento en Atlas.

### Guion de Todo

Todo es familiar y eso nos permite dedicar el tiempo a diseño de producto. Partimos de registrar
tareas y llegamos a ayudar a la persona a planificar y decidir qué puede hacer ahora. Cada paso
introduce una necesidad que se puede discutir antes de mostrar cómo se expresa en código.

| Paso | Qué mostramos | Cómo sabemos que funciona |
| --- | --- | --- |
| 1. Definir y consultar | Entidades, relación `TodoList.items`, persistencia y montaje en Express. Navegar la misma relación desde Node y React. | Ambos leen las tareas de la misma lista por `.items`. |
| 2. Hacer algo con el modelo | Arrancar con las superficies LLM ocultas. Crear una lista, agregar tareas y marcar una manualmente con CRUD. Después invocar `TodoList.completeAll` para mostrar una operación de dominio. Presentar la creación conjunta de lista y tareas como unidad de trabajo. | `completeAll` cambia las tareas pendientes de esa lista y devuelve cuántas cambió. En la creación conjunta, un fallo revierte la lista y sus tareas. |
| 3. Interpretar un pedido | Habilitar el asistente desde DevTools. Pedir una acción conocida en texto y luego un pedido ambiguo que obligue a elegir una lista. | El intérprete resuelve o pide el argumento que falta y desemboca en la misma operación, consulta o comando. Ensayar la elección con datos preparados. |
| 4. Declarar una operación con modelo | Mostrar cómo se declara `suggestNextItem` y qué contexto recibe hoy. Luego pedir una lista para preparar Uqbar, revisar la propuesta y confirmar. | La sugerencia propone una tarea nueva. Para la lista completa, verificar que confirmar crea la lista y sus tareas juntas. |
| 5. Probar variantes | Sobre la lista de Uqbar, preguntar qué tarea pendiente conviene hacer ahora. Comparar el contexto base con dependencias y disponibilidad. | Se ve el contexto efectivo de cada corrida, su respuesta y si la tarea sugerida es viable ahora. |
| 6. Volver a Atlas | Registrar la hipótesis, los ejemplos, las observaciones y la decisión. Vincular la evidencia al cambio del modelo y al contrato de la operación. | Desde la decisión se puede recuperar qué se probó y qué pregunta sigue abierta. |

**Operación de dominio.** `TodoList.completeAll` recibe una lista, completa las tareas
pendientes de esa lista, informa cuántas cambió y emite el evento de lista completada. Mostrar
primero la declaración de la operación y la invocación desde React. Ejecutar el botón sobre Inbox
y repetir la misma operación desde Console sobre Later. El asistente de Todo también expone
esta operación y puede proponerla a partir de un pedido en lenguaje natural. El montaje actual también declara
ingress HTTP, ejecución durable y progreso. Retomar esos detalles cuando aparezca la necesidad
de observar o continuar una ejecución.

**Nota de demo · Resource usage.** Al ejecutar `suggestNextItem` con un proveedor de
modelo, abrir DevTools → Activity y seleccionar esa corrida. Mostrar **Resource usage**,
el proveedor y modelo, y los tokens de entrada y salida que informó el proveedor. Esto
introduce la atribución del consumo antes de retomar cuotas y admisión en investigación.
Ensayar con un proveedor que reporte esos datos.

**Caso para el ensayo.** Las tareas son «Confirmar el proyector», «Ensayar la demo» y «Pulir la
portada». El ensayo depende de confirmar el proyector, que solo se puede hacer mañana. La portada
se puede pulir hoy. Disponibilidad y vencimiento expresan conceptos distintos.

**Hipótesis.** Incluir dependencias y ventanas de disponibilidad mejora la utilidad de la
sugerencia para elegir qué hacer ahora. En vivo hacemos tres corridas (contexto base, base con
dependencias, base con ambas señales). Fijamos la lista, la pregunta, el modelo, las instrucciones
base y la hora de referencia. Una cuarta combinación, con disponibilidad sola, y repeticiones
sobre otras listas permiten evaluar el aporte de cada señal. Miramos si la tarea sugerida es
viable ahora y si la explicación respeta los datos. Si el modelo recomienda una tarea inviable
incluso con el contexto completo, podemos probar filtrar candidatas antes de invocarlo.

**Orden para preparar la demo.** Reutilizar la prueba Todo de punta a punta para los primeros dos
pasos. Después probar propuesta y confirmación con la operación existente. Luego sumar el caso
de recomendación con contexto controlado y guardar corridas de respaldo. El chat, las variantes
desde DevTools y el registro en Atlas son objetivos del guion sujetos a prueba técnica.

**Qué falta verificar o desarrollar.** El chat de Todo ya interpreta pedidos y puede pedir
aclaraciones. `suggestNextItem` ya usa nombre de la lista, títulos y estado para proponer una
tarea nueva. Recomendar una tarea pendiente es otro contrato. Requiere representar dependencias
y disponibilidad, pasar esas señales al modelo y comparar corridas. Para la demo, probar primero
controles locales por invocación y verificar la propuesta editable y la creación atómica de una
lista con tareas. Evaluar extensiones generales de Ontahí a partir de esos ensayos.

**Durabilidad y mecanismos de ejecución.** Inspeccionar brevemente el progreso y resultado de
`completeAll`. Reservar `TodoList.export` para una prueba explícita de espera y reanudación,
si ensayamos el modo PostgreSQL con el evento de prueba. Invitaciones muestra la interacción
real de Atlas a través de actores y tiempo. Usar el montaje de Todo para señalar dónde se eligen
persistencia y transporte. Telegram y una CLI de invocación quedan como posibles extensiones.

### DevTools para el experimento de Todo

La demo necesita un panel compacto y legible en proyección. Un control local «Asistente»
permite revelar el chat en la misma sesión, conservando listas y tareas. Al arrancar, ese
control está apagado y las entradas visibles al LLM, incluido «Suggest», quedan ocultas.

Para el experimento, mostrar el
nombre de la operación, dos controles («Dependencias» y «Disponibilidad») y, para cada corrida,
la configuración aplicada, el contexto efectivo y la sugerencia. Mantener visible la corrida
anterior para comparar. Usar los componentes y estilos de DevTools donde existan.

Probar primero con overrides locales por corrida, disponibles en desarrollo. Dejar para otra
etapa un catálogo de variantes, persistencia, permisos de administración y rollout. El criterio
de aceptación es poder repetir la misma pregunta con la misma lista, ver qué recibió el modelo
en cada corrida y comprobar que los cambios se limitan a las señales elegidas.

### Atlas en uso · invitaciones a workspaces

Después del experimento de Todo, pasar a una interacción del propio Atlas. Un administrador
invita a alguien y la persona destinataria abre la invitación, acredita su identidad y decide
cómo responder. Mostrar el diagrama de actividad, el diagrama de estados y un recorte de la
entidad y sus operaciones. Desde el Item, abrir una story como evidencia de la interfaz.
Distinguir lo que ilustra el pseudocódigo, lo que reproduce la story y lo que se puede ejecutar
en el entorno del ensayo. Ensayar el flujo verificado de apertura y claim, y confirmar el
alcance de aceptación y Membership antes de prometerlos en vivo.

- [Responder a una invitación](../../atlas/items/spec-workstream-atlas/access-and-identity/respond-to-workspace-invitation.md)
- [Entidad y estados de la invitación](../../atlas/items/spec-workstream-atlas/access-and-identity/workspace-invitation.md)
- [Plan de implementación de invitaciones](../current/159-workspace-invitations-end-to-end.md)
- [Story de respuesta](../../src/components/workspace/workspace-invitation-response.stories.tsx)

Desde esa interacción, navegar su entidad, una operación y su evidencia. Pasar al plan y al
board para mostrar cómo se sigue el trabajo asociado. Usar ese mismo caso para cerrar la
recursividad: Atlas está construido con Ontahí y Atlas permite seguir cómo se construyen ambos.

### Demos principales y transición a investigación

Ensayar Todo e invitaciones con datos preparados y evidencia de respaldo. Después de Atlas,
abrir las preguntas que dejaron los casos: cómo coordinar interacciones que atraviesan tiempo
y canales, qué contratos necesita el Runtime Protocol y cómo evaluar y evolucionar variantes
de comportamiento. Mencionar modelos replicados con un diagrama breve de actualización incremental y dejar la demo en respaldo.

### Mapa de iniciativas para investigación

Agrupación editorial inicial a partir de los planes existentes. Cada línea apunta a un plan
de entrada. Los relacionados permiten seguir el trabajo cuando alguien quiere profundizar.

| Línea | Plan de entrada | Planes relacionados |
| --- | --- | --- |
| Ontologías ejecutables | [144 · Executable Ontologies](ontahi://plans/144-executable-ontologies) | [154 · Semantic Program Kernel](ontahi://plans/154-semantic-program-kernel-and-distributed-evaluation) |
| Ejecución distribuida | [142h · Distributed Execution Topologies](ontahi://plans/142h-distributed-execution-topologies) | [160 · Semantic Modules](ontahi://plans/160-semantic-modules-composition-and-system-boundaries) y [146i · Runtime Protocol Negotiation](ontahi://plans/146i-runtime-protocol-negotiation-and-conformance) |
| Modelos replicados | [169 · Replicated Versioned Models](ontahi://plans/169-replicated-versioned-models-kernel-and-materializer-spi) | [153 · Replication and Adaptive Materialization](../current/153-replication-and-adaptive-materialization.md) y [163 · Incremental GitHub Evidence](../current/163-incremental-github-evidence-replication.md) |
| Evolución del comportamiento | [163 · Operation Implementation Bindings and Variants](ontahi://plans/163-operation-implementation-bindings-and-variants) | [170 · Model Tool Projection](ontahi://plans/170-model-tool-projection-and-agentic-operation-execution) y [153a · Model Execution Security](ontahi://plans/153a-model-execution-security-and-authorization) |
| Alive UI | [117 · Alive UI](ontahi://plans/117-alive-ui-from-reflected-selections) | [126 · Runtime Data Reflection](ontahi://plans/126-ontahi-runtime-data-reflection), donde vive Data Volume Feedback |
| Evolución trazable en Atlas | [160 · Release Stories and Item Evolution](../current/160-release-stories-and-item-evolution.md) | [149 · Interaction Model](../current/149-interaction-model-v0.md) y [161 · Ontology Map and Plan Coverage](../current/161-ontology-map-and-plan-coverage.md) |
| Resources y cuotas | [125a · Model Execution Resource Governance](ontahi://plans/125a-model-execution-resource-governance) | [165 · Contextual Resource Bindings](ontahi://plans/165-contextual-resource-bindings-and-reusable-configuration-modules) y [164 · Derived Models](ontahi://plans/164-derived-models-projections-and-provenance) |

Data Volume Feedback aporta hechos dinámicos sobre el volumen de datos y las capacidades de
acceso. Alive UI usa esos hechos para elegir una interacción viable, por ejemplo un selector
directo o búsqueda paginada para el mismo campo. El plan 126 mantiene la investigación general
de reflexión de datos y el 117 describe su uso en UI.

Preguntas por delimitar antes de promoverlas a iniciativas propias: CLI de invocación, edición
offline y convergencia. Revisar esta agrupación antes de adoptar los planes de entrada como
planes maestros en cada repositorio.

**Patrones de aplicación.** Usar las traducciones de BookOps y Atlas como casos de
[modelos derivados](ontahi://plans/164-derived-models-projections-and-provenance). En el
ejemplo, interesa qué revisión se tradujo, mediante qué operación y cuándo queda desactualizada.
Como prueba de [composición semántica](ontahi://plans/160-semantic-modules-composition-and-system-boundaries),
llevar los hilos de comentarios de libros a ítems de Atlas. El [plan de extracción de conversaciones
de BookOps](bookops://plans/113-bookops-conversations-capability-extraction) aporta el caso de origen.
La prueba debería mostrar qué se comparte y cómo cada host aporta el objetivo del hilo, sus
permisos y su interfaz.

**Resources y cuotas.** Usar traducciones para mostrar cómo se combinan una operación
durable, un recurso elegido por el host, políticas de admisión y cuotas, y un artefacto derivado
vinculado a la revisión fuente. Mostrar la composición como línea en desarrollo. Comparar con
un índice de búsqueda, donde el recurso puede ser Algolia y el resultado derivado es el índice.

**Pregunta de investigación.** ¿Qué patrones de
[Patterns of Enterprise Application Architecture](https://martinfowler.com/eaaCatalog/) se pueden
expresar con el núcleo de Ontahí? Empezar con Domain Model, Data Mapper y Unit of Work. Para
cada patrón, contrastar su intención y garantías con un ejemplo ejecutable y registrar qué
aporta el núcleo, qué depende de un adaptador y qué queda en la aplicación.

### Sistema visual

Reveal.js, fondo oscuro, tipografía sans para conceptos y monospace para código; cajas finas,
subgrafos y relaciones; color semántico estable pero nunca como único diferenciador. Paleta de
trabajo: canvas `#11171e`, computación `#82a9b8`, interacción `#b5a1d1`, efectos/recursos
`#d3b57e`, evolución verde suave y texto `#e7edf2`.

Diagramas mínimos para el recorrido principal:

1. mapa de cuatro lentes;
2. lenguaje/representación -> intérpretes, runtimes o generación;
3. un sistema con clusters y topologías heterogéneas mediante Runtime Protocol;
4. los tres problemas de composición;
5. escala computacional y diferencia entre durable execution e Interaction;
6. Ontahí/Atlas y el circuito recursivo hasta comunidad y feedback.

Los diagramas restantes se producirán sólo si sobreviven al presupuesto de tiempo.

### Estado visible de cada afirmación

Toda capacidad arquitectónica relevante llevará una de tres etiquetas:

- **Implemented**: comportamiento ejecutable con evidencia concreta;
- **Experimental**: prueba acotada cuya forma general sigue abierta;
- **Research Direction**: pregunta o target shape aún no probado.

La etiqueta se asigna por afirmación, no por tema completo. Una slide puede contener partes en
estados diferentes.

## Execution Slices

1. **Reconciliar conocimiento**: completar la matriz de conceptos/evidencia; enriquecer el Item más
   pequeño cuando aparezca conocimiento durable; dejar aquí sólo decisiones de la charla.
2. **Cerrar alcance narrativo**: fijar audiencia, objetivo, tesis, arco, bloques, tiempo y material de
   backup.
3. **Probar demos**: ensayar Todo e invitaciones, medir su duración y preparar respaldos.
4. **Storyboard de baja fidelidad**: una fila por slide con propósito, evidencia, visual/demo,
   transición, estado y tiempo acumulado.
5. **Sistema visual y diagramas**: producir componentes, leyenda semántica y seis diagramas
   prioritarios; verificar legibilidad a distancia y sin color.
6. **Implementación Reveal.js**: integrar storyboard, código real, notas, fragments y fallbacks sin
   crear infraestructura general prematura.
7. **Atlas mínimo**: registrar identidad, audiencia, propósito, secciones, referencias y revisión de
   la presentación; comprobar que el Item navega hacia conocimiento y planes sin duplicarlos.
8. **Ensayo y entrega**: realizar un ensayo técnico y uno completo; recortar antes de agregar tiempo;
   congelar revisión presentada y capturar preguntas/feedback para triage posterior.

## Checkpoint · Interacción de Todo

El bloque de Ontahí suma una demostración animada de fragmentación, acoplamiento y rigidez, y
muestra cómo el intérprete convierte texto en una invocación completa o con un argumento pendiente.
La slide de creación de listas enlaza al grafo de
[Creación inteligente de listas](ontahi://atlas/todo-app/create-list-from-chat).
El inspector abre las stories de revisión y resultados en contexto y permite volver a su estado
inicial. El Storybook local incluye el renderer real de Todo cuando el checkout de Ontahí está
junto al de Atlas.

## Checkpoint · Recorrido guiado

El mapa enlaza los conceptos del modelo y del runtime con sus ítems en Atlas. Los
acercamientos a Entidades y Relaciones llevan a la primera demo de Todo. El bloque
de modelos muestra el contexto junto a la sugerencia estructurada y, en el chat,
la invocación que se ejecuta tras la aprobación. El tramo de Atlas empieza desde
el árbol y la búsqueda y sigue el flujo de invitaciones hasta Settings y su evidencia.

## Verification

- [ ] Cada afirmación central tiene estado y evidencia verificable.
- [ ] Ningún concepto arquitectónico nuevo vive solamente en slides o en este Plan.
- [ ] El recorrido principal cabe en 75 minutos. El ensayo mide los actos y confirma el espacio
      reservado para 20–30 minutos de discusión.
- [ ] Se muestran como máximo dos demos principales y cada una tiene fallback ensayado.
- [ ] Código y sintaxis son reales o están marcados explícitamente como pseudocódigo.
- [ ] Los seis diagramas prioritarios usan una leyenda consistente y son legibles a distancia.
- [ ] Ontology y Work/Change se distinguen tanto en el contenido como en la demo de Atlas.
- [ ] La presentación referencia Items canónicos y conserva su propia audiencia/narrativa.
- [ ] Se guarda una revisión de lo presentado y el feedback posterior se clasifica antes de
      incorporarlo al modelo.

## Decisions

1. El plan de la charla no será la fuente de verdad de las ideas de Ontahí o Atlas.
2. Living Knowledge Artifact entra como concepto durable; Presentation, Revision y Event siguen
   siendo preguntas abiertas hasta que el exemplar produzca evidencia.
3. Se prioriza profundidad en pocas líneas sobre un catálogo completo.
4. Las cuatro dimensiones se usan como lentes narrativos que se superponen, no como paquetes ni
   como una taxonomía cerrada del runtime.
5. El corte de alcance se decide mediante evidencia y ensayo, no extendiendo automáticamente la
   duración.

## Open Questions

### Feedback de API desde la demo de Todo

La demo de Todo aportó evidencia sobre propiedad de tareas, montaje del runtime y consultas
relacionales. Las propuestas y sus pruebas viven en
[Spike: API de Todo de punta a punta](ontahi://plans/172-todo-end-to-end-api-spike).
Para la charla queda el código verificado.

1. ¿Dónde vivirá el código fuente de la presentación y qué Source será su autoridad?
2. ¿Cuál combinación de demos maximiza profundidad y confiabilidad dentro del tiempo disponible?
3. ¿Qué fecha y espacio físico tiene la charla, y qué restricciones de red, pantalla y audio hay?
4. ¿Qué versión de Ontahí y Atlas se congelará como horizonte de evidencia?
5. ¿El nombre público será “Micelio”, el título técnico propuesto o ambos en niveles distintos?

## Closure / Evolution

### Goals and presenter-view checkpoint

The Ontahí block introduces the Goals, then shows how entities, relations, operations,
runtime and persistence form an executable system. The topology diagram puts the shared
contract above three placements for UI, runtime and data: client-only, client-server
and hybrid.

Todo first shows the domain declarations and durable behavior. The TodoList declaration
and its Inbox selection are immediately followed by the Node and React readings of that
selection. The composition slides revisit topology through the two React read paths.
The second Todo segment covers interpretation and Model Operations. The live Variants
segment uses the DevTools selector and keeps the detailed comparison in backup. Respond
to Invitation remains the primary Atlas demo.

The opening roadmap is the first slide Item under Micelio. Its Reveal Markdown holds the
projected content and author note. The local author view shows the preview and note
and can open the projected slide independently. One slide is registered for this pilot.

Este plan queda listo para ejecución. El primer checkpoint debe cerrar la matriz de evidencia y el
presupuesto narrativo antes de producir slides de alta fidelidad. Cualquier capacidad reusable
descubierta durante la preparación se extraerá al repositorio que la posea y se vinculará desde
este plan; cualquier mejora no necesaria para dar la charla se convertirá en follow-up y no
bloqueará la entrega.
