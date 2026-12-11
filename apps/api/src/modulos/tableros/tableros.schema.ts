/**
 * Los tableros no reciben entrada (ni body, ni query, ni params): cada uno se arma con el
 * usuario de la sesion y el reloj. Aqui viven sus contratos, que vienen de compartido.
 */
export {
  ROLES_TABLERO,
  type TableroComunidad,
  type TableroDireccion,
  type TableroEstudiante,
  type TableroFirmante,
} from '@convoca/compartido';
