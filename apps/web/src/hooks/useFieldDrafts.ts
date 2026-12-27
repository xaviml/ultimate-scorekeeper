import { useState } from 'react';

/**
 * Whatever is being typed into a form's fields, by field name, until it is finished.
 * It belongs to the form's owner rather than to each field, so that something which
 * rewrites the values from outside (choosing a template) can drop every half-typed one.
 */
export interface FieldDrafts {
  values: Readonly<Record<string, string>>;
  set: (name: string, text: string) => void;
  drop: (name: string) => void;
  clear: () => void;
}

export function useFieldDrafts(): FieldDrafts {
  const [values, setValues] = useState<Record<string, string>>({});
  return {
    values,
    set: (name, text) => setValues((d) => ({ ...d, [name]: text })),
    drop: (name) =>
      setValues((d) => {
        const rest = { ...d };
        delete rest[name];
        return rest;
      }),
    clear: () => setValues({}),
  };
}
