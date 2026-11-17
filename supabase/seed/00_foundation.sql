-- Non-secret foundation seed (local/staging only).
-- Does NOT create auth.users; pair with Auth users via service-role provisioning in M01.3+.
-- Never place production secrets or real PII here.

INSERT INTO public.affiliate_companies (id, name, legal_name, company_email, company_address, status, external_affiliate_id)
VALUES
  (
    '11111111-1111-4111-8111-111111111111',
    'Demo Affiliate Co',
    'Demo Affiliate Company LLC',
    'demo-affiliate@example.com',
    '100 Example Street',
    'active',
    'AFF-DEMO-001'
  )
ON CONFLICT (id) DO NOTHING;
