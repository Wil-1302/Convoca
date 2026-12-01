import { z } from 'zod';

/**
 * Formulario de un tipo de tramite (tipos_tramite.esquema_campos) y validacion de sus
 * respuestas (solicitudes.datos). La web dibuja el formulario y la API valida con el
 * mismo esquema.
 */
export const TIPOS_CAMPO = [
  'texto',
  'numero',
  'fecha',
  'seleccion',
  'booleano',
  'archivo',
] as const;
export type TipoCampo = (typeof TIPOS_CAMPO)[number];

// `type` y no `interface`: Prisma exige que los valores Json tengan firma de indice.
export type Opcion = {
  valor: string;
  etiqueta: string;
};

export type Campo = {
  clave: string;
  etiqueta: string;
  tipo: TipoCampo;
  obligatorio: boolean;
  opciones?: Opcion[];
};

export const campoSchema = z
  .object({
    clave: z.string().regex(/^[a-zA-Z][a-zA-Z0-9]*$/),
    etiqueta: z.string().min(1),
    tipo: z.enum(TIPOS_CAMPO),
    obligatorio: z.boolean(),
    opciones: z
      .array(z.object({ valor: z.string().min(1), etiqueta: z.string().min(1) }))
      .optional(),
  })
  .refine((c) => c.tipo !== 'seleccion' || (c.opciones?.length ?? 0) > 0, {
    error: 'Un campo de seleccion necesita opciones',
  });

export const esquemaCamposSchema = z
  .array(campoSchema)
  .refine((campos) => new Set(campos.map((c) => c.clave)).size === campos.length, {
    error: 'Hay claves de campo repetidas',
  });

function esquemaDeCampo(campo: Campo): z.ZodType {
  switch (campo.tipo) {
    case 'texto':
      return z.string().trim().min(1, 'Completa este campo').max(5000);
    case 'numero':
      return z.number(); // en zod 4 ya excluye Infinity y NaN
    case 'fecha':
      return z.iso.date('Usa el formato AAAA-MM-DD');
    case 'seleccion': {
      const valores = (campo.opciones ?? []).map((o) => o.valor);
      return z.string().refine((v) => valores.includes(v), { error: 'Elige una de las opciones' });
    }
    case 'booleano':
      return z.boolean();
    case 'archivo':
      // Id del documento ya subido para esta solicitud (documentos.id).
      return z.number().int().positive();
  }
}

/** Un campo vacio que manda un formulario ("" o null) cuenta como ausente. */
const vacioAAusente = (valor: unknown): unknown =>
  valor === '' || valor === null ? undefined : valor;

export interface OpcionesEsquemaDatos {
  /**
   * Para un BORRADOR: ningun campo es obligatorio todavia, pero lo que venga debe tener
   * el tipo correcto. Al enviar se valida completo.
   */
  parcial?: boolean;
}

/**
 * Construye en tiempo de ejecucion el esquema zod de las respuestas a un formulario de
 * tramite (solicitudes.datos) a partir de su esquemaCampos. La API y la web validan con
 * este mismo esquema.
 *   - texto: no vacio; numero; fecha "AAAA-MM-DD"; seleccion: uno de los valores de
 *     opciones; booleano; archivo: id de un documento.
 *   - Obligatorio: debe venir. Opcional: puede faltar ("" y null cuentan como ausente).
 *   - Claves que el formulario no tiene se rechazan.
 */
export function construirEsquemaDatos(
  campos: Campo[],
  opciones: OpcionesEsquemaDatos = {},
): z.ZodType<Record<string, unknown>> {
  const forma: Record<string, z.ZodType> = {};
  for (const campo of campos) {
    const esquema = esquemaDeCampo(campo);
    forma[campo.clave] =
      campo.obligatorio && !opciones.parcial
        ? esquema
        : z.preprocess(vacioAAusente, esquema.optional());
  }
  return z.strictObject(forma);
}
