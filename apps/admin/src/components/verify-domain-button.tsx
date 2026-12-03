'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { DomainCheckReport } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';

export function VerifyDomainButton({
  domainId,
  initial,
}: {
  domainId: string;
  initial: DomainCheckReport | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [report, setReport] = useState<DomainCheckReport | null>(initial);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/tracking-domains/${domainId}/verify`, { method: 'POST' });
      const body = (await response.json()) as { error?: string; data?: { check_report?: DomainCheckReport | null } };
      if (!response.ok || !body.data?.check_report) {
        setError(body.error || 'Verification failed.');
        return;
      }
      setReport(body.data.check_report);
      router.refresh();
    } catch {
      setError('Verification failed.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button type="button" className={ui.btnPrimary} onClick={onClick} disabled={pending}>
        {pending ? 'Checking…' : 'Check and verify'}
      </button>
      {error ? (
        <p className={ui.fieldError} role="alert">
          {error}
        </p>
      ) : null}
      {report ? (
        <ul style={{ marginTop: 12, listStyle: 'none', padding: 0 }}>
          {report.steps.map((step) => (
            <li key={step.id}>
              <b>{step.status === 'pass' ? 'Pass' : step.status === 'fail' ? 'Fail' : 'Skipped'}</b> · {step.label}
              <div className={ui.sub}>{step.detail}</div>
            </li>
          ))}
          <li>
            <b>{report.ready ? 'Ready' : 'Not ready'}</b>
            <div className={ui.sub}>Checked {report.checked_at}</div>
          </li>
        </ul>
      ) : (
        <p className={ui.note}>Not checked yet. DNS, certificate, and click-route results appear here.</p>
      )}
    </div>
  );
}
