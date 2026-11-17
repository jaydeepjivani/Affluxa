<?php
/**
 * Example AFFLUXA delivery worker.
 * Failure to reach AFFLUXA never reverses CI4 lead acceptance.
 */
class AffluxaOutboxWorker
{
    private string $baseUrl;
    private string $keyId;
    private string $secret;
    private int $maxAttempts;

    public function __construct(string $baseUrl, string $keyId, string $secret, int $maxAttempts = 12)
    {
        $this->baseUrl = rtrim($baseUrl, '/');
        $this->keyId = $keyId;
        $this->secret = $secret;
        $this->maxAttempts = $maxAttempts;
    }

    public function sign(string $timestamp, string $requestId, string $rawBody): string
    {
        return hash_hmac('sha256', $timestamp . '.' . $requestId . '.' . $rawBody, $this->secret);
    }

    public function deliver(array $row): array
    {
        $rawBody = $row['payload_json'];
        $timestamp = (string) time();
        $requestId = 'outbox_' . $row['event_id'] . '_' . $row['attempts'];
        $signature = $this->sign($timestamp, $requestId, $rawBody);

        $ch = curl_init($this->baseUrl . '/leads');
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'X-Integration-Key: ' . $this->keyId,
                'X-Request-Timestamp: ' . $timestamp,
                'X-Request-Id: ' . $requestId,
                'X-Signature: ' . $signature,
                'Idempotency-Key: ' . $row['event_id'],
            ],
            CURLOPT_POSTFIELDS => $rawBody,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 15,
        ]);
        $body = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);

        return ['status' => $status, 'body' => $body, 'error' => $err];
    }

    public function backoffSeconds(int $attempts): int
    {
        $base = min(3600, (int) pow(2, $attempts));
        return $base + random_int(0, 5);
    }
}
