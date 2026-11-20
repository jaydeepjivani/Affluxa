import ui from '@/app/clear-ui.module.css';
import { toneClassName } from '@/lib/campaigns/campaign-view';

/** Status badge for any lifecycle status (active, paused, draft, archived, inactive…). */
export function ClearStatusPill({ status, large }: { status: string; large?: boolean }) {
  const label = status ? status.charAt(0).toUpperCase() + status.slice(1) : '—';
  return <span className={[ui.pill, large ? ui.pillLg : '', ui[toneClassName(status)]].join(' ')}>{label}</span>;
}
