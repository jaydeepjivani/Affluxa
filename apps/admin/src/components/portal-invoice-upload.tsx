'use client';

import { useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { validateAffiliateInvoiceUpload } from '@affluxa/shared';
import ui from '@/app/clear-ui.module.css';
import styles from '@/app/portal/invoices/page.module.css';
import { keepControlledValues } from '@/lib/forms/keep-controlled-values';
import { INVOICE_UPLOAD_ACCEPT, baseFilename, fileKind, fileSize } from '@/lib/affiliate-portal/invoices-view';

type Action = (formData: FormData) => Promise<void>;
type Picked = { filename: string; content_type: string; byte_size: number };

/** Same check the server runs (the affiliate ids are only compared, so any equal pair works). */
function check(invoiceId: string, file: Picked): string | null {
  const parsed = validateAffiliateInvoiceUpload({ invoice_id: invoiceId, ...file }, 'self', 'self');
  return parsed.ok ? null : parsed.error;
}

function Submit({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={ui.btnPrimary} disabled={pending || disabled}>
      {pending ? 'Uploading…' : 'Upload invoice'}
    </button>
  );
}

/**
 * Invoice document upload for one invoice. Posts invoice_id, filename, content_type and
 * byte_size to uploadInvoiceDocumentAction — the same metadata the
 * POST /api/affiliate/invoices body carries. The file input has no name, so the file's
 * bytes are not sent.
 */
export function PortalInvoiceUpload({ action, invoiceId, replacing = false }: { action: Action; invoiceId: string; replacing?: boolean }) {
  const [file, setFile] = useState<Picked | null>(null);
  const [error, setError] = useState<{ name: string; message: string } | null>(null);
  const [drag, setDrag] = useState(false);

  function pick(raw: File | undefined | null) {
    setDrag(false);
    if (!raw) return;
    const next = { filename: baseFilename(raw.name), content_type: (raw.type || '').toLowerCase(), byte_size: raw.size };
    const problem = check(invoiceId, next);
    if (problem) {
      setFile(null);
      setError({ name: next.filename || 'That file', message: problem });
      return;
    }
    setError(null);
    setFile(next);
  }

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    pick(event.target.files?.[0]);
    event.target.value = '';
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    pick(event.dataTransfer?.files?.[0]);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const problem = file ? check(invoiceId, file) : 'Choose a PDF, PNG or JPEG file first.';
    if (problem) {
      event.preventDefault();
      setError({ name: file?.filename ?? 'No file', message: problem });
    }
  }

  return (
    <form action={action} onSubmit={onSubmit} onReset={keepControlledValues} className={ui.col}>
      <input type="hidden" name="invoice_id" value={invoiceId} />
      <input type="hidden" name="filename" value={file?.filename ?? ''} />
      <input type="hidden" name="content_type" value={file?.content_type ?? ''} />
      <input type="hidden" name="byte_size" value={file ? String(file.byte_size) : ''} />

      {file ? (
        <div className={styles.picked}>
          <span className={styles.fileBadge} aria-hidden="true">
            {fileKind(file.content_type, file.filename)}
          </span>
          <span className={styles.pickedText}>
            <b className={ui.ellipsis}>{file.filename}</b>
            <span className={ui.sub}>
              {fileSize(file.byte_size)} · {file.content_type}
            </span>
          </span>
          <button type="button" className={`${ui.btn} ${ui.btnSm}`} onClick={() => setFile(null)}>
            Change
          </button>
        </div>
      ) : (
        <label
          className={`${styles.drop} ${drag ? styles.dropActive : ''} ${error ? styles.dropBad : ''}`}
          onDragOver={(event) => {
            event.preventDefault();
            if (!drag) setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
        >
          <input type="file" accept={INVOICE_UPLOAD_ACCEPT} onChange={onChange} className={styles.fileInput} aria-describedby={`up-hint-${invoiceId}`} />
          <span aria-hidden="true" className={styles.dropIcon}>
            ↑
          </span>
          <b>{replacing ? 'Drop a corrected invoice here or choose a file' : 'Drop your invoice here or choose a file'}</b>
          <span className={ui.sub} id={`up-hint-${invoiceId}`}>
            PDF, PNG or JPG · up to 10 MB · one file per period
          </span>
        </label>
      )}

      {error ? (
        <p className={`${ui.banner} ${ui.bannerBad}`} role="alert">
          <b>Can&apos;t use {error.name}.</b>
          <span>{error.message}</span>
        </p>
      ) : null}

      <div className={ui.formFoot}>
        <Submit disabled={!file} />
        <span className={ui.note}>Documents are private to you and admins.</span>
      </div>
    </form>
  );
}
