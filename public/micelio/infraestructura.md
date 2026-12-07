<!-- .slide: id="infraestructura-ontahi" data-location="I · Ontahí / Construir" -->

## Qué podemos elegir al montar el sistema

<div class="diagram work-grid">
  <div class="diagram-box"><strong>Datos</strong><small>Memoria, PostgreSQL, MySQL y Supabase</small></div>
  <div class="diagram-box"><strong>Transporte y hosts</strong><small>HTTP y WebSocket · Express y Next.js</small></div>
  <div class="diagram-box"><strong>Ejecución durable</strong><small>Ejecutor local y Vercel Workflows. Estado de tareas en PostgreSQL, MySQL o Supabase</small></div>
  <div class="diagram-box"><strong>Observabilidad</strong><small>OpenTelemetry · exportación OTLP a destinos como SigNoz y Axiom</small></div>
</div>

Note:
Volver al montaje de Todo y señalar dónde se eligen estos mecanismos. Los adaptadores de almacenamiento guardan el estado de las tareas.
Vercel Workflows es un runtime de ejecución durable. El host configura los
exportadores de telemetría; SigNoz y Axiom son destinos OTLP.


---

<!-- .slide: id="adopcion-ontahi" data-location="I · Ontahí / Construir" -->

## Adoptar Ontahí por capas

<div class="diagram work-grid">
  <div class="diagram-box"><strong>Una operación</strong><small>Modelar una parte del dominio y montarla en una aplicación existente.</small></div>
  <div class="diagram-box"><strong>Una frontera HTTP</strong><small>Integrar clientes y servicios desde el stack que ya usan.</small></div>
  <div class="diagram-box"><strong>Adaptadores</strong><small>Conectar persistencia y observabilidad al montar el runtime.</small></div>
  <div class="diagram-box"><strong>Interfaces propias</strong><small>Diseñar la UI y consumir el modelo a través del runtime.</small></div>
</div>

Note:
La adopción puede empezar en cualquiera de estas fronteras. Usar el montaje en Express
y la llamada desde React o Node para mostrar dos entradas reales. Si una plataforma
necesita otra integración, la pregunta es qué contrato tiene que implementar su adaptador.
