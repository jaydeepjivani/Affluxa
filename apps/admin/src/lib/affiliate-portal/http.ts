export function affiliateErrorStatus(message: string, fallback = 403): number {
  if (message === 'UNAUTHENTICATED') return 401;
  if (
    message === 'FORBIDDEN' ||
    message === 'INACTIVE' ||
    message === 'PROFILE_REQUIRED'
  ) {
    return 403;
  }
  return fallback;
}
