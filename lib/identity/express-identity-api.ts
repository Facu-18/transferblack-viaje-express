import { apiRequest } from '@/lib/api/http';
import { startSession, type SessionTokensDto } from '@/lib/session/express-session';

interface OtpSendResponseDto {
  sent: boolean;
  phone_e164: string;
  channel: string;
  expires_in: number;
}

interface OtpVerifyResponseDto {
  user: { id: string; first_name: string | null; last_name: string | null; phone_e164: string | null };
  tokens: SessionTokensDto;
  is_new_user: boolean;
}

export interface OtpSent {
  phoneE164: string;
  /** Por donde salio el codigo (`sms` hoy). */
  channel: string;
  expiresInSeconds: number;
}

export interface ExpressPassenger {
  firstName: string | null;
  isNewUser: boolean;
}

/**
 * Por donde sale el codigo (`EXPRESS_OTP_CHANNEL` del backend). Con `email`
 * la cuenta queda identificada por el mail verificado y el celular es solo
 * de contacto.
 */
export type OtpChannel = 'sms' | 'email';

export async function getOtpChannel(): Promise<OtpChannel> {
  const dto = await apiRequest<{ channel: string }>('/express/otp/channel');
  return dto.channel === 'email' ? 'email' : 'sms';
}

/** Manda el PIN al celular, o al mail si el canal es `email`. `phone` ya en E.164. */
export async function sendExpressOtp(name: string, phone: string, email?: string): Promise<OtpSent> {
  const dto = await apiRequest<OtpSendResponseDto>('/express/otp/send', {
    method: 'POST',
    body: email ? { name, phone, email } : { name, phone },
  });
  return { phoneE164: dto.phone_e164, channel: dto.channel, expiresInSeconds: dto.expires_in };
}

/**
 * Valida el PIN y abre la sesion expres. Los dos consentimientos los da el
 * mismo checkbox (terminos, privacidad y uso de la ubicacion).
 */
export async function verifyExpressOtp(phone: string, code: string): Promise<ExpressPassenger> {
  const dto = await apiRequest<OtpVerifyResponseDto>('/express/otp/verify', {
    method: 'POST',
    body: { phone, code, accepted_terms: true, accepted_location: true },
  });
  startSession(dto.tokens);
  return { firstName: dto.user.first_name, isNewUser: dto.is_new_user };
}

/** Nombre del canal para el usuario. */
export function channelLabel(channel: string): string {
  if (channel === 'email') return 'mail';
  return channel === 'whatsapp' ? 'WhatsApp' : 'SMS';
}
