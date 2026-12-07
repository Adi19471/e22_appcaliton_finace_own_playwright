/** Reads the payload (middle part) of a JWT without verifying it. */
export function decodeJwtPayload(token: string): Record<string, unknown> {
  const [, payload] = token.split('.');
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>;
}

/** Changes the payload but keeps the original signature: a forged token the server must reject. */
export function tamperJwtPayload(token: string, changes: Record<string, unknown>): string {
  const [header, , signature] = token.split('.');
  const payload = Buffer.from(JSON.stringify({ ...decodeJwtPayload(token), ...changes })).toString('base64url');
  return [header, payload, signature].join('.');
}
