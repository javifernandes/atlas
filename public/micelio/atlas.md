<!-- .slide: id="atlas" data-location="II · Atlas / Evolución" -->

<div class="atlas-bridge">
  <h2>¿Cómo evoluciona el sistema que acabamos de construir?</h2>
  <p>Atlas vincula las definiciones del sistema con las decisiones, las pruebas y el trabajo que las cambian.</p>
</div>

Note:
Retomar el experimento de Todo. Agregar disponibilidad cambia el modelo. Decidir si mejora
la sugerencia requiere hipótesis, casos y evidencia. Esa es la entrada a Atlas.

---

<!-- .slide: id="atlas-ontologia-trabajo" data-location="II · Atlas / Evolución" -->

## Lo que el sistema es y cómo cambia

<div class="diagram work-grid">
  <div class="diagram-box atlas"><strong>Ontología</strong><small>Entidades, operaciones, interacciones y relaciones</small></div>
  <div class="diagram-box"><strong>Trabajo</strong><small>Decisiones, planes y cambios</small></div>
  <div class="diagram-box atlas"><strong>Proyectos, paquetes y artefactos</strong><small>Organizan y materializan las definiciones</small></div>
  <div class="diagram-box"><strong>Evidencia, versiones y releases</strong><small>Vinculan el trabajo con lo que cambió y cuándo se publicó</small></div>
</div>

Note:
Abrir una interacción en la ontología y seguir sus vínculos hacia el plan y el board.
Leer el diagrama por columnas. Los proyectos y paquetes organizan las definiciones y
sus artefactos. La evidencia se vincula al trabajo y también a los ítems que cambiaron.
Una versión identifica un estado del paquete; un release sitúa qué se publicó.
Mostrar cómo Ontahí construye Atlas y Atlas registra el desarrollo de ambos.

---

<!-- .slide: id="atlas-invitaciones" data-location="II · Atlas / Evolución" -->

## ¿Qué pasa al abrir una invitación?

El owner ofrece acceso. Este es el recorrido del destinatario.

<div class="diagram diagram-triptych">
  <div class="diagram-box"><strong>Abrir el enlace</strong><small>Atlas resuelve la invitación y comprueba si sigue vigente.</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box atlas"><strong>Probar identidad</strong><small>Si la cuenta coincide, Claim vincula al destinatario.</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box atlas"><strong>Responder</strong><small>Accept activa el acceso. Decline cierra la invitación.</small></div>
</div>

<p>Si la cuenta no coincide, Atlas ofrece cambiar de cuenta.</p>

<a class="demo-launch" href="/?full=atlas:spec-workstream-atlas.access-identity.workspace.respond-to-invitation" target="_blank" rel="noopener noreferrer">Abrir el diagrama de interacción en Atlas ↗</a>

Note:
En el ítem de Atlas, mostrar el diagrama Activity. Seguir un recorrido desde Open
invitation URL, pasando por resolución de contexto y prueba de identidad, hasta Claim
y la decisión de aceptar o rechazar. Señalar las salidas cuando la invitación no está
disponible o la identidad no coincide.

---

<!-- .slide: id="atlas-invitaciones-operaciones" data-location="II · Atlas / Evolución" -->

## Qué cambia con cada operación

| Operación | Estado resultante | Efecto |
| --- | --- | --- |
| <a href="/?full=atlas:spec-workstream-atlas.access-identity.workspace.invitation.invite" target="_blank" rel="noopener noreferrer">Invite</a> | Pending | Registra el destinatario y el rol ofrecido. |
| <a href="/?full=atlas:spec-workstream-atlas.access-identity.workspace.invitation.claim" target="_blank" rel="noopener noreferrer">Claim</a> | Claimed | Vincula la invitación a quien prueba su identidad. |
| <a href="/?full=atlas:spec-workstream-atlas.access-identity.workspace.invitation.accept" target="_blank" rel="noopener noreferrer">Accept</a> | Accepted | Activa la membresía con el rol ofrecido en la misma transacción. |
| <a href="/?full=atlas:spec-workstream-atlas.access-identity.workspace.invitation.decline" target="_blank" rel="noopener noreferrer">Decline</a> | Declined | Cierra la invitación sin crear una membresía. |

<a class="demo-launch" href="/?full=atlas:spec-workstream-atlas.access-identity.workspace.invitation" target="_blank" rel="noopener noreferrer">Abrir Workspace Invitation y sus estados ↗</a>

Note:
Abrir Workspace Invitation y leer Pending y Claimed en el diagrama de estados.
Desde el diagrama Activity, seguir el vínculo a Accept. Mostrar la precondición
de identidad y el efecto sobre Membership. El acceso llega al aceptar, después de
que Claim haya vinculado al destinatario.

---

<!-- .slide: id="atlas-invitaciones-evidence" data-location="II · Atlas / Evolución" -->

## Del diagrama a una pantalla comprobable

<div class="diagram diagram-row three">
  <div class="diagram-box atlas"><strong>Choose response</strong><small>La persona puede aceptar o rechazar.</small></div>
  <div class="diagram-box atlas"><strong>Identity mismatch</strong><small>La cuenta actual no puede reclamar la invitación.</small></div>
  <div class="diagram-box atlas"><strong>Accepted</strong><small>La interfaz confirma el acceso al workspace.</small></div>
</div>

<p><a class="demo-launch" href="/?full=atlas:spec-workstream-atlas.access-identity.workspace.respond-to-invitation" target="_blank" rel="noopener noreferrer">Ver Evidence en la interacción de Atlas ↗</a></p>

Note:
En Overview de Respond to Invitation, cambiar de Graph a Evidence. Elegir Choose response
y ubicar su actividad en el diagrama. Cambiar a Identity mismatch para mostrar
la salida alternativa y a Accepted para ver el resultado. Las stories reproducen
estados de la interfaz con datos controlados. Usar Open in Storybook para ampliar
una story, y volver a las slides antes de abrir Settings.

---

<!-- .slide: id="atlas-invitaciones-settings" data-location="II · Atlas / Evolución" -->

## Invitar desde Settings

<div class="diagram diagram-triptych">
  <div class="diagram-box"><strong>People</strong><small>Buscar un contribuidor en Contributors to review</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box"><strong>Viewer → Invite</strong><small>Ofrecer acceso de lectura</small></div>
  <span class="arrow" aria-hidden="true">→</span>
  <div class="diagram-box atlas"><strong>Pending invitation</strong><small>Atlas registra la oferta. La membresía se activa al aceptar.</small></div>
</div>

<a class="demo-launch" href="/w/atlas/settings?section=people" target="_blank" rel="noopener noreferrer">Abrir Settings → People ↗</a>

Note:
Abrir la pantalla real con una sesión de owner del workspace Atlas. Usar un
contribuidor de prueba preparado para el ensayo. Elegir Viewer, pulsar Invite y
seguir el cambio de la acción al estado Pending invitation. Compararlo con el
estado Pending del modelo y mostrar que la persona aún figura como contribuidor
por revisar. Volver a las slides para cerrar el bloque.

---

<!-- .slide: id="ontahi-y-atlas" data-location="II · Atlas / Evolución" -->

## Ontahí y Atlas, por separado y juntos

<div class="diagram diagram-row three">
  <div class="diagram-box"><strong>Ontahí</strong><small>Modelar y ejecutar una aplicación en su propio stack.</small></div>
  <div class="diagram-box atlas"><strong>Atlas</strong><small>Organizar conocimiento y trabajo sobre sistemas construidos con cualquier stack.</small></div>
  <div class="diagram-box research"><strong>Juntos</strong><small>Vincular lo que ejecuta el sistema con las definiciones, decisiones y evidencia de su evolución.</small></div>
</div>

Note:
Todo muestra Ontahí por su cuenta. Atlas puede describir y acompañar el trabajo sobre cualquier
sistema. Al usar ambos, podemos seguir una operación desde el modelo que la ejecuta hasta la
interacción, la evidencia y el trabajo que la cambia. Retomar lo que acabamos de ver en invitaciones.
