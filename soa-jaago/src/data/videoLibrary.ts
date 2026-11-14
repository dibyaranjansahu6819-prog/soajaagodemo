/**
 * JAAGO video library — YouTube links added by the main admin (Admin → Video Library)
 * and shown on the public /videos page.
 *
 * Demo storage: localStorage. The admin portal runs on its own origin in development,
 * so links saved there show on the site once both share a backend (or the same origin).
 */
export interface JaagoVideo {
  id: string;
  youtubeId: string;
  title: string;
  description: string;
  tag?: string;
  date?: string;
}

const KEY = 'jaago_video_library';

/** The one real example until the admin adds more. */
export const SAMPLE_VIDEOS: JaagoVideo[] = [
  {
    id: 'v-genesis-2k17',
    youtubeId: 'zkwhYNRW0NA',
    title: 'What is JAAGO? — Genesis 2K17 skit',
    description:
      'A skit performed at Genesis 2K17, ITER, retelling the work JAAGO volunteers did in villages, classrooms and hospitals.',
    tag: 'About JAAGO',
    date: '2017',
  },
];

/** Accepts a full YouTube URL (watch, youtu.be, shorts, embed) or a bare 11-character id. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:youtu\.be\/|v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/);
  return m ? m[1] : null;
}

export function loadVideos(): JaagoVideo[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const list = JSON.parse(raw) as JaagoVideo[];
      if (Array.isArray(list)) return list;
    }
  } catch {
    /* fall through to the sample */
  }
  return SAMPLE_VIDEOS;
}

export function saveVideos(list: JaagoVideo[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable — keep in memory only */
  }
}

export const thumbUrl = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
