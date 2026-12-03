'use client';

import Link from 'next/link';
import { useState } from 'react';
import { SearchSelect } from '@affluxa/ui';
import type { Permission } from '@affluxa/shared';
import styles from '@/app/clear-ui.module.css';
import {
  EMPLOYEE_PERMISSION_OPTIONS,
  permissionLabel,
  type StaffRecord,
  type StaffRole,
} from '@/lib/employees/employee-shared';

export function EmployeeForm({
  action,
  employee,
  actorRole,
  submitLabel,
  cancelHref,
}: {
  action: (formData: FormData) => Promise<void>;
  employee?: StaffRecord;
  actorRole: StaffRole;
  submitLabel: string;
  cancelHref: string;
}) {
  const [role, setRole] = useState<StaffRole>(employee?.role ?? 'employee');
  const roles: StaffRole[] = actorRole === 'super_admin' ? ['super_admin', 'admin', 'employee'] : ['admin', 'employee'];
  const roleChoices = employee?.role === 'super_admin' && !roles.includes('super_admin') ? (['super_admin', ...roles] as StaffRole[]) : roles;

  return (
    <form action={action} className={styles.card}>
      {employee ? <input type="hidden" name="id" value={employee.id} /> : null}
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}>{employee ? 'Account' : 'New account'}</h2>
        <span className={styles.cardNote}>* required</span>
      </div>
      <div className={styles.grid2}>
        <label className={styles.field} htmlFor="emp-name">
          Name *
          <input id="emp-name" name="display_name" className={styles.input} required defaultValue={employee?.display_name ?? ''} />
        </label>
        <label className={styles.field} htmlFor="emp-company">
          Company name *
          <input id="emp-company" name="company_name" className={styles.input} required defaultValue={employee?.company_name ?? ''} />
        </label>
        <label className={styles.field} htmlFor="emp-email">
          Email *
          <input id="emp-email" name="email" type="email" autoComplete="off" className={styles.input} required defaultValue={employee?.email ?? ''} />
        </label>
        <label className={styles.field} htmlFor="emp-password">
          Password {employee ? '' : '*'}
          <input
            id="emp-password"
            name="password"
            type="password"
            autoComplete="new-password"
            className={styles.input}
            required={!employee}
            minLength={employee ? undefined : 8}
            placeholder={employee ? 'Leave blank to keep the current password' : 'At least 8 characters'}
          />
        </label>
        <label className={styles.field} htmlFor="emp-role">
          Role *
          <SearchSelect id="emp-role" name="role" className={styles.input} value={role} onChange={(event) => setRole(event.target.value as StaffRole)}>
            {roleChoices.map((choice) => (
              <option key={choice} value={choice}>
                {choice === 'super_admin' ? 'Super admin' : choice === 'admin' ? 'Admin' : 'Employee'}
              </option>
            ))}
          </SearchSelect>
        </label>
        <label className={styles.field} htmlFor="emp-status">
          Status *
          <SearchSelect id="emp-status" name="status" className={styles.input} defaultValue={employee ? (employee.is_active ? 'active' : 'inactive') : 'active'}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </SearchSelect>
        </label>
      </div>
      <fieldset className={styles.field} style={{ marginTop: 16 }} disabled={role !== 'employee'}>
        <legend className={styles.fieldLabel}>Modules</legend>
        <p className={styles.fieldHint}>
          {role === 'employee'
            ? 'Checked modules are the only screens this person sees after signing in.'
            : 'Admin and super admin include the full operational set. Switch the role to Employee to choose modules.'}
        </p>
        <div className={styles.grid2}>
          {EMPLOYEE_PERMISSION_OPTIONS.map((permission) => (
            <label key={permission} className={styles.field} htmlFor={`perm-${permission}`}>
              <span>
                <input
                  id={`perm-${permission}`}
                  type="checkbox"
                  name="permissions"
                  value={permission}
                  defaultChecked={employee?.role === 'employee' && employee.permissions.includes(permission as Permission)}
                />{' '}
                {permissionLabel(permission)}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className={styles.formFoot}>
        <button type="submit" className={styles.btnPrimary}>
          {submitLabel}
        </button>
        <Link href={cancelHref} className={styles.btn}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
