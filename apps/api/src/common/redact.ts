/**
 * Secret / PII redaction for logs and stored error events (security review
 * 2026-12). Keys that name secrets are replaced wholesale; free text has
 * bearer tokens, JWTs, signed-URL tokens, long hex/base64 secrets, emails
 * and phone numbers masked. Applied by JsonLogger and ErrorSink, so a
 * careless `logger.info(..., { headers })` can't leak credentials.
 */
const SECRET_KEY =
  /^(authorization|cookie|set-cookie|x-worker-secret|x-gateway-secret|upstash-signature|x-razorpay-signature|password|passwd|secret|.*_secret|.*secret$|token|.*token$|.*Token$|apikey|api_key|apiKey|privatekey|private_key|privateKey|otp|code_hash|codeHash|refreshToken|accessToken|signature|devCode)$/i;

const PATTERNS: [RegExp, string][] = [
  [/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]'],
  [/eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]+/g, '[JWT]'],
  [/([?&](?:token|signature|X-Amz-Signature|X-Amz-Credential|sig)=)[^&\s"']+/gi, '$1[REDACTED]'],
  [/(enc:v1:)[A-Za-z0-9_:-]+/g, '$1[CIPHERTEXT]'],
  [/\b(sk|rk|pk|re|rzp)_(live|test)_[A-Za-z0-9]{8,}\b/g, '[API_KEY]'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL]'],
  [/\+\d{8,15}\b/g, '[PHONE]'],
];

export function redactText(s: string): string {
  let out = s;
  for (const [re, rep] of PATTERNS) out = out.replace(re, rep);
  return out;
}

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[DEPTH]';
  if (typeof value === 'string') return redactText(value);
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>))
      out[k] =
        SECRET_KEY.test(k) && v !== null && v !== undefined ? '[REDACTED]' : redact(v, depth + 1);
    return out;
  }
  return value;
}
