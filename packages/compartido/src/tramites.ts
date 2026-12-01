import { z } from 'zod';

/**
 * Formulario de un tipo de tramite (tipos_tramite.esquema_campos) y validacion de sus
 * respuestas (solicitudes.datos). La web dibuja el formulario y la API valida con el
 * mismo esquema.
 */
export const TIPOS_CAMPO = ['texto', 'numero', 'fecha', 'seleccion', 'archivo'] as const;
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

export const esquemaCamposSchema = z.array(campoSchema);

function validadorDeCampo(campo: Campo): z.ZodType {
  switch (campo.tipo) {
    case 'texto':
      return z.string().trim().min(1).max(5000);
    case 'numero':
      return z.number(); // en zod 4 ya excluye Infinity y NaN
    case 'fecha':
      return z.iso.date();
    case 'seleccion': {
      const valores = (campo.opciones ?? []).map((o) => o.valor);
      return z.string().refine((v) => valores.includes(v), { error: 'Opcion no valida' });
    }
    case 'archivo':
      // Referencia al documento ya subido (documentos.id).
      return z.number().int().positive();
  }
}

/**
 * Esquema zod para las respuestas de un formulario: los obligatorios deben venir, los
 * opcionales pueden faltar, y no se aceptan claves que el formulario no tiene.
 */
export function validadorDeDatos(campos: Campo[]): z.ZodType<Record<string, unknown>> {
  const forma: Record<string, z.ZodType> = {};
  for (const campo of campos) {
    const validador = validadorDeCampo(campo);
    forma[campo.clave] = campo.obligatorio ? validador : validador.optional();
  }
  return z.strictObject(forma);
}
