// A "choose a photo" box for admin forms (replaces typing a photo link): pick an image from the computer, see a
// preview, send it with the form as multipart data. Images up to 5 MB (the server's limit).
import { useEffect, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { adminApi } from './adminApi';

const MAX_BYTES = 5 * 1024 * 1024;

export function PhotoPicker({ file, onChange, label = 'Photo (optional)' }: { file: File | null; onChange: (f: File | null) => void; label?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!file) return setUrl(null);
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const pick = (f: File | undefined) => {
    setProblem('');
    if (!f) return;
    if (!f.type.startsWith('image/')) return setProblem('Choose an image file (JPG, PNG or WebP).');
    if (f.size > MAX_BYTES) return setProblem('The image must be 5 MB or smaller.');
    onChange(f);
  };

  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>{label}</label>
      {file && url ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <img src={url} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 8 }} />
          <span style={{ fontSize: 12, color: '#64748b', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>{file.name}</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onChange(null)} aria-label="Remove the chosen photo">
            <X size={14} /> Remove
          </button>
        </div>
      ) : (
        <label className="la-dropzone" style={{ padding: 16, margin: 0 }}>
          <input type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
          <ImagePlus size={24} color="#c2410c" />
          <span className="la-dropzone-text">Click to choose a photo</span>
          <span className="la-dropzone-hint">JPG, PNG or WebP, up to 5 MB</span>
        </label>
      )}
      {problem && (
        <p role="alert" style={{ color: '#b91c1c', fontSize: 12, marginTop: 6 }}>
          {problem}
        </p>
      )}
    </div>
  );
}

/** POST a form to the API as multipart data, adding the chosen photo (if any) under `fileField`. */
export function postWithPhoto(path: string, fields: Record<string, string | number | boolean | undefined>, file: File | null, fileField: string) {
  const form = new FormData();
  Object.entries(fields).forEach(([k, v]) => v !== undefined && v !== '' && form.append(k, String(v)));
  if (file) form.append(fileField, file);
  return adminApi(path, { method: 'POST', body: form, raw: true });
}
