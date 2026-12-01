'use client';

import { useEffect, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/Button';
import { ApiRequestError } from '@/lib/api/http';
import { convertErrorMessage, convertExpressAccount, getAccountEmail, validatePassword } from '@/lib/arrival/conversion';
import { currentStoreLink } from '@/lib/arrival/receipt';
import { normalizeEmail, validateEmail } from '@/lib/identity/email';

type Step = 'offer' | 'form' | 'done';

/**
 * Tarjeta opcional "Guardá tus datos y obtené un beneficio en tu próximo viaje":
 * "Creá tu clave" (`POST /express/convert`) y despues el link a la tienda segun
 * el sistema operativo. No bloquea nada: se puede ignorar.
 */
export function ConversionCard() {
  const [step, setStep] = useState<Step>('offer');
  const [email, setEmail] = useState('');
  // Cuenta creada con el codigo por mail: el mail ya es suyo y no se cambia.
  const [emailLocked, setEmailLocked] = useState(false);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [sending, setSending] = useState(false);
  const [needsEmailCode, setNeedsEmailCode] = useState(false);
  const [storeLink, setStoreLink] = useState<string | null>(null);

  useEffect(() => {
    // `navigator` solo existe en el cliente.
    queueMicrotask(() => setStoreLink(currentStoreLink()));
  }, []);

  useEffect(() => {
    if (step !== 'form') return;
    let cancelled = false;
    getAccountEmail()
      .then((account) => {
        if (cancelled || !account.email) return;
        setEmail(account.email);
        setEmailLocked(account.verified);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [step]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const emailError = emailLocked ? null : validateEmail(email);
    const passwordError = validatePassword(password);
    setErrors({ ...(emailError ? { email: emailError } : {}), ...(passwordError ? { password: passwordError } : {}) });
    if (emailError || passwordError) return;

    setSending(true);
    try {
      const account = await convertExpressAccount(normalizeEmail(email), password);
      setNeedsEmailCode(account.emailVerifiedAt === null);
      setStep('done');
    } catch (failure) {
      // Ya tenia clave: no hay nada que crear, solo descargar la app.
      if (failure instanceof ApiRequestError && failure.code === 'ACCOUNT_ALREADY_REGISTERED') {
        setStep('done');
        return;
      }
      setErrors({ form: convertErrorMessage(failure) });
    } finally {
      setSending(false);
    }
  }

  // Mientras se ofrece "Creá tu clave", descargar es la opcion secundaria; despues, la principal.
  const download = storeLink ? (
    <a
      href={storeLink}
      target="_blank"
      rel="noopener noreferrer"
      className={`flex h-14 w-full items-center justify-center rounded-2xl px-6 text-base font-semibold ${
        step === 'done' ? 'bg-gold text-obsidian' : 'border border-charcoal text-platinum'
      }`}
    >
      Descargar la App
    </a>
  ) : null;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-gold/40 bg-gold/5 p-4">
      <p className="text-sm font-semibold text-platinum">Guardá tus datos y obtené un beneficio en tu próximo viaje</p>

      {step === 'offer' && (
        <>
          <p className="text-xs text-ash">Creá tu clave y entrá a la app con tu mail: tus viajes quedan guardados.</p>
          <Button onClick={() => setStep('form')}>Creá tu clave</Button>
          {download && <div className="text-center text-xs text-ash">o</div>}
          {download}
        </>
      )}

      {step === 'form' && (
        <form onSubmit={submit} noValidate className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm text-platinum">
            Mail
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              readOnly={emailLocked}
              autoComplete="email"
              autoCapitalize="none"
              className={`h-12 rounded-xl bg-field px-4 text-base text-platinum focus:outline-none focus:ring-2 focus:ring-gold ${emailLocked ? 'opacity-60' : ''}`}
            />
            {errors.email && <span role="alert" className="text-sm text-danger">{errors.email}</span>}
          </label>
          <label className="flex flex-col gap-1 text-sm text-platinum">
            Clave
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              className="h-12 rounded-xl bg-field px-4 text-base text-platinum focus:outline-none focus:ring-2 focus:ring-gold"
            />
            <span className="text-xs text-ash">Mínimo 8 caracteres, con mayúscula, minúscula y número.</span>
            {errors.password && <span role="alert" className="text-sm text-danger">{errors.password}</span>}
          </label>
          {errors.form && (
            <p role="alert" className="text-sm text-danger">
              {errors.form}
            </p>
          )}
          <Button type="submit" disabled={sending}>
            {sending ? 'Guardando…' : 'Guardar mi clave'}
          </Button>
        </form>
      )}

      {step === 'done' && (
        <>
          <p className="text-sm text-ash">
            ¡Listo! Entrá a la app con tu mail y tu clave.
            {needsEmailCode ? ' Te mandamos un código al mail para verificarlo.' : ''}
          </p>
          {download ?? <p className="text-xs text-ash">Buscá “Transfer Black” en la tienda de tu celular.</p>}
        </>
      )}
    </div>
  );
}
