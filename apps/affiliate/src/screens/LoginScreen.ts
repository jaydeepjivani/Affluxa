/**
 * Affiliate login screen contract (Expo UI wired in M01.7/M05).
 * Auth operations use createAffiliateClient().auth.signInWithPassword.
 */
export type LoginScreenProps = {
  onSuccess: () => void;
  onForgotPassword: () => void;
};

export const loginCopy = {
  title: 'AFFLUXA',
  subtitle: 'Affiliate portal sign in',
  submit: 'Sign in',
} as const;
