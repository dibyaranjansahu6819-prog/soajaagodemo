import { useState } from 'react';
import type { RegField } from '../../data/mockData';
import './EventAnswersModal.css';

interface Props {
  title: string;
  fields: RegField[];
  busy: boolean;
  onCancel: () => void;
  onSubmit: (answers: Record<string, string>) => void;
}

/** A small popup with the local admin's custom registration questions for one event. */
export default function EventAnswersModal({ title, fields, busy, onCancel, onSubmit }: Props) {
  const [values, setValues] = useState<Record<string, string>>({});

  const set = (label: string, value: string) => setValues((v) => ({ ...v, [label]: value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(values);
  };

  return (
    <div className="eam-overlay" role="dialog" aria-modal="true">
      <form className="eam-card" onSubmit={submit}>
        <h3>Register for {title}</h3>
        <p className="eam-hint">A few quick questions from the organiser before you register.</p>
        {fields.map((f) => (
          <label className="eam-field" key={f.label}>
            <span>
              {f.label}
              {f.required && <em>*</em>}
            </span>
            {f.type === 'choice' ? (
              <select
                value={values[f.label] ?? ''}
                required={f.required}
                onChange={(e) => set(f.label, e.target.value)}
              >
                <option value="">Choose…</option>
                {(f.choices ?? []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={f.type === 'number' ? 'number' : f.type === 'email' ? 'email' : f.type === 'phone' ? 'tel' : 'text'}
                value={values[f.label] ?? ''}
                required={f.required}
                maxLength={300}
                onChange={(e) => set(f.label, e.target.value)}
              />
            )}
          </label>
        ))}
        <div className="eam-actions">
          <button type="button" className="eam-btn eam-btn--ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="eam-btn" disabled={busy}>
            {busy ? 'Registering…' : 'Register'}
          </button>
        </div>
      </form>
    </div>
  );
}
