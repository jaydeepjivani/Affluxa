-- Copy Affluxa campaign and affiliate onto leads that already carry a click id.
-- New CI4 webhooks do this at insert time. This fills rows ingested before that.

UPDATE public.leads AS lead
SET
  campaign_id = COALESCE(lead.campaign_id, click.campaign_id),
  affiliate_id = COALESCE(lead.affiliate_id, click.affiliate_id)
FROM public.rotator_clicks AS click
WHERE lead.deleted_at IS NULL
  AND NULLIF(btrim(lead.tracking->>'click_id'), '') = click.click_id
  AND (
    (lead.campaign_id IS NULL AND click.campaign_id IS NOT NULL)
    OR (lead.affiliate_id IS NULL AND click.affiliate_id IS NOT NULL)
  );
