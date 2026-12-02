-- Restricciones del motor de aprobacion. Van aparte de la migracion que agrega OMITIDA
-- porque un valor nuevo de enum no se puede usar en la misma transaccion que lo crea.

-- Solo el sistema firma sin aprobador, y solo para omitir un paso opcional vencido.
ALTER TABLE "aprobaciones" ADD CONSTRAINT "aprobaciones_aprobador_o_omitida"
  CHECK (aprobador_id IS NOT NULL OR decision = 'OMITIDA');

ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_rango_fechas"
  CHECK (fecha_retorno IS NULL OR fecha_salida IS NULL OR fecha_retorno >= fecha_salida);

-- Las fechas que gobiernan el tramite pasan de datos (Json) a columnas. Solo se mueven
-- las que tienen formato AAAA-MM-DD; la clave sale de datos en cualquier caso.
UPDATE "solicitudes" s
SET fecha_salida = CASE WHEN s.datos->>'fechaSalida' ~ '^\d{4}-\d{2}-\d{2}$'
                        THEN (s.datos->>'fechaSalida')::date END,
    fecha_retorno = CASE WHEN s.datos->>'fechaRetorno' ~ '^\d{4}-\d{2}-\d{2}$'
                         THEN (s.datos->>'fechaRetorno')::date END,
    datos = s.datos - 'fechaSalida' - 'fechaRetorno'
FROM "tipos_tramite" t
WHERE t.id = s.tipo_tramite_id AND t.codigo IN ('HACKATON', 'CONGRESO')
  AND (s.datos ? 'fechaSalida' OR s.datos ? 'fechaRetorno');

UPDATE "solicitudes" s
SET fecha_salida = CASE WHEN s.datos->>'fechaVisita' ~ '^\d{4}-\d{2}-\d{2}$'
                        THEN (s.datos->>'fechaVisita')::date END,
    fecha_retorno = CASE WHEN s.datos->>'fechaVisita' ~ '^\d{4}-\d{2}-\d{2}$'
                         THEN (s.datos->>'fechaVisita')::date END,
    datos = s.datos - 'fechaVisita'
FROM "tipos_tramite" t
WHERE t.id = s.tipo_tramite_id AND t.codigo = 'VISITA_TECNICA' AND s.datos ? 'fechaVisita';

UPDATE "solicitudes" s
SET fecha_salida = CASE WHEN s.datos->>'fechaInicio' ~ '^\d{4}-\d{2}-\d{2}$'
                        THEN (s.datos->>'fechaInicio')::date END,
    fecha_retorno = CASE WHEN s.datos->>'fechaFin' ~ '^\d{4}-\d{2}-\d{2}$'
                         THEN (s.datos->>'fechaFin')::date END,
    datos = s.datos - 'fechaInicio' - 'fechaFin'
FROM "tipos_tramite" t
WHERE t.id = s.tipo_tramite_id AND t.codigo = 'JUSTIFICACION'
  AND (s.datos ? 'fechaInicio' OR s.datos ? 'fechaFin');

-- El paso actual de las solicitudes ya enviadas empezo con su ultima firma o con el envio.
UPDATE "solicitudes" s
SET paso_iniciado_en = COALESCE(
  (SELECT max(a.firmada_en) FROM "aprobaciones" a WHERE a.solicitud_id = s.id),
  s.enviada_en,
  s.actualizada_en
)
WHERE s.paso_actual IS NOT NULL AND s.paso_iniciado_en IS NULL;
