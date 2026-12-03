import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmployeeForm } from './employee-form';

describe('employee form', () => {
  it('collects name, company, email, password, role, status, and module grants', () => {
    const html = renderToStaticMarkup(
      createElement(EmployeeForm, {
        action: async () => undefined,
        actorRole: 'admin',
        submitLabel: 'Create account',
        cancelHref: '/employees',
      }),
    );
    expect(html).toContain('name="display_name"');
    expect(html).toContain('name="company_name"');
    expect(html).toContain('name="email"');
    expect(html).toContain('name="password"');
    expect(html).toContain('name="role"');
    expect(html).toContain('name="status"');
    expect(html).toContain('Landing pages');
    expect(html).toContain('Campaign parameters');
    expect(html).toContain('Assignments');
    expect(html).toContain('Tracking links');
    expect(html).toContain('>Campaigns<');
    expect(html).not.toContain('Campaigns, landing pages, assignments');
    expect(html).not.toContain('value="super_admin"');
  });
});
