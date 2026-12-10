"use client";

import { useEffect, useRef, useState } from "react";
import { checkCustomer, type Customer } from "@/lib/customer";

export type Field = { name: Exclude<keyof Customer, "ubicacion">; label: string; props?: React.InputHTMLAttributes<HTMLInputElement> };

/** Ventana para editar unos cuantos datos, como los popovers de la app. Se abre al montarse. */
export function EditDialog({ title, fields, value, onSave, onClose }: {
  title: string;
  fields: Field[];
  value: Customer;
  onSave: (changes: Partial<Customer>) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(value);
  const [tried, setTried] = useState(false);
  const errors = tried ? checkCustomer(draft) : {};

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    const all = checkCustomer(draft);
    const bad = fields.find((f) => all[f.name]);
    if (bad) document.getElementById(`c-${bad.name}`)?.focus();
    else onSave(Object.fromEntries(fields.map((f) => [f.name, draft[f.name].trim()])));
  };

  return (
    <dialog ref={ref} className="pop" aria-labelledby="pop-title" onClose={onClose} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={submit} noValidate>
        <h2 id="pop-title">{title}</h2>
        {fields.map(({ name, label, props }) => (
          <label key={name} htmlFor={`c-${name}`}>
            {label}
            <input id={`c-${name}`} value={draft[name]} maxLength={120} aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `e-${name}` : undefined} onChange={(e) => setDraft({ ...draft, [name]: e.target.value })} {...props} />
            {errors[name] && <span id={`e-${name}`} className="dark-error">{errors[name]}</span>}
          </label>
        ))}
        <button type="submit" className="pill">Aceptar</button>
        <button type="button" className="pop-cancel" onClick={onClose}>Cancelar</button>
      </form>
    </dialog>
  );
}
