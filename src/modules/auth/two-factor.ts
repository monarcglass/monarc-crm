import { generateSecret, generateURI, verify } from "otplib";
import QRCode from "qrcode";

const ISSUER = "MONARC CRM";

export function newTwoFactorSecret(): string {
  return generateSecret();
}

export function twoFactorQrCode(email: string, secret: string): Promise<string> {
  const uri = generateURI({ issuer: ISSUER, label: email, secret });
  return QRCode.toDataURL(uri, { margin: 1, width: 220 });
}

export async function checkTwoFactorCode(secret: string, code: string): Promise<boolean> {
  const token = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(token)) return false;
  // Allow one 30-second step either side for phone clock drift.
  const result = await verify({ secret, token, epochTolerance: 30 });
  return result.valid;
}
