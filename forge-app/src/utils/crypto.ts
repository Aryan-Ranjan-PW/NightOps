import crypto from 'crypto';

export function randomSecret(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function signHmacSha256(secret: string, body: string): string {
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

export function verifyHmacSha256(secret: string, body: string, signature: string | undefined): boolean {
  if (!signature) return false;
  const expected = signHmacSha256(secret, body);
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'));
  } catch {
    return false;
  }
}