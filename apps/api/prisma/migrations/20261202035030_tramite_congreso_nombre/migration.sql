-- Nombre visible del tramite CONGRESO: se pide tambien desde talleres y ferias.
-- Solo datos; una base nueva lo recibe ya con este nombre al cargar los tramites.
UPDATE "tipos_tramite" SET "nombre" = 'Congreso, taller o feria' WHERE "codigo" = 'CONGRESO';
