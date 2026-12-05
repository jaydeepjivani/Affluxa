import { describe, expect, it } from 'vitest';
import {
  applyHostBrandEdit,
  builtinHostBrandDrafts,
  presentSettingsForHost,
  resetHostBrandSections,
  resolveHostBrand,
  validateHostAsset,
} from './host-brands';
import { DEFAULT_SYSTEM_SETTINGS } from './system-settings';

describe('host brand resolver', () => {
  it('picks a different skin per hostname and ignores unknown hosts', () => {
    const adaff = resolveHostBrand('leads.adafftech.com', {});
    const tekneka = resolveHostBrand('CRM.adtekneka.com:443', {});
    const local = resolveHostBrand('localhost:3000', {});

    expect(adaff?.system_name).toBe('Adafftech');
    expect(tekneka?.system_name).toBe('Adtekneka');
    expect(adaff?.colors.primary_color).not.toBe(tekneka?.colors.primary_color);
    expect(local).toBeNull();
    expect(builtinHostBrandDrafts().map((brand) => brand.hostname)).toEqual([
      'leads.adafftech.com',
      'crm.adtekneka.com',
    ]);
  });

  it('applies a valid published snapshot and ignores a broken one', () => {
    const published = {
      'leads.adafftech.com': {
        system_name: 'Adaff Leads',
        tagline: 'Custom tagline',
        description: 'Custom description',
        support_email: 'ops@adafftech.com',
        support_phone: '',
        copyright_text: '© Adafftech',
        logo_url: 'https://cdn.example.com/adaff.svg',
        favicon_url: '',
        colors: {
          primary_color: '#112233',
          secondary_color: '#101010',
          accent_color: '#AABBCC',
          background_color: '#F7F7F7',
          text_color: '#111111',
          sidebar_color: '#101010',
          button_color: '#112233',
          link_color: '#112233',
        },
      },
      'crm.adtekneka.com': { system_name: '' },
    };

    const adaff = resolveHostBrand('leads.adafftech.com', published);
    const tekneka = resolveHostBrand('crm.adtekneka.com', published);
    expect(adaff?.system_name).toBe('Adaff Leads');
    expect(adaff?.colors.primary_color).toBe('#112233');
    expect(adaff?.logo_url).toBe('https://cdn.example.com/adaff.svg');
    expect(tekneka?.system_name).toBe('Adtekneka');
  });

  it('edits one section at a time and can reset it to the built-in skin', () => {
    const base = resolveHostBrand('crm.adtekneka.com', {})!;
    const edited = applyHostBrandEdit(base, {
      identity: {
        system_name: 'Tekneka CRM',
        tagline: base.tagline,
        description: base.description,
        support_email: 'hello@adtekneka.com',
        support_phone: '',
        copyright_text: '',
        logo_url: 'http://insecure.example/logo.png',
        favicon_url: '',
      },
    });
    expect(edited.ok).toBe(false);

    const ok = applyHostBrandEdit(base, {
      colors: { ...base.colors, primary_color: '#0033AA' },
    });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.value.system_name).toBe('Adtekneka');
    expect(ok.value.colors.primary_color).toBe('#0033AA');

    const reset = resetHostBrandSections(ok.value, { identity: false, colors: true });
    expect(reset.colors.primary_color).toBe(base.colors.primary_color);
    expect(reset.system_name).toBe('Adtekneka');
  });

  it('overlays the host name onto shared settings without dropping timezone', () => {
    const brand = resolveHostBrand('leads.adafftech.com', {})!;
    const settings = presentSettingsForHost(
      { ...DEFAULT_SYSTEM_SETTINGS, timezone: 'Asia/Kolkata', currency: 'INR' },
      brand,
    );
    expect(settings.system_name).toBe('Adafftech');
    expect(settings.tagline).toBe(brand.tagline);
    expect(settings.timezone).toBe('Asia/Kolkata');
    expect(settings.currency).toBe('INR');
    expect(presentSettingsForHost(DEFAULT_SYSTEM_SETTINGS, null).system_name).toBe('AFFLUXA');
  });

  it('accepts an asset only for a known host and a known logo type', () => {
    const ok = validateHostAsset({
      hostname: 'CRM.adtekneka.com:443',
      asset_key: 'logo_email',
      content_type: 'image/png',
      byte_size: 2048,
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.value.hostname).toBe('crm.adtekneka.com');
    expect(
      validateHostAsset({
        hostname: 'localhost',
        asset_key: 'logo_login',
        content_type: 'image/png',
        byte_size: 2048,
      }).ok,
    ).toBe(false);
    expect(
      validateHostAsset({
        hostname: 'leads.adafftech.com',
        asset_key: 'logo_login',
        content_type: 'application/pdf',
        byte_size: 2048,
      }).ok,
    ).toBe(false);
  });
});
