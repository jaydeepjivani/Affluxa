import { connect } from 'node:tls';
import { Resolver } from 'node:dns/promises';
import { TRACKING_PROBE_SLUG, trackingVerificationName, type DomainCheckStatus } from '@affluxa/shared';

export type DomainProbes = {
  cname: (hostname: string) => Promise<string[]>;
  txt: (hostname: string) => Promise<string[]>;
  tls: (hostname: string) => Promise<{ status: DomainCheckStatus; detail: string }>;
  reachable: (hostname: string) => Promise<{ status: DomainCheckStatus; detail: string }>;
};

const resolver = new Resolver();
resolver.setServers(['1.1.1.1', '8.8.8.8']);

function withTimeout<T>(work: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out.`)), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export async function lookupCname(hostname: string): Promise<string[]> {
  try {
    return await withTimeout(resolver.resolveCname(hostname), 4000, 'CNAME lookup');
  } catch {
    return [];
  }
}

export async function lookupTxt(hostname: string): Promise<string[]> {
  try {
    const rows = await withTimeout(resolver.resolveTxt(trackingVerificationName(hostname)), 4000, 'TXT lookup');
    return rows.map((chunks) => chunks.join(''));
  } catch {
    return [];
  }
}

export function checkTls(hostname: string): Promise<{ status: DomainCheckStatus; detail: string }> {
  return new Promise((resolve) => {
    const socket = connect({
      host: hostname,
      port: 443,
      servername: hostname,
      timeout: 5000,
    });
    const finish = (status: DomainCheckStatus, detail: string) => {
      socket.destroy();
      resolve({ status, detail });
    };
    socket.setTimeout(5000, () => finish('fail', 'TLS handshake timed out.'));
    socket.once('error', (error) => finish('fail', error.message || 'TLS handshake failed.'));
    socket.once('secureConnect', () => {
      const cert = socket.getPeerCertificate();
      const names = [cert.subjectaltname ?? '', cert.subject?.CN ?? ''].join(' ').toLowerCase();
      const ok = names.includes(hostname.toLowerCase());
      finish(ok ? 'pass' : 'fail', ok ? `Certificate matches ${hostname}.` : `Certificate does not list ${hostname}.`);
    });
  });
}

export async function checkReachable(hostname: string): Promise<{ status: DomainCheckStatus; detail: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(`https://${hostname}/r/${TRACKING_PROBE_SLUG}`, {
      redirect: 'manual',
      signal: controller.signal,
      headers: { 'user-agent': 'affluxa-domain-verify' },
    });
    const marker = response.headers.get('x-affluxa-tracking');
    if (response.status === 200 && marker === 'probe') {
      return { status: 'pass', detail: 'Host answered the click route without recording a click.' };
    }
    return {
      status: 'fail',
      detail: `Host responded ${response.status}, not the Affluxa click probe.`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Request failed.';
    return { status: 'fail', detail: message };
  } finally {
    clearTimeout(timer);
  }
}

export const liveDomainProbes: DomainProbes = {
  cname: lookupCname,
  txt: lookupTxt,
  tls: checkTls,
  reachable: checkReachable,
};
