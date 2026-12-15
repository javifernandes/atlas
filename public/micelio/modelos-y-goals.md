<!-- .slide: id="modelos-y-goals" data-location="I · Ontahí / Modelos" -->

## Dos lugares para usar un modelo

<div class="diagram diagram-row">
  <div class="diagram-box"><strong>Interpretar el pedido</strong><small>El intérprete propone una operación existente y busca los argumentos que faltan</small></div>
  <div class="diagram-box atlas"><strong>Implementar una operación</strong><small>Una Model Operation usa un modelo para producir un resultado bajo un contrato declarado</small></div>
</div>

<p>El contrato expresa el significado y las garantías. Las variantes permiten probar cambios y observar su efecto.</p>

Note:
Conectar con completeAll. En el primer caso el modelo traduce lenguaje natural a una
invocación de la operación que acabamos de ver. Variar el intérprete cambia esa traducción.
En el segundo caso, como suggestNextItem, el modelo participa en la implementación de la
operación. El contrato de dominio hace explícitos sus límites de entrada, salida y autoridad.
Eso conecta independencia semántica con integridad. Activity permite observar qué variante
intervino y comparar resultados, que es el vínculo con observabilidad y evolución experimental.
Independencia de ejecución entra cuando cambiamos dónde se evalúa, y requiere su propia prueba.
