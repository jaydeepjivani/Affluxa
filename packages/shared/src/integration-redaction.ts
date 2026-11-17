const SECRET_KEY_PATTERN =
  /(secret|token|password|authorization|signature|api[_-]?key|service[_-]?role|hmac)/i;

const PII_KEY_PATTERN =
  /(email|phone|ssn|passport|dob|date_of_birth|first_name|last_name|full_name|address|customer)/i;

export type RedactionOptions = {
  /** When true, also redact likely PII keys (default true for request logs). */
  redactPii?: boolean;
  maxStringLength?: number;
};

function redactString(value: string, maxLen: number): string {
  if (value.length <= maxLen) return value;
  return `${value.slice(0, maxLen)}…`;
}

/**
 * Deep-redact secrets and optional PII from objects destined for request logs.
 * Never returns original secret-bearing values.
 */
export function redactForIntegrationLog(
  input: unknown,
  options: RedactionOptions = {},
): unknown {
  const redactPii = options.redactPii !== false;
  const maxStringLength = options.maxStringLength ?? 256;

  const walk = (value: unknown, keyHint = ''): unknown => {
    if (value == null) return value;
    if (typeof value === 'string') {
      if (SECRET_KEY_PATTERN.test(keyHint)) return '[REDACTED]';
      if (redactPii && PII_KEY_PATTERN.test(keyHint)) return '[REDACTED_PII]';
      return redactString(value, maxStringLength);
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      if (redactPii && PII_KEY_PATTERN.test(keyHint)) return '[REDACTED_PII]';
      return value;
    }
    if (Array.isArray(value)) {
      return value.map((item) => walk(item, keyHint));
    }
    if (typeof value === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (SECRET_KEY_PATTERN.test(k)) {
          out[k] = '[REDACTED]';
          continue;
        }
        if (redactPii && PII_KEY_PATTERN.test(k)) {
          out[k] = '[REDACTED_PII]';
          continue;
        }
        out[k] = walk(v, k);
      }
      return out;
    }
    return String(value);
  };

  return walk(input);
}

export function assertNoSecretsInLogPayload(payload: unknown): boolean {
  const text = JSON.stringify(payload ?? {});
  return !/(affluxa_sk_|Bearer\s+[A-Za-z0-9._-]+|service_role)/i.test(text);
}
