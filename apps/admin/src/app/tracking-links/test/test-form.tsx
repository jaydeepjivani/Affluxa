'use client';

import { useActionState, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { renderPostbackUrl, TRACKING_PROBE_SLUG } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import { LINK_TEST_MESSAGE, linkTestArmHosts, linkTestHostName } from '@/lib/link-test/browser-capture';
import {
  destinationParamRows,
  postbackContextFromInbound,
} from '@/lib/link-test/follow-partner-link';
import type { PartnerLinkPreview, PartnerPostbackPreview } from '@/lib/link-test/preview-partner-link';
import type { FireTestState, RunTestState } from './actions';
import styles from './test.module.css';

const EMPTY_RUN: RunTestState = { url: '', error: null, preview: null };
const EMPTY_FIRE: FireTestState = { ok: false, error: null };

function RunButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  const { pending } = useFormStatus();
  const waiting = pending || busy;
  return (
    <button type="button" className={ui.btnPrimary} disabled={waiting} onClick={onClick}>
      {waiting ? 'Following their link…' : 'Run test'}
    </button>
  );
}

function FireButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={disabled || pending}>
      {pending ? 'Firing…' : 'Fire postback'}
    </button>
  );
}

function PostbackCard({
  preview,
  postback,
  fire,
}: {
  preview: PartnerLinkPreview;
  postback: PartnerPostbackPreview;
  fire: (state: FireTestState, formData: FormData) => Promise<FireTestState>;
}) {
  const [result, action] = useActionState(fire, EMPTY_FIRE);
  const [eventType, setEventType] = useState<string>(postback.fire_on[0] ?? 'lead.sold');
  const [status, setStatus] = useState(postback.fire_on_status[0] ?? 'sold');
  const [payout, setPayout] = useState('1');
  const [currency, setCurrency] = useState('USD');
  const payoutNumber = Number(payout);
  const context = postbackContextFromInbound(preview.inbound, {
    affluxaClickId: preview.affluxaClickId,
    affiliateId: preview.affiliateId,
    campaignId: preview.campaignId,
    eventId: 'test_preview',
    externalLeadId: 'test-preview',
    status,
    payout: Number.isFinite(payoutNumber) ? payoutNumber : null,
    currency,
  });
  const rendered = renderPostbackUrl(postback.url_template, context);
  const blocked = postback.status !== 'active' || !preview.affiliateId;

  return (
    <form action={action} className={ui.card}>
      <div className={ui.cardHead}>
        <h3 className={ui.cardTitle}>{postback.name}</h3>
        <span className={ui.cardNote}>
          {postback.http_method} · {postback.status}
        </span>
      </div>
      <input type="hidden" name="postback_config_id" value={postback.id} />
      <input type="hidden" name="affiliate_id" value={preview.affiliateId ?? ''} />
      <input type="hidden" name="campaign_id" value={preview.campaignId ?? ''} />
      <input type="hidden" name="affluxa_click_id" value={preview.affluxaClickId} />
      <input type="hidden" name="subid" value={preview.inbound.subid ?? ''} />
      <input type="hidden" name="subid1" value={preview.inbound.subid1 ?? ''} />
      <input type="hidden" name="subid2" value={preview.inbound.subid2 ?? ''} />
      <input type="hidden" name="subid3" value={preview.inbound.subid3 ?? ''} />
      <div className={ui.grid2}>
        <label className={ui.field}>
          Event
          <select name="event_type" className={ui.input} value={eventType} onChange={(event) => setEventType(event.target.value)}>
            {postback.fire_on.map((event) => (
              <option key={event} value={event}>
                {event}
              </option>
            ))}
          </select>
        </label>
        <label className={ui.field}>
          Lead status
          <input name="status" className={ui.input} value={status} onChange={(event) => setStatus(event.target.value)} />
        </label>
        <label className={ui.field}>
          Sample payout
          <input name="payout" className={ui.input} inputMode="decimal" value={payout} onChange={(event) => setPayout(event.target.value)} />
        </label>
        <label className={ui.field}>
          Currency
          <input name="currency" className={ui.input} value={currency} onChange={(event) => setCurrency(event.target.value)} />
        </label>
      </div>
      <p className={ui.note}>URL that will be called. Sample lead id test-preview is replaced with a new test id when you fire.</p>
      <p className={styles.url}>{rendered}</p>
      {postback.warnings.map((warning) => (
        <p key={warning} className={`${ui.banner} ${ui.bannerBad}`} role="status">
          <b>Check the template</b>
          <span>{warning}</span>
        </p>
      ))}
      {postback.fire_on_status.length > 0 ? (
        <p className={ui.note}>Fires only when the lead status is {postback.fire_on_status.join(', ')}.</p>
      ) : null}
      <div className={ui.headerActions}>
        <FireButton disabled={blocked} />
        <span className={ui.note}>No lead and no payout are created. The attempt is stored on the postback log.</span>
      </div>
      {result.ok ? (
        <p className={`${ui.banner} ${result.outcome === 'success' ? ui.bannerOk : ui.bannerBad}`} role="status">
          <b>
            {result.outcome}
            {result.response_status != null ? ` · HTTP ${result.response_status}` : ''}
            {result.latency_ms != null ? ` · ${result.latency_ms} ms` : ''}
          </b>
          <span>
            {result.error_message ?? 'Their tracker answered.'} Logged as {result.event_id}. {result.request_url_redacted}
          </span>
        </p>
      ) : result.error ? (
        <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
          <b>Postback was not sent</b>
          <span>{result.error}</span>
        </p>
      ) : null}
    </form>
  );
}

function Preview({
  preview,
  fire,
}: {
  preview: PartnerLinkPreview;
  fire: (state: FireTestState, formData: FormData) => Promise<FireTestState>;
}) {
  const buyer = preview.redirectUrl ? destinationParamRows(preview.redirectUrl) : [];
  const who = preview.affiliateName || preview.affiliateId || 'Unknown partner';
  const offer = preview.campaignName || preview.campaignId || 'Unknown campaign';
  return (
    <>
      <section className={ui.card} aria-labelledby="plt-chain">
        <h2 className={ui.cardTitle} id="plt-chain">
          What their click carried
        </h2>
        <p className={ui.note}>
          {who} · {offer}
          {preview.destinationLabel ? ` · destination ${preview.destinationLabel}` : ''}
        </p>
        <ol className={styles.hops}>
          {preview.hops.map((hop, index) => (
            <li key={`${hop.url}-${index}`} className={styles.hop}>
              <span className={styles.step}>{index + 1}</span>
              <div>
                <b>{hop.note}</b>
                {hop.status != null ? <span className={ui.note}> HTTP {hop.status}</span> : null}
                <p className={styles.url}>{hop.url}</p>
              </div>
            </li>
          ))}
        </ol>
        {preview.warnings.map((warning) => (
          <p key={warning} className={`${ui.banner} ${ui.bannerBad}`} role="status">
            <span>{warning}</span>
          </p>
        ))}
      </section>

      <section aria-labelledby="plt-params">
        <h2 className={ui.cardTitle} id="plt-params">
          Values on our tracking link
        </h2>
        <div className={ui.tableWrap}>
          <table className={ui.table}>
            <thead>
              <tr>
                <th>Parameter</th>
                <th>Actual value</th>
              </tr>
            </thead>
            <tbody>
              {preview.inbound.params.map((param) => (
                <tr key={`${param.key}-${param.value}`}>
                  <td>{param.key}</td>
                  <td>{param.value}</td>
                </tr>
              ))}
              <tr>
                <td>Affluxa click id (preview only)</td>
                <td>{preview.affluxaClickId}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="plt-macros">
        <h2 className={ui.cardTitle} id="plt-macros">
          What a postback macro receives
        </h2>
        <div className={ui.tableWrap}>
          <table className={ui.table}>
            <thead>
              <tr>
                <th>Macro</th>
                <th>Value</th>
                <th>Where it came from</th>
              </tr>
            </thead>
            <tbody>
              {preview.fills.map((fill) => (
                <tr key={fill.macro}>
                  <td>{fill.macro}</td>
                  <td>{fill.value || '—'}</td>
                  <td>{fill.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="plt-buyer">
        <h2 className={ui.cardTitle} id="plt-buyer">
          Buyer redirect
        </h2>
        {preview.redirectError ? (
          <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
            <b>Redirect was not built</b>
            <span>{preview.redirectError}</span>
          </p>
        ) : (
          <>
            <p className={ui.note}>The buyer site is not opened. Weights and click totals stay as they are.</p>
            <p className={styles.url}>{preview.redirectUrl}</p>
            <div className={ui.tableWrap}>
              <table className={ui.table}>
                <thead>
                  <tr>
                    <th>Landing parameter</th>
                    <th>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {buyer.map((param) => (
                    <tr key={`${param.key}-${param.value}`}>
                      <td>{param.key}</td>
                      <td>{param.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section className={styles.stack} aria-labelledby="plt-pb">
        <h2 className={ui.cardTitle} id="plt-pb">
          Postback their platform will receive
        </h2>
        {preview.postbacks.length === 0 ? (
          <p className={ui.note}>
            No postback is set for this partner and campaign. Add one under Postbacks, with their click id in the macro that arrived on the link (often {'{sub1}'}).
          </p>
        ) : (
          preview.postbacks.map((postback) => (
            <PostbackCard key={postback.id} preview={preview} postback={postback} fire={fire} />
          ))
        )}
      </section>
    </>
  );
}

function armTargets(hosts: readonly string[]): string[] {
  const current = typeof window !== 'undefined' ? window.location.hostname : '';
  return linkTestArmHosts(hosts, current);
}

function armUrl(host: string, token: string, nonce: string): string {
  const local = host === 'localhost' || host.startsWith('127.');
  const protocol = local ? window.location.protocol : 'https:';
  return `${protocol}//${host}/r/${TRACKING_PROBE_SLUG}?arm=1&token=${encodeURIComponent(token)}&n=${encodeURIComponent(nonce)}`;
}

export function PartnerLinkTest({
  hosts = [],
  token = '',
  run,
  fire,
}: {
  hosts?: readonly string[];
  token?: string;
  run: (state: RunTestState, formData: FormData) => Promise<RunTestState>;
  fire: (state: FireTestState, formData: FormData) => Promise<FireTestState>;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [state, action] = useActionState(run, EMPTY_RUN);

  function followInBrowser() {
    const form = formRef.current;
    if (!form) return;
    const formEl: HTMLFormElement = form;
    const partner = String(new FormData(formEl).get('partner_url') ?? '').trim();
    if (!partner) {
      setLocalError('Paste the tracking link from the partner’s dashboard.');
      return;
    }
    if (!token) {
      setLocalError('Reload this page, then run the test again.');
      return;
    }
    const targets = armTargets(hosts);
    if (!targets.length) {
      setLocalError('Reload this page, then run the test again.');
      return;
    }
    const captured = formEl.querySelector<HTMLInputElement>('input[name="captured_url"]');
    if (captured) captured.value = '';
    let step = 0;
    let hopTimer = 0;
    let hopNonce = '';
    let channel: BroadcastChannel | null = null;

    function urlFor(host: string): string {
      hopNonce = `${Date.now()}-${step}`;
      return armUrl(host, token, hopNonce);
    }

    function cleanup() {
      window.clearTimeout(hopTimer);
      window.removeEventListener('message', onWindowMessage);
      channel?.close();
      channel = null;
    }

    function fail(message: string) {
      cleanup();
      setBusy(false);
      setLocalError(message);
    }

    function go(testWindow: Window) {
      window.clearTimeout(hopTimer);
      if (step >= targets.length) {
        try {
          testWindow.location.href = partner;
        } catch {
          fail('The test window was closed before their tracker reached Affluxa.');
          return;
        }
        hopTimer = window.setTimeout(() => {
          fail('Their window did not reach an Affluxa tracking link. If that window shows a fraud or disabled page, their tracker blocked this browser.');
        }, 20000);
        return;
      }
      if (step > 0) {
        try {
          testWindow.location.href = urlFor(targets[step] ?? '');
        } catch {
          fail('The test window was closed before their tracker reached Affluxa.');
          return;
        }
      }
      hopTimer = window.setTimeout(() => {
        step += 1;
        go(testWindow);
      }, 8000);
    }

    function handle(data: { source?: string; kind?: string; url?: string; n?: string } | null, origin: string, testWindow: Window) {
      if (!data || data.source !== LINK_TEST_MESSAGE) return;
      if (data.kind === 'captured' && typeof data.url === 'string' && data.url.includes('/r/')) {
        let landed = '';
        try {
          landed = linkTestHostName(new URL(data.url).hostname);
        } catch {
          return;
        }
        if (!landed) return;
        cleanup();
        if (captured) captured.value = data.url;
        setBusy(false);
        testWindow.close();
        formEl.requestSubmit();
        return;
      }
      if (data.kind !== 'armed' || (data.n && data.n !== hopNonce)) return;
      let originHost = '';
      try {
        originHost = linkTestHostName(new URL(origin).hostname);
      } catch {
        return;
      }
      if (originHost !== targets[step]) return;
      step += 1;
      go(testWindow);
    }

    function onWindowMessage(event: MessageEvent) {
      const testWindow = opened;
      if (!testWindow || event.source !== testWindow) return;
      handle(event.data as { source?: string; kind?: string; url?: string; n?: string } | null, event.origin, testWindow);
    }

    let opened: Window | null = null;
    window.addEventListener('message', onWindowMessage);
    try {
      channel = new BroadcastChannel(LINK_TEST_MESSAGE);
      channel.onmessage = (event: MessageEvent) => {
        if (!opened) return;
        handle(event.data as { source?: string; kind?: string; url?: string; n?: string } | null, window.location.origin, opened);
      };
    } catch {
      channel = null;
    }
    opened = window.open(urlFor(targets[0] ?? window.location.hostname), 'affluxa-link-test', 'width=520,height=720');
    if (!opened) {
      cleanup();
      setLocalError('Allow pop-ups for Affluxa, then run the test again. Their tracker records the click only in a real browser.');
      return;
    }
    setBusy(true);
    setLocalError(null);
    go(opened);
  }

  const error = localError || state.error;
  return (
    <div className={ui.page}>
      <header className={ui.headerText}>
        <h1 className={ui.title}>Test partner link</h1>
        <p className={ui.lede}>
          Paste the tracking link from the partner’s own dashboard. Run test opens it on the company domain in this address bar, then follows their link so the click id they append comes back on the postback.
        </p>
      </header>
      <form ref={formRef} action={action} className={ui.card}>
        <label className={ui.field} htmlFor="partner-url">
          Partner tracking link
          <textarea
            id="partner-url"
            name="partner_url"
            required
            rows={3}
            className={ui.input}
            defaultValue={state.url}
            placeholder="https://track.partner.example/click?offer_id=8841"
            spellCheck={false}
          />
        </label>
        <input type="hidden" name="captured_url" defaultValue="" />
        <p className={ui.note}>
          In their tracker, the offer URL should be your Affluxa link with their click-id macro on the parameter you will post back, for example sub1={'{click_id}'}. Allow the pop-up so their click id is the one their platform will accept.
        </p>
        <RunButton busy={busy} onClick={followInBrowser} />
      </form>
      {error ? (
        <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
          <b>Test did not finish</b>
          <span>{error}</span>
        </p>
      ) : null}
      {state.preview ? <Preview preview={state.preview} fire={fire} /> : null}
    </div>
  );
}
