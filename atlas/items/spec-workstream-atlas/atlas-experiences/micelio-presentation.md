---
id: spec-workstream-atlas.atlas-experiences.micelio-presentation
kind: artifact
title: "Micelio: del modelo de dominio al sistema en ejecución"
parent: spec-workstream-atlas.atlas-experiences.living-knowledge-artifact
status: shaping
horizon: now
language: es
relatedPlans:
  - plans/next/164-micelio-ontahi-atlas-presentation.md
---

**Audiencia:** comunidad de Uqbar.

**Propósito:** mostrar cómo una regla del dominio se convierte en comportamiento ejecutable y
cómo Atlas conserva el conocimiento que usamos para explicarlo.

[Abrir vista de autor](/micelio/autor.html)

## Estructura de la charla

La portada presenta Micelio. El mapa siguiente conecta tres escalas del mismo problema:
cómo expresamos lo que un sistema sabe, cómo lo ejecutamos y cómo sostenemos ese conocimiento
cuando cambia. [Mapa proyectado](../../../../public/micelio/recorrido.md).

**Primera mitad · Lo que existe**

1. **Entender Ontahí.** Fragmentación, acoplamiento e introspección. Presentar el modelo
   computacional y usar las cuatro dimensiones como mapa
   ([[ontahi.model.system-model-lenses|System Model Lenses]]).
2. **Construir con Ontahí.** Definir entidades y relaciones en Todo, componer persistencia y host,
   y usar el modelo desde Node y React. Mostrar el transporte y DevTools desde ese uso.
   Cuando el usuario deja de consultar tareas y empieza a cambiarlas, Todo introduce operaciones,
   eventos y [[ontahi.model.unit-of-work|Unit of Work]]. Elegir una prueba para desarrollar
   y usar exportación durable, chats e ingresses como puentes según el tiempo disponible.
3. **Atlas y desarrollo recursivo.** Pasar del sistema ejecutable al conocimiento y al trabajo sobre
   el sistema. Mostrar Atlas en funcionamiento, sus fuentes y cómo Ontahí construye Atlas mientras
   Atlas ayuda a desarrollar ambos. Abrir la ficha de la propia charla.

**Transición.** «Esto es lo que estamos construyendo hoy. ¿Qué más se vuelve posible?»

**Segunda mitad · Lo que podemos investigar**

4. **Investigación.** Dar protagonismo a lenguajes, intérpretes, compiladores y runtimes heterogéneos.
   Retomar Runtime Protocol y explorar composición, granularidad computacional, ejecución durable
   e interacciones. Desarrollar implementación progresiva, evolución del comportamiento, Model
   Support y gobernanza de recursos. Distinguir capacidades implementadas, experimentos y preguntas.
5. **Comunidad y evolución continua.** Cerrar el circuito Ontahí → Atlas → presentación → Uqbar.
   Abrir preguntas de investigación, enseñanza y colaboración.

La presentación se organiza por bloques de Markdown. La ficha conserva el índice y las referencias
a los conceptos. Reveal.js carga el contenido proyectable y sus notas.

### Presupuesto de tiempo

Formato de trabajo para el ensayo: 75 minutos de exposición y 20–30 minutos de discusión.

| Acto | Minutos | Acumulado |
| --- | ---: | ---: |
| I. Entender Ontahí | 10 | 10 |
| II. Construir con Ontahí | 12 | 22 |
| III. Atlas y desarrollo recursivo | 15 | 37 |
| IV. Investigación | 32 | 69 |
| V. Comunidad y evolución continua | 6 | 75 |

La transición a investigación queda en el minuto 37 como referencia para el ensayo.

### Diagramas guía

| Referencias | Papel en el recorrido |
| --- | --- |
| 01–02 | Modelo semántico, runtime y adaptadores. Mapa de las cuatro dimensiones. |
| 03–04 | Lenguaje, representación canónica y estrategias de ejecución. Runtime Protocol y topologías heterogéneas como investigación. |
| 05–08 | Composición computacional, estructural y de concerns. Escala desde efectos hasta interacciones. Insertar aquí la demo de ejecución durable. |
| 09–12 | Implementación progresiva, variantes, gobernanza de recursos y reflexión. |
| 13–15 | Ontahí y Atlas, ontología y trabajo, recursividad y coevolución. |
| 16–19 | La charla como artefacto vivo, revisión sugerida como hipótesis y cierre con Uqbar. |
| 20 | Lenguaje visual compartido para toda la charla. |

El color identifica el papel de cada elemento. Azul para modelo y computación, violeta para
composición e interacción, ocre para efectos y recursos y verde para evolución y feedback.
Usar líneas continuas para estructura y discontinuas para vínculos lógicos o asincrónicos,
con etiquetas cuando el sentido no se deduzca de la figura.

La slide «Crear una lista desde el chat» enlaza a
[[ontahi.examples.todo.create-list-from-chat|Creación inteligente de listas]] para pasar del flujo
proyectado a su grafo. La revisión y los outcomes se pueden inspeccionar con las stories de Todo.

El mapa del sistema enlaza sus conceptos con los ítems de Ontahí. El recorrido
acerca Entidades y Relaciones usando Todo y pasa de la sugerencia estructurada a
la invocación que el intérprete propone para aprobación.
