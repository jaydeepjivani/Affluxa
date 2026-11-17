import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const PREFIX = 'v1';

function deriveKey(material: string): Buffer {
  return createHash('sha256').update(material, 'utf8').digest();
}

export function getCredentialEncryptionKey(): string {
  const key =
    process.env.AFFLUXA_CREDENTIAL_ENCRYPTION_KEY ||
    process.env.AFFLUXA_INTEGRATION_ENCRYPTION_KEY;
  if (!key) {
    // Local/dev fallback — production must set AFFLUXA_CREDENTIAL_ENCRYPTION_KEY.
    return 'affluxa-local-dev-only-credential-key';
  }
  return key;
}

export function encryptSecret(plaintext: string, keyMaterial = getCredentialEncryptionKey()): string {
  const key = deriveKey(keyMaterial);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptSecret(ciphertext: string, keyMaterial = getCredentialEncryptionKey()): string {
  const parts = ciphertext.split('.');
  if (parts.length !== 4 || parts[0] !== PREFIX) {
    throw new Error('Invalid ciphertext format');
  }
  const [, ivB64, tagB64, dataB64] = parts;
  const key = deriveKey(keyMaterial);
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivB64!, 'base64url'),
  );
  decipher.setAuthTag(Buffer.from(tagB64!, 'base64url'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64!, 'base64url')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}
