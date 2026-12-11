'use client';
import { SearchSelect } from '@affluxa/ui';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { companyHostLabel, companyHostOptions, managerOptionLabel, type AffiliateAdminRecord } from '@affluxa/shared';
import styles from '@/app/clear-ui.module.css';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';

type Values = {
  name: string;
  legal_name: string;
  company_email: string;
  company_address: string;
  primary_contact_name: string;
  external_affiliate_id: string;
  status: string;
  manager_id: string;
  hostname: string;
  internal_notes: string;
};

function initialValues(affiliate?: AffiliateAdminRecord): Values {
  return {
    name: affiliate?.name ?? '',
    legal_name: affiliate?.legal_name ?? '',
    company_email: affiliate?.company_email ?? '',
    company_address: affiliate?.company_address ?? '',
    primary_contact_name: affiliate?.primary_contact_name ?? '',
    external_affiliate_id: affiliate?.external_affiliate_id ?? '',
    status: affiliate?.status ?? 'active',
    manager_id: affiliate?.manager_id ?? '',
    hostname: affiliate?.hostname ?? '',
    internal_notes: affiliate?.internal_notes ?? '',
  };
}

/** Warns before leaving with unsaved edits, except while the form is submitting. */
function LeaveGuard({ enabled }: { enabled: boolean }) {
  const { pending } = useFormStatus();
  useEffect(() => {
    if (!enabled || pending) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [enabled, pending]);
  return null;
}

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={styles.btnPrimary} disabled={pending} aria-busy={pending || undefined}>
      {pending ? 'Saving…' : label}
    </button>
  );
}

/**
 * Company details form for create and edit. Field names match
 * createAffiliateAction / updateAffiliateAction exactly.
 */
export function AffiliateForm({
  action,
  affiliate,
  submitLabel,
  cancelHref,
  footerNote,
  managers,
  lockManager,
  lockHost,
  defaultHostname,
}: {
  action: (formData: FormData) => Promise<void>;
  affiliate?: AffiliateAdminRecord;
  submitLabel: string;
  /** New-affiliate form: a Cancel link instead of Discard. */
  cancelHref?: string;
  footerNote?: ReactNode;
  /** Active employees. Admin and super admin pick one as this partner's manager. */
  managers?: ReadonlyArray<{ id: string; label: string }>;
  /** Employees keep themselves as manager and cannot reassign the partner. */
  lockManager?: boolean;
  /** Employees stay on the company site they opened. */
  lockHost?: boolean;
  /** Site to preselect, usually the one in the address bar. */
  defaultHostname?: string;
}) {
  const hosts = companyHostOptions();
  const [saved] = useState(() => {
    const initial = initialValues(affiliate);
    if (!initial.hostname && defaultHostname) initial.hostname = defaultHostname;
    return initial;
  });
  const [values, setValues] = useState(saved);
  const dirty = (Object.keys(saved) as Array<keyof Values>).some((key) => saved[key] !== values[key]);
  const editing = Boolean(affiliate);

  const bind = (key: keyof Values) => ({
    name: key,
    id: `aff-${key}`,
    value: values[key],
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [key]: event.target.value })),
  });

  return (
    <form action={action} className={styles.card} onReset={keepControlledValues}>
      <LeaveGuard enabled={editing && dirty} />
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}>Company details</h2>
        {editing && dirty ? <span className={styles.dirty}>Unsaved changes</span> : <span className={styles.cardNote}>* required</span>}
      </div>
      {affiliate ? <input type="hidden" name="id" value={affiliate.id} /> : null}
      <div className={styles.grid2}>
        <label className={styles.field} htmlFor="aff-name">
          Company name *
          <input {...bind('name')} className={styles.input} required placeholder={editing ? undefined : 'Trading name'} />
        </label>
        <label className={styles.field} htmlFor="aff-legal_name">
          Legal name
          <input {...bind('legal_name')} className={styles.input} placeholder={editing ? undefined : 'Registered company name'} />
        </label>
        {lockHost ? (
          <label className={styles.field} htmlFor="aff-hostname-locked">
            Company site
            <input
              id="aff-hostname-locked"
              className={styles.input}
              readOnly
              value={companyHostLabel(values.hostname) || 'This site'}
            />
            <input type="hidden" name="hostname" value={values.hostname} />
            <span className={styles.fieldHint}>This affiliate stays on the company site you opened. Sign-in there opens their dashboard.</span>
          </label>
        ) : (
          <label className={styles.field} htmlFor="aff-hostname">
            Company site *
            <SearchSelect {...bind('hostname')} className={styles.input} required>
              <option value="">Select a company</option>
              {hosts.map((host) => (
                <option key={host.hostname} value={host.hostname}>
                  {host.label}
                </option>
              ))}
            </SearchSelect>
            <span className={styles.fieldHint}>
              Adafftech signs in on leads.adafftech.com. Adtekneka signs in on crm.adtekneka.com. The same email can be used on another company site.
            </span>
          </label>
        )}
        <label className={styles.field} htmlFor="aff-company_email">
          Company email
          <input
            {...bind('company_email')}
            type="email"
            className={styles.input}
            placeholder={editing ? undefined : 'ops@company.com'}
            aria-describedby="aff-email-hint"
          />
          <span id="aff-email-hint" className={styles.fieldHint}>
            {editing
              ? 'Unique on the company site above. The same address is allowed on another company site.'
              : 'Portal sign-in email. Unique on the company site above. Signing in on that site opens this affiliate’s dashboard.'}
          </span>
        </label>
        <label className={styles.field} htmlFor="aff-primary_contact_name">
          Primary contact
          <input {...bind('primary_contact_name')} className={styles.input} />
        </label>
        <label className={`${styles.field} ${styles.span2}`} htmlFor="aff-company_address">
          Company address
          <input {...bind('company_address')} className={styles.input} />
        </label>
        <label className={styles.field} htmlFor="aff-external_affiliate_id">
          External affiliate ID
          <input
            {...bind('external_affiliate_id')}
            className={`${styles.input} ${styles.inputMono}`}
            placeholder={editing ? undefined : 'e.g. NW-1042'}
            aria-describedby="aff-external-hint"
          />
          <span id="aff-external-hint" className={styles.fieldHint}>
            Must be unique · used for CI4 mapping
          </span>
        </label>
        <label className={styles.field} htmlFor="aff-status">
          Status
          <SearchSelect {...bind('status')} className={styles.input}>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="inactive">Inactive</option>
          </SearchSelect>
        </label>
        {lockManager ? (
          <label className={styles.field} htmlFor="aff-manager-locked">
            Manager
            <input
              id="aff-manager-locked"
              className={styles.input}
              readOnly
              value={affiliate ? managerOptionLabel(affiliate.manager_dba, affiliate.manager_display_name) : 'Assigned to you'}
            />
            <span className={styles.fieldHint}>Partners you create stay assigned to your account.</span>
          </label>
        ) : managers ? (
          <label className={styles.field} htmlFor="aff-manager_id">
            Manager
            <SearchSelect {...bind('manager_id')} className={styles.input}>
              <option value="">Unassigned</option>
              {managers.map((manager) => (
                <option key={manager.id} value={manager.id}>
                  {manager.label}
                </option>
              ))}
            </SearchSelect>
            <span className={styles.fieldHint}>Employee DBA. That person sees only these partners.</span>
          </label>
        ) : null}
        {editing ? null : (
          <>
            <label className={styles.field} htmlFor="aff-password">
              Portal password
              <input
                id="aff-password"
                name="password"
                type="password"
                autoComplete="new-password"
                className={styles.input}
                placeholder="At least 10 characters"
                aria-describedby="aff-password-hint"
              />
              <span id="aff-password-hint" className={styles.fieldHint}>
                Optional. 10–128 characters. Signs in with the company email for this company.
              </span>
            </label>
            <label className={styles.field} htmlFor="aff-password_confirm">
              Confirm password
              <input
                id="aff-password_confirm"
                name="password_confirm"
                type="password"
                autoComplete="new-password"
                className={styles.input}
                placeholder="Repeat the password"
              />
            </label>
          </>
        )}
        <label className={`${styles.field} ${styles.span2}`} htmlFor="aff-internal_notes">
          <span className={styles.fieldLabel}>
            Internal notes (admin only)
            <span className={styles.adminTag} aria-hidden="true">
              ADMIN ONLY
            </span>
            <span className={styles.fieldHint}>never visible to affiliates</span>
          </span>
          <textarea {...bind('internal_notes')} rows={4} className={`${styles.input} ${styles.textarea}`} />
        </label>
      </div>
      <div className={styles.formFoot}>
        <SubmitButton label={submitLabel} />
        {cancelHref ? (
          <Link href={cancelHref} className={styles.btn}>
            Cancel
          </Link>
        ) : (
          <button type="button" className={styles.btn} onClick={() => setValues(saved)} disabled={!dirty}>
            Discard
          </button>
        )}
        {footerNote ? <span className={`${styles.note} ${styles.pushRight}`}>{footerNote}</span> : null}
      </div>
    </form>
  );
}
