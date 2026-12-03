'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SearchSelect } from '@affluxa/ui';
import styles from '@/app/clear-ui.module.css';
import {
  STAFF_MODULE_TREE,
  expandStoredGrants,
  moduleLeaves,
  type ModuleNode,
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
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(expandStoredGrants(employee?.permissions ?? [])));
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
      <fieldset className={styles.moduleTree} disabled={role !== 'employee'}>
        <legend className={styles.fieldLabel}>Modules</legend>
        <p className={styles.fieldHint}>
          {role === 'employee'
            ? 'Tick a module to include its screens. Only ticked screens appear after this person signs in.'
            : 'Admin and super admin include every module. Switch the role to Employee to choose screens.'}
        </p>
        <ul>
          {STAFF_MODULE_TREE.map((node) => (
            <ModuleBranch key={node.id} node={node} selected={selected} onChange={setSelected} />
          ))}
        </ul>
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

function leafIds(node: ModuleNode): string[] {
  return moduleLeaves([node]).map((leaf) => leaf.id);
}

function ModuleBranch({
  node,
  selected,
  onChange,
}: {
  node: ModuleNode;
  selected: ReadonlySet<string>;
  onChange: (next: ReadonlySet<string>) => void;
}) {
  const ids = useMemo(() => leafIds(node), [node]);
  const checkedCount = ids.filter((id) => selected.has(id)).length;
  const allChecked = ids.length > 0 && checkedCount === ids.length;
  const someChecked = checkedCount > 0 && !allChecked;
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.indeterminate = someChecked;
  }, [someChecked]);

  function toggle(on: boolean) {
    const next = new Set(selected);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    onChange(next);
  }

  const isLeaf = !node.children?.length;
  return (
    <li>
      <label>
        <input
          ref={box}
          id={`perm-${node.id}`}
          type="checkbox"
          name={isLeaf ? 'permissions' : undefined}
          value={isLeaf ? node.id : undefined}
          checked={isLeaf ? selected.has(node.id) : allChecked}
          onChange={(event) => toggle(event.target.checked)}
        />
        <span>{node.label}</span>
      </label>
      {node.children?.length ? (
        <ul>
          {node.children.map((child) => (
            <ModuleBranch key={child.id} node={child} selected={selected} onChange={onChange} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
