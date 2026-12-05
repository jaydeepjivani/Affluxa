import { describe, expect, it } from 'vitest';
import {
  campaignTrackingBase,
  decideClickHost,
  evaluateDomainChecks,
  summarizeAffiliateClicks,
  summarizeDomainClicks,
  chooseCnameTarget,
  hostSkipsTrackingLookup,
  trackingHostGate,
  trackingVerificationName,
  validateTrackingHostname,
} from './tracking-domains';

const DOMAIN = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  hostname: 'go.brand.com',
  status: 'active' as const,
};

describe('tracking hostnames', () => {
  it('accepts a subdomain and rejects apex names and URLs', () => {
    expect(validateTrackingHostname('Go.Brand.com')).toEqual({ ok: true, hostname: 'go.brand.com' });
    expect(validateTrackingHostname('brand.com').ok).toBe(false);
    expect(validateTrackingHostname('https://go.brand.com/r').ok).toBe(false);
  });

  it('uses the stable Vercel domain instead of a placeholder or a deployment URL', () => {
    expect(
      chooseCnameTarget({
        stored: 'your_vercel_domain',
        observed: ['affluxa-admin.vercel.app'],
        env: {
          AFFLUXA_TRACKING_CNAME_TARGET: 'your_vercel_domain',
          VERCEL_URL: 'affluxa-admin-mkbag4yy1-ad-media.vercel.app',
          VERCEL_PROJECT_PRODUCTION_URL: 'leads.adafftech.com',
        },
      }),
    ).toBe('cname.vercel-dns.com');
    expect(
      chooseCnameTarget({
        stored: 'affluxa-admin.vercel.app',
        observed: ['other.vercel.app'],
        env: {},
      }),
    ).toBe('affluxa-admin.vercel.app');
    const vercelRecord = evaluateDomainChecks({
      hostnameOk: true,
      hostnameDetail: 'go.remodelling.homes',
      cnames: ['cname.vercel-dns.com'],
      txtValues: ['afx_token'],
      cnameTarget: 'affluxa-admin.vercel.app',
      verificationToken: 'afx_token',
      verificationName: 'go._affluxa-verify.remodelling.homes',
      tls: { status: 'pass', detail: 'Certificate matches.' },
      reachable: { status: 'pass', detail: 'Host answered the click route.' },
    });
    expect(vercelRecord.steps.find((step) => step.id === 'cname')?.status).toBe('pass');
    expect(
      chooseCnameTarget({
        stored: 'cname.vercel-dns.com',
        observed: ['9ba22cac1a51d152.vercel-dns-016.com'],
        env: { VERCEL_URL: 'affluxa-admin.vercel.app' },
      }),
    ).toBe('9ba22cac1a51d152.vercel-dns-016.com');
    const projectTarget = evaluateDomainChecks({
      hostnameOk: true,
      hostnameDetail: 'go.remodelling.homes',
      cnames: ['9ba22cac1a51d152.vercel-dns-016.com.'],
      txtValues: ['afx_token'],
      cnameTarget: 'cname.vercel-dns.com',
      verificationToken: 'afx_token',
      verificationName: 'go._affluxa-verify.remodelling.homes',
      tls: { status: 'pass', detail: 'Certificate matches.' },
      reachable: { status: 'pass', detail: 'Host answered the click route.' },
    });
    expect(projectTarget.steps.find((step) => step.id === 'cname')?.status).toBe('pass');
    expect(projectTarget.steps.find((step) => step.id === 'cname')?.detail).toContain('9ba22cac1a51d152.vercel-dns-016.com');
  });

  it('puts the TXT record beside the CNAME name so the zone stays valid', () => {
    expect(trackingVerificationName('go.remodelling.homes')).toBe('go._affluxa-verify.remodelling.homes');
    expect(trackingVerificationName('Go.Brand.com')).toBe('go._affluxa-verify.brand.com');
  });

  it('builds the rotator base on the assigned domain', () => {
    expect(campaignTrackingBase('go.brand.com', 'solar')).toBe('https://go.brand.com/r/solar');
    expect(campaignTrackingBase('go.brand.com', null)).toBe('https://go.brand.com');
  });
});

describe('domain verification checklist', () => {
  const ready = {
    hostnameOk: true,
    hostnameDetail: 'go.brand.com',
    cnames: ['track.affluxa.app.'],
    txtValues: ['afx_token'],
    cnameTarget: 'track.affluxa.app',
    verificationToken: 'afx_token',
    verificationName: 'go._affluxa-verify.brand.com',
    tls: { status: 'pass' as const, detail: 'Certificate matches go.brand.com.' },
    reachable: { status: 'pass' as const, detail: 'Host answered the click route.' },
  };

  it('is ready only when every check passes', () => {
    expect(evaluateDomainChecks(ready).ready).toBe(true);
  });

  it('stays not ready when TLS is skipped or DNS does not match', () => {
    const skipped = evaluateDomainChecks({
      ...ready,
      tls: { status: 'skipped', detail: 'Certificate issuer is not connected.' },
    });
    expect(skipped.ready).toBe(false);
    expect(skipped.steps.find((step) => step.id === 'tls')?.status).toBe('skipped');

    const dns = evaluateDomainChecks({ ...ready, cnames: ['other.example'] });
    expect(dns.ready).toBe(false);
    expect(dns.steps.find((step) => step.id === 'cname')?.detail).toContain('other.example');
  });
});

describe('click host gate', () => {
  it('counts only the campaign domain and leaves undomained campaigns alone', () => {
    expect(
      decideClickHost({ requestHost: 'go.brand.com', appHosts: ['admin.example.com'], campaignDomain: DOMAIN }),
    ).toEqual({ ok: true, tracking_domain_id: DOMAIN.id, hostname: DOMAIN.hostname });

    const wrong = decideClickHost({
      requestHost: 'admin.example.com',
      appHosts: ['admin.example.com'],
      campaignDomain: DOMAIN,
    });
    expect(wrong.ok).toBe(false);

    expect(
      decideClickHost({ requestHost: 'admin.example.com', appHosts: ['admin.example.com'], campaignDomain: null }),
    ).toEqual({ ok: true, tracking_domain_id: null, hostname: null });

    expect(
      decideClickHost({
        requestHost: 'admin.example.com',
        appHosts: ['admin.example.com'],
        campaignDomain: { ...DOMAIN, status: 'pending_dns' },
      }),
    ).toEqual({ ok: true, tracking_domain_id: null, hostname: null });
    expect(
      decideClickHost({
        requestHost: 'go.brand.com',
        appHosts: [],
        campaignDomain: { ...DOMAIN, status: 'disabled' },
      }).ok,
    ).toBe(false);
  });

  it('serves only the click route on a registered tracking host', () => {
    const trackingHosts = ['go.brand.com'];
    expect(trackingHostGate({ host: 'go.brand.com', pathname: '/r/solar', appHosts: ['admin.example.com'], trackingHosts })).toBe('allow');
    expect(trackingHostGate({ host: 'go.brand.com', pathname: '/campaigns', appHosts: ['admin.example.com'], trackingHosts })).toBe('deny');
    expect(trackingHostGate({ host: 'admin.example.com', pathname: '/campaigns', appHosts: ['admin.example.com'], trackingHosts })).toBe('app');
    expect(trackingHostGate({ host: 'localhost:3000', pathname: '/login', appHosts: [] })).toBe('app');
    expect(trackingHostGate({ host: 'affluxa-admin.vercel.app', pathname: '/', appHosts: [] })).toBe('app');
    expect(trackingHostGate({ host: 'admin.customer.com', pathname: '/dashboard', appHosts: [], trackingHosts: [] })).toBe('app');
  });

  it('skips the tracking-domain lookup on hosts that cannot be tracking domains', () => {
    expect(hostSkipsTrackingLookup('localhost:3000', [])).toBe(true);
    expect(hostSkipsTrackingLookup('affluxa-admin.vercel.app', [])).toBe(true);
    expect(hostSkipsTrackingLookup('admin.example.com', ['admin.example.com'])).toBe(true);
    expect(hostSkipsTrackingLookup('go.brand.com', ['admin.example.com'])).toBe(false);
  });
});

describe('click reporting rollups', () => {
  const rows = [
    { tracking_domain_id: 'd1', tracking_hostname: 'go.brand.com', affiliate_id: 'a1', campaign_id: 'c1' },
    { tracking_domain_id: 'd1', tracking_hostname: 'go.brand.com', affiliate_id: 'a1', campaign_id: 'c1' },
    { tracking_domain_id: 'd1', tracking_hostname: 'go.brand.com', affiliate_id: 'a2', campaign_id: 'c2' },
    { tracking_domain_id: null, tracking_hostname: null, affiliate_id: 'a1', campaign_id: 'c1' },
  ];

  it('groups admin clicks by domain and partner clicks by campaign', () => {
    expect(summarizeDomainClicks(rows)).toEqual([
      { tracking_domain_id: 'd1', hostname: 'go.brand.com', clicks: 3, affiliates: 2, campaigns: 2 },
    ]);
    expect(summarizeAffiliateClicks(rows, 'a1')).toEqual([{ campaign_id: 'c1', clicks: 3 }]);
    expect(summarizeAffiliateClicks(rows, 'a2')).toEqual([{ campaign_id: 'c2', clicks: 1 }]);
  });
});
