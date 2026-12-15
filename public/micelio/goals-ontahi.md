<!-- .slide: id="goals-ontahi" data-location="I · Ontahí / Diseño" -->

## ¿Qué buscamos con Ontahí?

| Goal candidato | Pregunta de diseño |
| --- | --- |
| Independencia semántica | ¿Podemos expresar la regla de dominio en términos propios? |
| Independencia de ejecución | ¿En qué otros lugares puede ejecutarse con las mismas garantías? |
| Integridad del sistema | ¿Qué debe seguir siendo cierto si algo falla o cambia? |
| Observabilidad semántica | ¿Podemos explicar qué pasó usando conceptos del dominio? |
| Evolución experimental | ¿Qué podemos aprender al comparar dos formas de hacer lo mismo? |

Note:
Presentar los cinco como preguntas que reaparecen durante la charla. Son candidatos.
El trabajo con runtimes y placements ayudó a formular Execution Independence.
Las notas de Ontahí en docs/primary-goals.md y el Plan 181 mantienen abierta la relación
entre Experimental Evolution e Intentional Evolution.

---

<!-- .slide: id="topologias-ontahi" data-location="I · Ontahí / Diseño" -->

## Un modelo en tres topologías

<div class="diagram-box"><strong>El mismo contrato de dominio</strong><small>Agregar una entrada al diario y conservar su orden</small></div>

<div class="diagram diagram-row three">
  <div class="diagram-box"><strong>POC en el cliente</strong><small>El navegador ejecuta y guarda los datos localmente</small></div>
  <div class="diagram-box atlas"><strong>Cliente y servidor</strong><small>El cliente invoca. El servidor ejecuta y controla las escrituras</small></div>
  <div class="diagram-box research"><strong>Híbrido</strong><small>Una parte se ejecuta localmente. Otra se delega al runtime con las capacidades requeridas</small></div>
</div>

<p>¿Qué cambia de lugar? ¿Qué garantías tienen que acompañar a la operación?</p>

Note:
Las tres columnas son un recorrido de diseño. Señalar dónde quedan el evaluador, el estado
y la autoridad. La independencia semántica permite expresar el contrato en vocabulario del
dominio. La independencia de ejecución exige probar el contrato en cada placement elegible.
El piloto comparó Node y Chromium y observó el mismo orden y rechazo de texto en blanco.
Ese resultado tiene alcance acotado. La topología híbrida exige explicitar la autoridad
y comprobar sus garantías. Fuentes: Planes 142h, 179 y artefacto Gratitude Journal del Plan 165.
