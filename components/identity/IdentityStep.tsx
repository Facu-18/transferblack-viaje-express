'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useSyncExternalStore, type FormEvent } from 'react';

import { PinInput } from '@/components/identity/PinInput';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { useExpressIdentity } from '@/hooks/useExpressIdentity';
import { privacyUrl, termsUrl } from '@/lib/config';
import { STEP_PATHS } from '@/lib/express-flow';
import { normalizeEmail } from '@/lib/identity/email';
import { channelLabel } from '@/lib/identity/express-identity-api';
import { ARGENTINE_MOBILE_PREFIX } from '@/lib/identity/phone';
import { readPickup } from '@/lib/pickup/pickup-storage';
import { hasSession } from '@/lib/session/express-session';

type Access = 'pending' | 'no_pickup' | 'verified' | 'open';

const subscribeNothing = () => () => {};

/** "+5493515550192" -> "+54 9 351 555 0192", para mostrar a donde se mando el codigo. */
function formatPhone(phoneE164: string): string {
  const local = phoneE164.replace(/^\+549/, '');
  return `${ARGENTINE_MOBILE_PREFIX} ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
}

/**
 * Paso 2 de la web expres: identidad con nombre, celular y PIN, y aceptacion
 * de terminos. Al validar queda abierta la sesion expres y sigue el paso 3.
 */
export function IdentityStep() {
  const router = useRouter();
  const identity = useExpressIdentity(() => router.replace(STEP_PATHS.destination));
  // El almacenamiento del navegador solo existe en el cliente: en el render del
  // servidor (y en la hidratacion) la pantalla espera.
  const isClient = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const access: Access = !isClient ? 'pending' : !readPickup() ? 'no_pickup' : hasSession() ? 'verified' : 'open';

  // Sin punto de retiro no hay viaje que pedir; con la sesion ya abierta
  // (recarga despues de validar) se sigue directo.
  useEffect(() => {
    if (access === 'no_pickup') {
      router.replace(STEP_PATHS.pickup);
    } else if (access === 'verified') {
      router.replace(STEP_PATHS.destination);
    }
  }, [access, router]);

  if (access !== 'open') {
    return (
      <main className="flex h-dvh items-center justify-center bg-obsidian">
        <Spinner label="Cargando…" />
      </main>
    );
  }

  const { sent, errors } = identity;
  const locked = sent !== null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (sent) {
      void identity.verify();
    } else {
      void identity.sendCode();
    }
  }

  return (
    <main className="min-h-dvh bg-obsidian px-5 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
      <header className="flex items-center gap-2">
        <Link
          href={STEP_PATHS.pickup}
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-platinum active:bg-field"
          aria-label="Volver al punto de retiro"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" className="stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
        <span className="text-xs font-semibold tracking-[0.3em] text-gold">TRANSFER BLACK</span>
      </header>

      <form onSubmit={submit} noValidate className="mx-auto mt-6 flex max-w-md flex-col gap-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-gold">Tus datos</p>
          <h1 className="mt-2 text-2xl font-semibold text-platinum">¿Cómo te llamás?</h1>
          <p className="mt-1 text-sm text-ash">
            {identity.channel === 'email'
              ? 'Te mandamos un código al mail para confirmar que sos vos. Tu chofer va a ver tu nombre y tu celular.'
              : 'Tu chofer va a ver tu nombre y tu celular verificado.'}
          </p>
        </div>

        <Field label="Nombre y apellido" htmlFor="name" error={errors.name} errorId="name-error">
          <input
            id="name"
            value={identity.name}
            onChange={(event) => identity.setName(event.target.value)}
            readOnly={locked}
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="next"
            placeholder="Lucía Gómez"
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? 'name-error' : undefined}
            className={inputClass(Boolean(errors.name), locked)}
          />
        </Field>

        <Field label="Celular" htmlFor="phone" error={errors.phone} errorId="phone-error">
          <div className="flex gap-2">
            <span
              className="flex h-12 shrink-0 items-center whitespace-nowrap rounded-xl bg-field px-3 text-base text-ash"
              aria-hidden="true"
            >
              {ARGENTINE_MOBILE_PREFIX}
            </span>
            <input
              id="phone"
              type="tel"
              inputMode="tel"
              value={identity.phone}
              onChange={(event) => identity.setPhone(event.target.value)}
              readOnly={locked}
              autoComplete="tel-national"
              enterKeyHint="send"
              placeholder="351 555 0192"
              aria-label={`Celular, después del ${ARGENTINE_MOBILE_PREFIX}`}
              aria-invalid={errors.phone ? true : undefined}
              aria-describedby={errors.phone ? 'phone-error' : undefined}
              className={inputClass(Boolean(errors.phone), locked)}
            />
          </div>
        </Field>

        {identity.channel === 'email' && (
          <Field label="Mail" htmlFor="email" error={errors.email} errorId="email-error">
            <input
              id="email"
              type="email"
              inputMode="email"
              value={identity.email}
              onChange={(event) => identity.setEmail(event.target.value)}
              readOnly={locked}
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="send"
              placeholder="lucia@mail.com"
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? 'email-error' : undefined}
              className={inputClass(Boolean(errors.email), locked)}
            />
          </Field>
        )}

        {sent && (
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm text-ash">
                Código enviado por {channelLabel(sent.channel)} {sent.channel === 'email' ? 'a' : 'al'}{' '}
                <span className="break-all text-platinum">
                  {sent.channel === 'email' ? normalizeEmail(identity.email) : formatPhone(sent.phoneE164)}
                </span>
              </p>
              <button type="button" onClick={identity.editDetails} className="shrink-0 text-sm font-semibold text-gold">
                Cambiar
              </button>
            </div>
            <PinInput
              value={identity.pin}
              onChange={identity.setPin}
              disabled={identity.verifying}
              invalid={Boolean(errors.code)}
              describedBy={errors.code ? 'code-error' : undefined}
            />
            {errors.code && (
              <p id="code-error" role="alert" className="text-sm text-danger">
                {errors.code}
              </p>
            )}
            <button
              type="button"
              onClick={() => void identity.sendCode()}
              disabled={identity.resendSeconds > 0 || identity.sending || identity.blockedSeconds > 0}
              className="self-start text-sm font-semibold text-gold disabled:text-ash"
            >
              {identity.resendSeconds > 0 ? `Reenviar código en ${identity.resendSeconds}s` : 'Reenviar código'}
            </button>
          </div>
        )}

        <label className="flex items-start gap-3 text-sm leading-relaxed text-ash">
          <input
            type="checkbox"
            checked={identity.accepted}
            onChange={(event) => identity.setAccepted(event.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-gold"
          />
          <span>
            Acepto los{' '}
            <a href={termsUrl()} target="_blank" rel="noopener noreferrer" className="font-semibold text-gold underline">
              Términos
            </a>
            , el{' '}
            <a href={privacyUrl()} target="_blank" rel="noopener noreferrer" className="font-semibold text-gold underline">
              Aviso de Privacidad
            </a>{' '}
            (Ley 25.326) y el uso de mi ubicación.
          </span>
        </label>

        <div className="flex flex-col gap-3" aria-live="polite">
          {identity.blockedSeconds > 0 && (
            <p role="alert" className="text-sm text-danger">
              Demasiados intentos. Esperá {identity.blockedSeconds}s para reintentar.
            </p>
          )}
          {errors.form && (
            <p role="alert" className="text-sm text-danger">
              {errors.form}
            </p>
          )}

          {sent ? (
            <Button type="submit" disabled={!identity.canVerify}>
              {identity.verifying ? 'Verificando…' : 'Continuar'}
            </Button>
          ) : (
            <Button
              type="submit"
              disabled={identity.channel === null || identity.sending || identity.blockedSeconds > 0}
            >
              {identity.sending ? 'Enviando código…' : 'Enviar código'}
            </Button>
          )}
          {sent && !identity.accepted && (
            <p className="text-xs text-ash">Para continuar tenés que aceptar los Términos y el Aviso de Privacidad.</p>
          )}
        </div>
      </form>
    </main>
  );
}

function inputClass(invalid: boolean, locked: boolean): string {
  return `h-12 w-full min-w-0 rounded-xl border bg-field px-4 text-base text-platinum placeholder:text-ash focus:outline-none focus:ring-2 focus:ring-gold ${
    invalid ? 'border-danger' : 'border-transparent'
  } ${locked ? 'opacity-60' : ''}`;
}

interface FieldProps {
  label: string;
  htmlFor: string;
  error?: string;
  errorId: string;
  children: React.ReactNode;
}

function Field({ label, htmlFor, error, errorId, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={htmlFor} className="text-sm font-medium text-platinum">
        {label}
      </label>
      {children}
      {error && (
        <p id={errorId} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
