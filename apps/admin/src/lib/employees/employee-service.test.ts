import { describe, expect, it } from 'vitest';
import { staffChangeError, validateStaffWrite } from './employee-service';

const actor = { id: '11111111-1111-4111-8111-111111111111', role: 'admin' as const };

describe('employee write validation', () => {
  it('requires name, company, email, and a password on create', () => {
    const missing = validateStaffWrite(
      {
        display_name: '',
        company_name: 'Northwind',
        email: 'ada@example.com',
        password: 'secret123',
        role: 'employee',
        is_active: true,
        permissions: ['leads.read'],
      },
      { passwordRequired: true },
    );
    expect(missing.ok).toBe(false);

    const created = validateStaffWrite(
      {
        display_name: 'Ada Lovelace',
        company_name: 'Northwind',
        email: 'Ada@Example.com',
        password: 'secret123',
        role: 'employee',
        is_active: true,
        permissions: ['leads.read', 'affiliate.links.read'],
      },
      { passwordRequired: true },
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.email).toBe('ada@example.com');
    expect(created.value.permissions).toEqual(['leads.read']);
    expect(created.value.permissions).not.toContain('screen:/tracking-links');
  });

  it('lets an edit leave the password blank and blocks short replacements', () => {
    const kept = validateStaffWrite(
      {
        display_name: 'Ada',
        company_name: 'Northwind',
        email: 'ada@example.com',
        password: '',
        role: 'admin',
        is_active: true,
        permissions: ['leads.read'],
      },
      { passwordRequired: false },
    );
    expect(kept.ok).toBe(true);
    if (!kept.ok) return;
    expect(kept.value.password).toBeNull();
    expect(kept.value.permissions).toEqual([]);

    const short = validateStaffWrite(
      {
        display_name: 'Ada',
        company_name: 'Northwind',
        email: 'ada@example.com',
        password: 'short',
        role: 'employee',
        is_active: false,
        permissions: [],
      },
      { passwordRequired: false },
    );
    expect(short.ok).toBe(false);
  });
});

describe('employee change policy', () => {
  it('stops an admin from creating a super admin or disabling themselves', () => {
    expect(
      staffChangeError(actor, null, { role: 'super_admin', is_active: true }),
    ).toMatch(/super admin/i);
    expect(
      staffChangeError(actor, { id: actor.id, role: 'admin' }, { role: 'employee', is_active: true }),
    ).toMatch(/own role/i);
    expect(staffChangeError(actor, null, { role: 'employee', is_active: true })).toBeNull();
  });
});
