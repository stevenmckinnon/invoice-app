/**
 * A form's values when a fresh copy of the record arrives: the fresh copy,
 * except where something has been typed since the form last matched it.
 * `base` is what it last matched, either the copy it loaded or what was saved.
 */
export const keepTyped = <T extends object>({
  fresh,
  base,
  current,
}: {
  fresh: T;
  base: T;
  current: T;
}): T => {
  const next = { ...fresh };
  for (const key of Object.keys(fresh) as Array<keyof T>) {
    if (current[key] !== base[key]) next[key] = current[key];
  }
  return next;
};
