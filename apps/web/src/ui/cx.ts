/** Une clases condicionales: cx('a', falso && 'b', 'c') -> 'a c'. */
export function cx(...clases: (string | false | null | undefined)[]): string {
  return clases.filter(Boolean).join(' ');
}
