'use client';
// Semester-badge certificates: POST certificates/request/ queues the PDF (a background job), then
// GET certificates/<id>/download/ serves it to the signed-in owner only.
import { API_BASE, apiPost, apiGet, errorMessage, getAccessToken, type Page } from '../lib/api';

export interface CertificateRow {
  id: string;
  badgeLevel: number;
  badgeName: string;
  holderName: string;
  code: string;
  status: 'REQUESTED' | 'ISSUED' | 'FAILED' | 'REVOKED' | string;
  requestedAt: string;
  issuedAt: string | null;
}

export const listCertificates = () => apiGet<Page<CertificateRow>>('certificates/').then((p) => p.results);

async function download(cert: CertificateRow) {
  const res = await fetch(`${API_BASE}/certificates/${cert.id}/download/`, {
    credentials: 'include',
    headers: { Authorization: `Bearer ${getAccessToken() ?? ''}` },
  });
  if (!res.ok) throw new Error('The certificate is not ready to download yet.');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = `JAAGO-certificate-${cert.badgeLevel}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Request (or fetch) the certificate for a badge level and download it once it is issued. */
export async function requestCertificate(ctx: { notify: (title: string, body?: string) => void }, badgeLevel: number) {
  try {
    const cert = await apiPost<CertificateRow>('certificates/request/', { badgeLevel });
    if (cert.status === 'ISSUED') {
      await download(cert);
      ctx.notify('Certificate downloaded', `${cert.badgeName} · code ${cert.code}`);
    } else {
      ctx.notify('Certificate requested', 'It is being prepared — press the button again in a minute to download it.');
    }
  } catch (e) {
    ctx.notify('Certificate', errorMessage(e));
  }
}
