import { useId, type FormEvent } from 'react';
import { AREAS, PROFESSIONS } from '../../shared/connect';

export interface ContactValues {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  area: string;
  lifeStage: string;
  hopingToFind: string;
  consentStore: boolean;
  consentContact: boolean;
  consentPush: boolean;
}

export const emptyContact: ContactValues = {
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
  area: '',
  lifeStage: '',
  hopingToFind: '',
  consentStore: false,
  consentContact: false,
  consentPush: false,
};

interface Props {
  values: ContactValues;
  onChange: (values: ContactValues) => void;
  onSubmit: () => void;
  busy: boolean;
  errors: Record<string, string>;
  formError?: string;
  submitLabel: string;
}

/** The volunteer's version of the welcome card: they type what the visitor tells them and record verbal consent. */
export function ContactForm({ values, onChange, onSubmit, busy, errors, formError, submitLabel }: Props) {
  const id = useId();
  const set = <K extends keyof ContactValues>(key: K, value: ContactValues[K]) => onChange({ ...values, [key]: value });
  const err = (name: string) =>
    errors[name] ? (
      <span className="error-text" id={`${id}-${name}`}>
        {errors[name]}
      </span>
    ) : null;

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit();
  }

  return (
    <form className="form-grid" onSubmit={submit} noValidate>
      {formError && (
        <p className="notice error" role="alert">
          {formError}
        </p>
      )}
      <div className="pair">
        <label className="field">
          <span>First name</span>
          <input type="text" autoComplete="off" value={values.firstName} onChange={e => set('firstName', e.target.value)} aria-invalid={Boolean(errors.firstName)} />
          {err('firstName')}
        </label>
        <label className="field">
          <span>Last name</span>
          <input type="text" autoComplete="off" value={values.lastName} onChange={e => set('lastName', e.target.value)} />
        </label>
      </div>
      <div className="pair">
        <label className="field">
          <span>Phone or WhatsApp</span>
          <input type="tel" inputMode="tel" autoComplete="off" value={values.phone} onChange={e => set('phone', e.target.value)} aria-invalid={Boolean(errors.phone)} />
          {err('phone')}
        </label>
        <label className="field">
          <span>Email</span>
          <input type="email" inputMode="email" autoComplete="off" spellCheck={false} value={values.email} onChange={e => set('email', e.target.value)} aria-invalid={Boolean(errors.email)} />
          {err('email')}
        </label>
      </div>
      <div className="pair">
        <label className="field">
          <span>Area they live in</span>
          <select value={values.area} onChange={e => set('area', e.target.value)}>
            <option value="">Choose</option>
            {AREAS.map(a => (
              <option key={a}>{a}</option>
            ))}
            {values.area && !AREAS.includes(values.area as (typeof AREAS)[number]) && <option>{values.area}</option>}
          </select>
        </label>
        <label className="field">
          <span>Work</span>
          <select value={values.lifeStage} onChange={e => set('lifeStage', e.target.value)}>
            <option value="">Choose</option>
            {PROFESSIONS.map(s => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        <span>What are they hoping to find here?</span>
        <textarea rows={3} maxLength={500} value={values.hopingToFind} onChange={e => set('hopingToFind', e.target.value)} />
      </label>
      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="label" style={{ marginBottom: '0.6rem' }}>
          What they agreed to, out loud
        </legend>
        <label className="check">
          <input type="checkbox" checked={values.consentStore} onChange={e => set('consentStore', e.target.checked)} aria-invalid={Boolean(errors['consents.store'])} />
          <span>
            We can keep their details.
            <span className="sub">Needed to save them.</span>
            {err('consents.store')}
          </span>
        </label>
        <label className="check">
          <input type="checkbox" checked={values.consentContact} onChange={e => set('consentContact', e.target.checked)} />
          <span>Someone may message or call them this week.</span>
        </label>
      </fieldset>
      <div>
        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? 'Saving' : submitLabel}
        </button>
      </div>
    </form>
  );
}

export function toPayload(v: ContactValues) {
  return {
    firstName: v.firstName,
    lastName: v.lastName,
    phone: v.phone,
    email: v.email,
    area: v.area,
    // The volunteer form keeps its Work answer in lifeStage; it is sent as the card's profession.
    profession: v.lifeStage,
    hopingToFind: v.hopingToFind,
    consents: { store: v.consentStore, contact: v.consentContact, push: v.consentPush },
  };
}

/** Client-side check that mirrors the server's rules, so most mistakes are caught before sending. */
export function checkContact(v: ContactValues): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!v.firstName.trim()) errors.firstName = 'Please tell us your first name.';
  if (!v.phone.trim() && !v.email.trim()) errors.phone = 'Please give a phone number or an email address.';
  if (v.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) errors.email = 'That email address does not look right.';
  if (!v.consentStore) errors['consents.store'] = 'We can only keep your details if you agree.';
  return errors;
}
