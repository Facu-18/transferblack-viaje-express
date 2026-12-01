'use client';

import { useEffect, useState } from 'react';

import { useSecondsUntil } from '@/hooks/useSecondsUntil';
import { normalizeEmail, validateEmail } from '@/lib/identity/email';
import { cleanFullName, validateFullName } from '@/lib/identity/full-name';
import {
  getOtpChannel,
  sendExpressOtp,
  verifyExpressOtp,
  type OtpChannel,
  type OtpSent,
} from '@/lib/identity/express-identity-api';
import { sendCodeError, verifyCodeError, type CodeError } from '@/lib/identity/otp-errors';
import { normalizeArgentineMobile } from '@/lib/identity/phone';
import { emptyPin, isPinComplete } from '@/lib/identity/pin';

/**
 * Minimo entre dos envios al mismo numero (`PHONE_OTP_RESEND_COOLDOWN_SECONDS`
 * del backend, 60 por defecto). Si el backend pide mas, manda su 429.
 */
const RESEND_COOLDOWN_MS = 60_000;

type FieldErrors = Partial<Record<'name' | 'phone' | 'email' | 'code' | 'form', string>>;

/** Paso 2: nombre, celular (y mail si el codigo sale por mail), PIN y consentimiento. */
export function useExpressIdentity(onVerified: () => void) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  // `null` mientras se consulta el canal al backend.
  const [channel, setChannel] = useState<OtpChannel | null>(null);
  const [sent, setSent] = useState<OtpSent | null>(null);
  const [pin, setPin] = useState<string[]>(emptyPin);
  const [accepted, setAccepted] = useState(false);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [resendAt, setResendAt] = useState<number | null>(null);
  // 429 por limite de pedidos: bloquea enviar y validar hasta esta hora.
  const [blockedUntil, setBlockedUntil] = useState<number | null>(null);

  const resendSeconds = useSecondsUntil(resendAt);
  const blockedSeconds = useSecondsUntil(blockedUntil);

  // El backend decide el canal. Si la consulta falla se asume SMS, y si el
  // backend responde que falta el mail (EMAIL_REQUIRED) se pasa a pedirlo.
  useEffect(() => {
    let cancelled = false;
    getOtpChannel()
      .then((value) => {
        if (!cancelled) setChannel(value);
      })
      .catch(() => {
        if (!cancelled) setChannel('sms');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function applyError(error: CodeError) {
    if (error.kind === 'rate_limited') {
      setBlockedUntil(Date.now() + error.retryAfterSeconds * 1000);
      setErrors({});
      return;
    }
    if (error.field === 'email') setChannel('email');
    if (error.clearCode) setPin(emptyPin());
    setErrors({ [error.field ?? 'form']: error.message });
  }

  async function sendCode() {
    const nameError = validateFullName(name);
    const phoneE164 = normalizeArgentineMobile(phone);
    const emailError = channel === 'email' ? validateEmail(email) : null;
    const nextErrors: FieldErrors = {};
    if (nameError) nextErrors.name = nameError;
    if (!phoneE164) nextErrors.phone = 'Ingresá un celular argentino válido, ej. 351 555 0192.';
    if (emailError) nextErrors.email = emailError;
    setErrors(nextErrors);
    if (nameError || !phoneE164 || emailError) return;

    setSending(true);
    try {
      const result = await sendExpressOtp(
        cleanFullName(name),
        phoneE164,
        channel === 'email' ? normalizeEmail(email) : undefined,
      );
      setSent(result);
      setPin(emptyPin());
      setResendAt(Date.now() + RESEND_COOLDOWN_MS);
    } catch (error) {
      applyError(sendCodeError(error));
    } finally {
      setSending(false);
    }
  }

  async function verify() {
    if (!sent || !isPinComplete(pin) || !accepted) return;
    setVerifying(true);
    setErrors({});
    try {
      await verifyExpressOtp(sent.phoneE164, pin.join(''));
      onVerified();
    } catch (error) {
      applyError(verifyCodeError(error));
      setVerifying(false);
    }
  }

  /** Vuelve a editar nombre y celular: el codigo enviado ya no aplica. */
  function editDetails() {
    setSent(null);
    setPin(emptyPin());
    setErrors({});
  }

  function updatePin(next: string[]) {
    setPin(next);
    if (errors.code) setErrors((current) => ({ ...current, code: undefined }));
  }

  return {
    name,
    setName,
    phone,
    setPhone,
    email,
    setEmail,
    channel,
    sent,
    pin,
    setPin: updatePin,
    accepted,
    setAccepted,
    sending,
    verifying,
    errors,
    resendSeconds,
    blockedSeconds,
    canVerify: sent !== null && isPinComplete(pin) && accepted && !verifying && blockedSeconds === 0,
    sendCode,
    verify,
    editDetails,
  };
}
