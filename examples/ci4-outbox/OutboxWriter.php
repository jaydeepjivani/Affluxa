<?php
/**
 * Example: write to affluxa_outbox in the same transaction as CI4 lead acceptance.
 * Pseudocode aligned with CodeIgniter 4 DB transactions.
 */
class AffluxaOutboxWriter
{
    public function enqueueLeadAccepted($db, array $lead, string $eventId): void
    {
        $payload = [
            'event_id' => $eventId,
            'event_type' => 'lead.accepted',
            'occurred_at' => date('c'),
            'lead' => [
                'external_lead_id' => (string) $lead['id'],
                'campaign_id' => (string) ($lead['campaign_id'] ?? ''),
                'affiliate_id' => (string) ($lead['affiliate_id'] ?? ''),
                'status' => 'accepted',
                'payout' => $lead['payout'] ?? null,
                'currency' => $lead['currency'] ?? 'USD',
                'tracking' => [
                    'click_id' => $lead['click_id'] ?? null,
                    'rotator_id' => $lead['rotator_id'] ?? null,
                    'destination_id' => $lead['destination_id'] ?? null,
                ],
                'fields' => $lead['dynamic_fields'] ?? new stdClass(),
                'metadata' => ['source' => 'ci4-main'],
            ],
        ];

        // IMPORTANT: call inside the open CI4 transaction that already accepted the lead.
        $db->table('affluxa_outbox')->insert([
            'event_id' => $eventId,
            'event_type' => 'lead.accepted',
            'external_lead_id' => (string) $lead['id'],
            'payload_json' => json_encode($payload, JSON_UNESCAPED_SLASHES),
            'status' => 'pending',
            'attempts' => 0,
            'next_attempt_at' => date('Y-m-d H:i:s'),
        ]);
    }
}
