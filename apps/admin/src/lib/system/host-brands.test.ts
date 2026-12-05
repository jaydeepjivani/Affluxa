import { describe, expect, it } from 'vitest';
import { mergeHostBrandRows } from './host-brands';

describe('host brand rows', () => {
  it('keeps both hosts and overlays only the row that was saved', () => {
    const drafts = mergeHostBrandRows([
      {
        hostname: 'crm.adtekneka.com',
        label: 'Adtekneka',
        system_name: 'Tekneka',
        tagline: 'Pipeline',
        description: 'Ops',
        support_email: 'ops@adtekneka.com',
        support_phone: null,
        copyright_text: '',
        logo_url: null,
        favicon_url: null,
        primary_color: '#003366',
        secondary_color: '#001122',
        accent_color: '#D4A017',
        background_color: '#F4F7FB',
        text_color: '#0E1726',
        sidebar_color: '#0E1C33',
        button_color: '#003366',
        link_color: '#003366',
        status: 'draft',
        published: {
          system_name: 'Adtekneka',
          tagline: 'Customers, campaigns, and a clear pipeline.',
          description: 'Customer operations for Adtekneka teams.',
          support_email: '',
          support_phone: '',
          copyright_text: '',
          logo_url: '',
          favicon_url: '',
          colors: {
            primary_color: '#1D4ED8',
            secondary_color: '#0F2744',
            accent_color: '#E08A00',
            background_color: '#F4F7FB',
            text_color: '#0E1726',
            sidebar_color: '#0E1C33',
            button_color: '#1D4ED8',
            link_color: '#1E40AF',
          },
        },
      },
    ]);

    expect(drafts).toHaveLength(2);
    expect(drafts[0]?.hostname).toBe('leads.adafftech.com');
    expect(drafts[0]?.status).toBe('builtin');
    expect(drafts[1]?.system_name).toBe('Tekneka');
    expect(drafts[1]?.status).toBe('draft');
    expect(drafts[1]?.live).toBe(true);
    expect(drafts[1]?.colors.primary_color).toBe('#003366');
  });
});
