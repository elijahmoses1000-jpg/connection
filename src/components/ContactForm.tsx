import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { AREAS, LIFE_STAGES } from '../../shared/connect';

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
  /** "self" when the visitor fills it in, "verbal" when a volunteer records it for them. */
  consentMode: 'self' | 'verbal';
  before?: ReactNode;
  /** The visitor's name badge: the first-name field becomes the badge's write-in strip. */
  badge?: { where: string; when: string };
  /** Shown between the badge and the rest of the form. */
  intro?: ReactNode;
}

export function ContactForm({
  values,
  onChange,
  onSubmit,
  busy,
  errors,
  formError,
  submitLabel,
  consentMode,
  before,
  badge,
  intro,
}: Props) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [touched, setTouched] = useState(false);
  // Fields changed since the last submit: their old error is hidden until the next check.
  const [edited, setEdited] = useState<Set<string>>(new Set());
  const set = <K extends keyof ContactValues>(
    key: K,
    value: ContactValues[K]
  ) => {
    setEdited(prev => new Set(prev).add(key));
    onChange({ ...values, [key]: value });
  };
  const ERROR_FIELDS: Record<string, string[]> = {
    phone: ['phone', 'email'],
    email: ['email'],
    firstName: ['firstName'],
    'consents.store': ['consentStore'],
  };
  const showError = (name: string) =>
    Boolean(errors[name]) &&
    !(ERROR_FIELDS[name] ?? []).some(f => edited.has(f));
  const fieldError = (name: string) =>
    showError(name) ? (
      <span className="field-error" id={`${id}-${name}-error`}>
        {errors[name]}
      </span>
    ) : null;
  const described = (name: string) =>
    showError(name) ? `${id}-${name}-error` : undefined;
  const you = consentMode === 'self';

  // After a failed submit, move focus to the first field that needs fixing.
  useEffect(() => {
    if (!touched) return;
    formRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [errors, touched]);

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    setEdited(new Set());
    onSubmit();
  }

  const firstName = (
    <input
      id={`${id}-first`}
      name="firstName"
      autoComplete="given-name"
      required
      value={values.firstName}
      onChange={e => set('firstName', e.target.value)}
      aria-invalid={showError('firstName')}
      aria-describedby={described('firstName')}
    />
  );

  return (
    <form ref={formRef} onSubmit={submit} noValidate>
      {badge ? (
        <div className="badge">
          <div className="badge-band">
            <h1 className="badge-hello">Hello</h1>
            <p className="badge-where">{badge.where}</p>
            <p className="badge-when">{badge.when}</p>
            <label htmlFor={`${id}-first`} className="badge-label">
              my first name is
            </label>
          </div>
          <div className="badge-strip">
            {firstName}
            {fieldError('firstName')}
          </div>
        </div>
      ) : null}
      {intro}
      {before}
      {formError && (
        <p className="notice error" role="alert">
          {formError}
        </p>
      )}
      {badge ? (
        <label>
          Last name
          <input
            name="lastName"
            autoComplete="family-name"
            value={values.lastName}
            onChange={e => set('lastName', e.target.value)}
          />
        </label>
      ) : (
        <div className="pair">
          <label htmlFor={`${id}-first`}>
            <span>
              First name <span className="visually-hidden">(required)</span>
            </span>
            {firstName}
            {fieldError('firstName')}
          </label>
          <label>
            Last name
            <input
              name="lastName"
              autoComplete="family-name"
              value={values.lastName}
              onChange={e => set('lastName', e.target.value)}
            />
          </label>
        </div>
      )}
      <div className="field-group">
        <div className="pair">
          <label>
            Phone or WhatsApp
            <input
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="0803 000 0000"
              value={values.phone}
              onChange={e => set('phone', e.target.value)}
              aria-invalid={showError('phone')}
              aria-describedby={described('phone') ?? `${id}-reach`}
            />
            {fieldError('phone')}
          </label>
          <label>
            Email
            <input
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              spellCheck={false}
              value={values.email}
              onChange={e => set('email', e.target.value)}
              aria-invalid={showError('email')}
              aria-describedby={described('email') ?? `${id}-reach`}
            />
            {fieldError('email')}
          </label>
        </div>
        <p className="hint" id={`${id}-reach`}>
          {you
            ? 'Give at least one, so we can reach you.'
            : 'At least one of phone or email.'}
        </p>
      </div>
      <div className="pair">
        <label>
          {you ? 'Area you live in' : 'Area they live in'}
          <select
            name="area"
            value={values.area}
            onChange={e => set('area', e.target.value)}
          >
            <option value="">Choose…</option>
            {AREAS.map(a => (
              <option key={a}>{a}</option>
            ))}
            {values.area &&
              !AREAS.includes(values.area as (typeof AREAS)[number]) && (
                <option>{values.area}</option>
              )}
          </select>
        </label>
        <label>
          Stage of life
          <select
            name="lifeStage"
            value={values.lifeStage}
            onChange={e => set('lifeStage', e.target.value)}
          >
            <option value="">Choose…</option>
            {LIFE_STAGES.map(s => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="field-group">
        <label>
          {you
            ? 'What are you hoping to find here?'
            : 'What are they hoping to find here?'}
          <textarea
            name="hopingToFind"
            rows={3}
            maxLength={500}
            placeholder={
              you ? 'Friends my age, a group near Lekki, a way to serve…' : ''
            }
            value={values.hopingToFind}
            onChange={e => set('hopingToFind', e.target.value)}
            aria-describedby={`${id}-hoping`}
          />
        </label>
        <p className="hint" id={`${id}-hoping`}>
          Optional. A volunteer reads this to suggest a group.
        </p>
      </div>

      <fieldset className="choices">
        <legend>{you ? 'Your choices' : 'What they agreed to'}</legend>
        <label>
          <input
            type="checkbox"
            name="consentStore"
            checked={values.consentStore}
            onChange={e => set('consentStore', e.target.checked)}
            aria-invalid={showError('consents.store')}
            aria-describedby={described('consents.store')}
          />
          <span>
            {you
              ? 'Keep my details so the welcome team can get to know me.'
              : 'We can keep their details.'}
            <span className="req">
              {you
                ? 'Needed to send this card.'
                : 'Needed to save their details.'}
            </span>
            {touched && fieldError('consents.store')}
          </span>
        </label>
        <label>
          <input
            type="checkbox"
            name="consentContact"
            checked={values.consentContact}
            onChange={e => set('consentContact', e.target.checked)}
          />
          <span>
            {you
              ? 'Someone from the welcome team may message or call me this week.'
              : 'Someone may message or call them this week.'}
          </span>
        </label>
      </fieldset>

      <button className="primary" type="submit" disabled={busy}>
        {busy ? 'Sending…' : submitLabel}
      </button>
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
    lifeStage: v.lifeStage,
    hopingToFind: v.hopingToFind,
    consents: {
      store: v.consentStore,
      contact: v.consentContact,
      push: v.consentPush,
    },
  };
}

/** Client-side check that mirrors the server's rules, so most mistakes are caught before sending. */
export function checkContact(v: ContactValues): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!v.firstName.trim()) errors.firstName = 'Please give a first name.';
  if (!v.phone.trim() && !v.email.trim())
    errors.phone = 'Please give a phone number or an email address.';
  if (v.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim()))
    errors.email = 'That email address does not look right.';
  if (!v.consentStore)
    errors['consents.store'] =
      'We can only keep the details with this agreement.';
  return errors;
}
