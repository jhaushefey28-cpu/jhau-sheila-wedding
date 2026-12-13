'use client';

import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import QRCode from 'qrcode';
import { buildWorkbookSpec, mergeGuests, parseGuestRows, type SheetSpec } from './guestExcel';

// Same project the public site reads from / writes to
// (public/site/config.js and public/site/index.html).
// The anon key only allows reading/writing this wedding's own rows —
// it is not a secret credential.
const SUPABASE_URL = 'https://uizyibmeltqzwyuyfpvv.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVpenlpYm1lbHRxend5dXlmcHZ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEzMzM4NzcsImV4cCI6MjEwNjkwOTg3N30.UQzfwQOIdkjRWu--2E__vjPgt3zL7_LxZGX7W777xf8';

// Change this to whatever you like — it only protects this page from
// casual visitors, guests never see it.
const ADMIN_PASSWORD = 'JhauSheila2026';

const THEMES = [
  { value: 'classic-ivory', label: 'Classic Ivory — light, warm gold' },
  { value: 'sage-garden', label: 'Sage Garden — soft green, botanical' },
  { value: 'sage-blush', label: 'Sage & Blush — sage green, light pink accents' },
  { value: 'dusty-rose', label: 'Dusty Rose — blush pink, romantic' },
  { value: 'emerald-night', label: 'Emerald Night — deep green, dramatic' },
  { value: 'champagne-taupe', label: 'Champagne Taupe — modern neutral' },
  { value: 'midnight-gold', label: 'Midnight Gold — black-tie formal' },
];

const DOOR_STYLES = [
  { value: 'floral-arch', label: 'Floral Arch', desc: 'An arch doorway with a garland and your initials — no photo needed.' },
  { value: 'art-deco', label: 'Art Deco Fan', desc: 'A bold geometric fan motif, modern and formal.' },
  { value: 'botanical-ring', label: 'Botanical Ring', desc: 'A soft laurel-wreath circle around your initials.' },
  { value: 'classic-frame', label: 'Classic Frame', desc: 'Ornate corners, "The Wedding Of" invitation style.' },
  { value: 'photo', label: 'My own photo', desc: 'Upload your own door or venue photo instead.' },
];

const DOOR_STYLE_ICONS: Record<string, React.ReactNode> = {
  'floral-arch': (
    <svg viewBox="0 0 90 120" width="56" height="74">
      <rect width="90" height="120" fill="#F5EFE2" />
      <path d="M18 112 L18 45 A27 27 0 0 1 72 45 L72 112 Z" fill="#FBF8F1" stroke="#B4913F" strokeWidth="2" />
      <circle cx="30" cy="30" r="5" fill="#E4B9AE" stroke="#B4913F" strokeWidth="1" />
      <circle cx="45" cy="18" r="6" fill="#DCC98F" stroke="#B4913F" strokeWidth="1" />
      <circle cx="60" cy="30" r="5" fill="#E4B9AE" stroke="#B4913F" strokeWidth="1" />
      <text x="45" y="80" textAnchor="middle" fontFamily="Georgia, serif" fontSize="22" fill="#B4913F">J&amp;S</text>
    </svg>
  ),
  'art-deco': (
    <svg viewBox="0 0 90 120" width="56" height="74">
      <rect width="90" height="120" fill="#F5EFE2" />
      <rect x="14" y="12" width="62" height="96" fill="#FBF8F1" stroke="#B4913F" strokeWidth="2" />
      {[20, 40, 60, 80, 100, 120, 140, 160].map((d) => (
        <line key={d} x1="45" y1="30" x2={45 + 28 * Math.cos((d * Math.PI) / 180)} y2={30 - 28 * Math.sin((d * Math.PI) / 180)} stroke="#B4913F" strokeWidth="1" />
      ))}
      <text x="45" y="85" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize="20" fill="#B4913F" letterSpacing="2">JS</text>
    </svg>
  ),
  'botanical-ring': (
    <svg viewBox="0 0 90 120" width="56" height="74">
      <rect width="90" height="120" fill="#F5EFE2" />
      <rect x="14" y="12" width="62" height="96" fill="#FBF8F1" stroke="#DCC98F" strokeWidth="1" />
      <circle cx="45" cy="55" r="26" fill="none" stroke="#B4913F" strokeWidth="2" />
      <text x="45" y="63" textAnchor="middle" fontFamily="Georgia, serif" fontSize="22" fill="#B4913F">J&amp;S</text>
      <ellipse cx="22" cy="80" rx="8" ry="3" fill="#33413A" opacity=".6" transform="rotate(-30 22 80)" />
      <ellipse cx="68" cy="80" rx="8" ry="3" fill="#33413A" opacity=".6" transform="rotate(30 68 80)" />
    </svg>
  ),
  'classic-frame': (
    <svg viewBox="0 0 90 120" width="56" height="74">
      <rect width="90" height="120" fill="#F5EFE2" />
      <rect x="14" y="12" width="62" height="96" fill="#FBF8F1" stroke="#DCC98F" strokeWidth="1" />
      <path d="M18 30 L18 16 L32 16" fill="none" stroke="#B4913F" strokeWidth="2" />
      <path d="M72 30 L72 16 L58 16" fill="none" stroke="#B4913F" strokeWidth="2" />
      <path d="M18 90 L18 104 L32 104" fill="none" stroke="#B4913F" strokeWidth="2" />
      <path d="M72 90 L72 104 L58 104" fill="none" stroke="#B4913F" strokeWidth="2" />
      <text x="45" y="58" textAnchor="middle" fontFamily="Georgia, serif" fontStyle="italic" fontSize="17" fill="#2E2620">Jhau</text>
      <text x="45" y="76" textAnchor="middle" fontFamily="Georgia, serif" fontStyle="italic" fontSize="17" fill="#2E2620">Sheila</text>
    </svg>
  ),
  photo: (
    <svg viewBox="0 0 90 120" width="56" height="74">
      <rect width="90" height="120" fill="#F5EFE2" />
      <rect x="14" y="12" width="62" height="96" fill="#EDE6D6" stroke="#DCC98F" strokeWidth="1" />
      <circle cx="35" cy="40" r="9" fill="#DCC98F" />
      <path d="M18 92 L38 64 L54 80 L64 68 L72 92 Z" fill="#CBB789" />
    </svg>
  ),
};

const ROLE_OPTIONS = [
  { value: 'ninong', label: 'Ninong' },
  { value: 'ninang', label: 'Ninang' },
  { value: 'principal-sponsor', label: 'Principal Sponsor' },
  { value: 'secondary-sponsor', label: 'Secondary Sponsor' },
  { value: 'entourage', label: 'Entourage' },
  { value: 'family', label: 'Family' },
  { value: 'guest', label: 'Guest' },
];

type ScheduleItem = { time: string; title: string; note: string };
type Venue = { label: string; name: string; address: string; time: string; mapUrl: string };
type PaletteItem = { name: string; hex: string };
type FaqItem = { q: string; a: string };
type GuestItem = { name: string; role: string; table?: string };

type WeddingConfig = {
  partner1: string;
  partner2: string;
  familiesLine: string;
  inviteLine: string;
  date: string;
  dateEnd: string;
  locationShort: string;
  hashtag: string;
  theme: string;
  welcomeTitle: string;
  welcomeMessage: string[];
  scheduleTitle: string;
  scheduleLede: string;
  schedule: ScheduleItem[];
  venuesTitle: string;
  venuesLede: string;
  venues: Venue[];
  attireTitle: string;
  attireLede: string;
  attireText: string;
  attireNote: string;
  palette: PaletteItem[];
  faqTitle: string;
  faqLede: string;
  faq: FaqItem[];
  contact: { name: string; phone: string; email: string };
  doorStyle: string;
  doorPhoto: string;
  heroPhoto: string;
  galleryTitle: string;
  photos: { src: string; alt: string }[];
  bgMusic: string;
  rsvp: {
    title: string;
    lede: string;
    deadline: string;
    open?: boolean;
    maxGuests: number;
    mealOptions: string[];
    askSongRequest: boolean;
  };
  guestList: GuestItem[];
};

const EMPTY_CONFIG: WeddingConfig = {
  partner1: '', partner2: '', familiesLine: '', inviteLine: '',
  date: '', dateEnd: '', locationShort: '', hashtag: '', theme: 'classic-ivory',
  welcomeTitle: '', welcomeMessage: [''],
  scheduleTitle: '', scheduleLede: '', schedule: [],
  venuesTitle: '', venuesLede: '',
  venues: [
    { label: 'Ceremony', name: '', address: '', time: '', mapUrl: '' },
    { label: 'Reception', name: '', address: '', time: '', mapUrl: '' },
  ],
  attireTitle: '', attireLede: '', attireText: '', attireNote: '', palette: [],
  faqTitle: '', faqLede: '', faq: [],
  contact: { name: '', phone: '', email: '' },
  doorStyle: 'floral-arch', doorPhoto: '', heroPhoto: '',
  galleryTitle: 'Our story in pictures', photos: [], bgMusic: '',
  rsvp: { title: '', lede: '', deadline: '', maxGuests: 4, mealOptions: [], askSongRequest: true },
  guestList: [],
};

type Rsvp = {
  id: string;
  created_at: string;
  name: string;
  role: string | null;
  attending: 'yes' | 'no';
  guests: number | null;
  meal: string | null;
  song: string | null;
  message: string | null;
};

const ROLE_LABELS: Record<string, string> = Object.fromEntries(
  ROLE_OPTIONS.map((r) => [r.value, r.label])
);

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

function sb(path: string, init?: RequestInit) {
  return fetch(SUPABASE_URL + path, {
    ...init,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      ...(init?.headers || {}),
    },
  });
}

export default function Admin() {
  const [unlocked, setUnlocked] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [tab, setTab] = useState<'rsvps' | 'details' | 'share'>('rsvps');

  useEffect(() => {
    try {
      if (sessionStorage.getItem('wedding-admin-unlocked') === '1') setUnlocked(true);
    } catch {}
  }, []);

  function tryUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (passwordInput === ADMIN_PASSWORD) {
      setUnlocked(true);
      setPasswordError('');
      try {
        sessionStorage.setItem('wedding-admin-unlocked', '1');
      } catch {}
    } else {
      setPasswordError('Incorrect password.');
    }
  }

  if (!unlocked) {
    return (
      <main style={styles.lockScreen}>
        <form onSubmit={tryUnlock} style={styles.lockBox}>
          <h1 style={styles.lockTitle}>Jhau &amp; Sheila — Admin</h1>
          <p style={styles.lockSub}>Enter the admin password to continue.</p>
          <input
            type={showPassword ? 'text' : 'password'}
            autoFocus
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder="Password"
            autoComplete="current-password"
            style={styles.input}
          />
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, margin: '10px 0', cursor: 'pointer' }}>
            <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />
            Show password
          </label>
          {passwordError && <p style={styles.errorText}>{passwordError}</p>}
          <button type="submit" style={styles.primaryBtn}>Unlock</button>
        </form>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <div style={styles.wrap}>
        <a href="/" style={styles.back}>&larr; Back to invitation</a>
        <header style={styles.header}>
          <div>
            <p style={styles.eyebrow}>Wedding admin</p>
            <h1 style={styles.h1}>Jhau &amp; Sheila</h1>
          </div>
        </header>

        <div style={styles.tabs}>
          <button
            onClick={() => setTab('rsvps')}
            style={tab === 'rsvps' ? styles.tabActive : styles.tab}
          >
            RSVP Replies
          </button>
          <button
            onClick={() => setTab('details')}
            style={tab === 'details' ? styles.tabActive : styles.tab}
          >
            Edit Wedding Details
          </button>
          <button
            onClick={() => setTab('share')}
            style={tab === 'share' ? styles.tabActive : styles.tab}
          >
            Share / QR Code
          </button>
        </div>

        {tab === 'rsvps' ? <RsvpTab /> : tab === 'details' ? <DetailsTab /> : <ShareTab />}
      </div>
    </main>
  );
}

/* Turns the plain workbook description from guestExcel.ts into a SheetJS
   sheet (formula cells keep their pre-computed value so previews work). */
function specToWorksheet(sh: SheetSpec): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};
  let maxR = 0, maxC = 0;
  sh.rows.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (cell.v === undefined && !cell.f) return;
      const v = cell.v === undefined ? '' : cell.v;
      const obj: XLSX.CellObject = { t: typeof v === 'number' ? 'n' : 's', v };
      if (cell.f) obj.f = cell.f;
      ws[XLSX.utils.encode_cell({ r, c })] = obj;
      maxR = Math.max(maxR, r);
      maxC = Math.max(maxC, c);
    })
  );
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
  ws['!cols'] = sh.widths.map((wch) => ({ wch }));
  return ws;
}

/* ----------------------------- RSVP tab ----------------------------- */

function RsvpTab() {
  const [rows, setRows] = useState<Rsvp[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchRows();
  }, []);

  async function fetchRows() {
    setLoading(true);
    setError('');
    try {
      const res = await sb('/rest/v1/rsvps?select=*&order=created_at.desc');
      if (!res.ok) throw new Error(String(res.status));
      setRows(await res.json());
    } catch {
      setError('Could not load RSVPs. Please try refreshing.');
    } finally {
      setLoading(false);
    }
  }

  function downloadExcel() {
    const data = rows.map((r) => ({
      Name: r.name,
      Role: ROLE_LABELS[r.role || 'guest'] || r.role || '',
      Attending: r.attending === 'yes' ? 'Yes' : 'No',
      'Number of Guests': r.attending === 'yes' ? r.guests || 1 : 0,
      'Meal Choice': r.meal || '',
      'Song Request': r.song || '',
      Message: r.message || '',
      'Submitted At': formatDate(r.created_at),
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    ws['!cols'] = [
      { wch: 24 }, { wch: 18 }, { wch: 10 }, { wch: 16 },
      { wch: 18 }, { wch: 24 }, { wch: 36 }, { wch: 20 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'RSVPs');
    const today = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `jhau-sheila-rsvps-${today}.xlsx`);
  }

  const attendingYes = rows.filter((r) => r.attending === 'yes');
  const totalHeadcount = attendingYes.reduce((sum, r) => sum + (r.guests || 1), 0);

  return (
    <div>
      <div style={styles.headerActions}>
        <button onClick={fetchRows} style={styles.secondaryBtn}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
        <button onClick={downloadExcel} style={styles.primaryBtn} disabled={rows.length === 0}>
          Download Excel (.xlsx)
        </button>
      </div>

      <div style={styles.statsRow}>
        <div style={styles.statCard}><span style={styles.statNum}>{rows.length}</span><span style={styles.statLabel}>Total replies</span></div>
        <div style={styles.statCard}><span style={styles.statNum}>{attendingYes.length}</span><span style={styles.statLabel}>Attending</span></div>
        <div style={styles.statCard}><span style={styles.statNum}>{rows.length - attendingYes.length}</span><span style={styles.statLabel}>Not attending</span></div>
        <div style={styles.statCard}><span style={styles.statNum}>{totalHeadcount}</span><span style={styles.statLabel}>Total headcount</span></div>
      </div>

      {error && <p style={styles.errorText}>{error}</p>}

      <div style={styles.tableWrap}>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Name</th>
              <th style={styles.th}>Role</th>
              <th style={styles.th}>Attending</th>
              <th style={styles.th}>Guests</th>
              <th style={styles.th}>Meal</th>
              <th style={styles.th}>Song</th>
              <th style={styles.th}>Message</th>
              <th style={styles.th}>Submitted</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && !loading && (
              <tr><td style={styles.emptyCell} colSpan={8}>No RSVPs yet.</td></tr>
            )}
            {rows.map((r) => (
              <tr key={r.id}>
                <td style={styles.td}>{r.name}</td>
                <td style={styles.td}>{ROLE_LABELS[r.role || 'guest'] || r.role || ''}</td>
                <td style={styles.td}>{r.attending === 'yes' ? 'Yes' : 'No'}</td>
                <td style={styles.td}>{r.attending === 'yes' ? r.guests || 1 : 0}</td>
                <td style={styles.td}>{r.meal || ''}</td>
                <td style={styles.td}>{r.song || ''}</td>
                <td style={styles.td}>{r.message || ''}</td>
                <td style={styles.td}>{formatDate(r.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------------------- Share tab ------------------------------
   A printable/shareable QR code card: scanning it opens this exact
   site (wherever it's actually deployed — window.location.origin, so
   this works unchanged if this admin page is ever reused for a
   different wedding on a different domain). Generated entirely in the
   browser (the "qrcode" package), composited onto a nicer card with
   the couple's names/date, then downloadable as a PNG to paste into
   printed invitations, Messenger, or anywhere else. */

function ShareTab() {
  const [names, setNames] = useState({ partner1: '', partner2: '', date: '' });
  const [loading, setLoading] = useState(true);
  const [siteUrl, setSiteUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [building, setBuilding] = useState(false);
  const [cardError, setCardError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setSiteUrl(window.location.origin + '/');
    (async () => {
      try {
        const res = await sb('/rest/v1/wedding_config?id=eq.default&select=data');
        const rows = await res.json();
        const d = rows[0]?.data || {};
        setNames({ partner1: d.partner1 || '', partner2: d.partner2 || '', date: d.date || '' });
      } catch {
        // Card still works without names/date — it just shows the link.
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  function formatCardDate(iso: string) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    } catch {
      return '';
    }
  }

  async function buildCard() {
    if (!siteUrl || !canvasRef.current) return;
    setBuilding(true);
    setCardError('');
    try {
      const qrDataUrl = await QRCode.toDataURL(siteUrl, {
        width: 640,
        margin: 1,
        color: { dark: '#2E2620FF', light: '#FFFFFFFF' },
      });
      const qrImg = new Image();
      await new Promise<void>((resolve, reject) => {
        qrImg.onload = () => resolve();
        qrImg.onerror = () => reject(new Error('qr image load failed'));
        qrImg.src = qrDataUrl;
      });

      const W = 900, H = 1125;
      const canvas = canvasRef.current;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d')!;

      // Background
      ctx.fillStyle = '#FBF8F1';
      ctx.fillRect(0, 0, W, H);

      // Outer frame
      ctx.strokeStyle = '#B4913F';
      ctx.lineWidth = 3;
      ctx.strokeRect(28, 28, W - 56, H - 56);
      ctx.strokeStyle = 'rgba(180,145,63,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(40, 40, W - 80, H - 80);

      ctx.textAlign = 'center';

      // Eyebrow
      ctx.fillStyle = '#B4913F';
      ctx.font = '22px Georgia, serif';
      ctx.fillText('S C A N   T O   R S V P', W / 2, 140);

      // Couple names
      const coupleLine = [names.partner1, names.partner2].filter(Boolean).join(' & ') || 'Scan to view our invitation';
      ctx.fillStyle = '#2E2620';
      ctx.font = '56px Georgia, serif';
      ctx.fillText(coupleLine, W / 2, 215);

      // Date
      const dateLine = formatCardDate(names.date);
      if (dateLine) {
        ctx.fillStyle = '#5B5147';
        ctx.font = '26px Georgia, serif';
        ctx.fillText(dateLine, W / 2, 258);
      }

      // Thin rule
      ctx.strokeStyle = '#DCC98F';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(W / 2 - 70, 295);
      ctx.lineTo(W / 2 + 70, 295);
      ctx.stroke();

      // QR, centered, with a white card + thin border behind it
      const qrSize = 520;
      const qrX = (W - qrSize) / 2;
      const qrY = 345;
      const pad = 24;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(qrX - pad, qrY - pad, qrSize + pad * 2, qrSize + pad * 2);
      ctx.strokeStyle = '#ECE2C9';
      ctx.lineWidth = 1;
      ctx.strokeRect(qrX - pad, qrY - pad, qrSize + pad * 2, qrSize + pad * 2);
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

      // Caption under the QR
      ctx.fillStyle = '#5B5147';
      ctx.font = '22px Georgia, serif';
      ctx.fillText("We can't wait to celebrate with you!", W / 2, qrY + qrSize + 70);

      // Fallback link text, in case the scan fails
      ctx.fillStyle = '#8a7a5c';
      ctx.font = '18px Georgia, serif';
      ctx.fillText(siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''), W / 2, qrY + qrSize + 104);
    } catch {
      setCardError('Could not generate the QR card. Please try again.');
    } finally {
      setBuilding(false);
    }
  }

  useEffect(() => {
    if (!loading && siteUrl) buildCard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, siteUrl, names.partner1, names.partner2, names.date]);

  function downloadCard() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = 'wedding-qr-invite.png';
    a.click();
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(siteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCardError('Could not copy automatically — please copy the link by hand.');
    }
  }

  return (
    <div>
      <div style={styles.section}>
        <h2 style={styles.sectionTitle}>Share your invite</h2>
        <p style={styles.statLabel}>
          Guests scan this to open your invitation and RSVP directly — no need to type or paste the link.
          Download it as an image to send in chat, print on physical invitation cards, or post at the venue.
        </p>

        {loading ? (
          <p style={styles.statLabel}>Loading…</p>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', margin: '14px 0' }}>
              <input style={{ ...styles.input, flex: '1 1 260px' }} readOnly value={siteUrl} onFocus={(e) => e.currentTarget.select()} />
              <button type="button" style={styles.secondaryBtn} onClick={copyLink}>{copied ? 'Copied!' : 'Copy link'}</button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', margin: '18px 0' }}>
              <canvas
                ref={canvasRef}
                style={{ width: '100%', maxWidth: 420, height: 'auto', borderRadius: 10, boxShadow: '0 8px 30px rgba(0,0,0,.08)' }}
              />
            </div>

            {cardError && <p style={styles.errorText}>{cardError}</p>}

            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <button type="button" style={styles.primaryBtn} onClick={downloadCard} disabled={building}>
                {building ? 'Preparing…' : 'Download QR Code (PNG)'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* --------------------------- Details tab ----------------------------- */

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={styles.field}>
      <span style={styles.fieldLabel}>{label}</span>
      {children}
    </label>
  );
}

function DetailsTab() {
  const [cfg, setCfg] = useState<WeddingConfig>(EMPTY_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedAt, setSavedAt] = useState<string>('');
  const [uploading, setUploading] = useState<string>('');
  const [uploadError, setUploadError] = useState('');
  const [guestMsg, setGuestMsg] = useState('');
  const [guestBusy, setGuestBusy] = useState(false);
  const [replaceOnImport, setReplaceOnImport] = useState(false);

  useEffect(() => {
    load();
  }, []);

  // Download the guest workbook: Guest List + RSVP Replies + Summary, with
  // live Yes / No / Pending formulas (see guestExcel.ts).
  async function downloadGuestWorkbook() {
    setGuestBusy(true);
    setGuestMsg('');
    try {
      const res = await sb('/rest/v1/rsvps?select=*&order=created_at.desc');
      if (!res.ok) throw new Error(String(res.status));
      const replies: Rsvp[] = await res.json();
      const spec = buildWorkbookSpec(cfg.guestList, replies, ROLE_OPTIONS, formatDate);
      const wb = XLSX.utils.book_new();
      spec.forEach((sh) => XLSX.utils.book_append_sheet(wb, specToWorksheet(sh), sh.name));
      const today = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `jhau-sheila-guest-list-${today}.xlsx`);
      setGuestMsg('Downloaded. Open it in Excel — the Yes / No columns fill in by themselves.');
    } catch {
      setGuestMsg('Could not build the workbook (could not load the replies). Please try again.');
    } finally {
      setGuestBusy(false);
    }
  }

  // Read a filled-in Excel/CSV file into the guest list (not saved until
  // the person presses "Save changes").
  async function importGuestExcel(file: File) {
    setGuestBusy(true);
    setGuestMsg('');
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const sheetName = wb.SheetNames.includes('Guest List') ? 'Guest List' : wb.SheetNames[0];
      const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheetName], { header: 1, raw: true, defval: '' });
      const parsed = parseGuestRows(rows, ROLE_OPTIONS);
      if (parsed.guests.length === 0) {
        setGuestMsg('No guest names found. The first columns should be Name, Role, Table (see the downloaded workbook).');
        return;
      }
      const merged = mergeGuests(cfg.guestList, parsed.guests, replaceOnImport);
      set('guestList', merged.list);
      let msg = replaceOnImport
        ? `Imported ${merged.added} guests (replaced the old list).`
        : `Imported: ${merged.added} new, ${merged.updated} updated.`;
      if (parsed.unknownRoles.length) msg += ` Unknown role treated as Guest: ${parsed.unknownRoles.join(', ')}.`;
      setGuestMsg(msg + ' Press "Save changes" to publish.');
    } catch {
      setGuestMsg('Could not read that file. Please use an .xlsx or .csv file.');
    } finally {
      setGuestBusy(false);
    }
  }

  // Low-level upload used by photos, gallery items, and the music file —
  // returns the public URL, or null (and sets uploadError) on failure.
  async function uploadFile(file: File, tag: string, maxMB: number): Promise<string | null> {
    if (file.size > maxMB * 1024 * 1024) {
      setUploadError(`Please choose a file under ${maxMB}MB.`);
      return null;
    }
    setUploading(tag);
    setUploadError('');
    try {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
      const path = `${tag}-${Date.now()}.${ext}`;
      const res = await fetch(`${SUPABASE_URL}/storage/v1/object/wedding-photos/${path}`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': file.type || 'application/octet-stream',
        },
        body: file,
      });
      if (!res.ok) throw new Error(String(res.status));
      return `${SUPABASE_URL}/storage/v1/object/public/wedding-photos/${path}`;
    } catch {
      setUploadError('Upload failed. Please try again.');
      return null;
    } finally {
      setUploading('');
    }
  }

  async function uploadPhoto(file: File, key: 'doorPhoto' | 'heroPhoto') {
    const url = await uploadFile(file, key, 8);
    if (url) setCfg((c) => ({ ...c, [key]: url }));
  }

  async function uploadGalleryPhoto(file: File, index: number) {
    const url = await uploadFile(file, `gallery-${index}`, 8);
    if (url) setCfg((c) => ({ ...c, photos: patch(c.photos, index, { ...c.photos[index], src: url }) }));
  }

  async function uploadBgMusic(file: File) {
    const url = await uploadFile(file, 'bgmusic', 15);
    if (url) setCfg((c) => ({ ...c, bgMusic: url }));
  }

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await sb('/rest/v1/wedding_config?id=eq.default&select=data');
      if (!res.ok) throw new Error(String(res.status));
      const rows = await res.json();
      if (rows[0]?.data) {
        setCfg({ ...EMPTY_CONFIG, ...rows[0].data });
      }
    } catch {
      setError('Could not load current details.');
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    setSaving(true);
    setError('');
    try {
      const res = await sb('/rest/v1/wedding_config?id=eq.default', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ data: cfg, updated_at: new Date().toISOString() }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setSavedAt(new Date().toLocaleTimeString('en-PH'));
    } catch {
      setError('Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  function set<K extends keyof WeddingConfig>(key: K, value: WeddingConfig[K]) {
    setCfg((c) => ({ ...c, [key]: value }));
  }

  if (loading) return <p style={styles.statLabel}>Loading current details…</p>;

  const ceremony = cfg.venues[0] || { label: 'Ceremony', name: '', address: '', time: '', mapUrl: '' };
  const reception = cfg.venues[1] || { label: 'Reception', name: '', address: '', time: '', mapUrl: '' };

  function setVenue(i: number, v: Venue) {
    const next = [...cfg.venues];
    next[i] = v;
    set('venues', next);
  }

  return (
    <div>
      <div style={styles.saveBar}>
        <button onClick={save} style={styles.primaryBtn} disabled={saving}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
        {savedAt && <span style={styles.statLabel}>Saved at {savedAt} — live on the site now.</span>}
        {error && <span style={styles.errorText}>{error}</span>}
      </div>

      <Section title="Photos & door style">
        <p style={styles.statLabel}>
          The opening "scratch the door" screen doesn&apos;t need a photo — pick one of these elegant designs and it fills in
          your names and initials automatically, in whichever theme color you choose above. Prefer your own photo? Choose
          &quot;My own photo&quot; and upload it below.
        </p>
        <div style={styles.doorStyleGrid}>
          {DOOR_STYLES.map((d) => (
            <button
              key={d.value}
              type="button"
              onClick={() => set('doorStyle', d.value)}
              style={{
                ...styles.doorStyleCard,
                ...(cfg.doorStyle === d.value ? styles.doorStyleCardActive : {}),
              }}
            >
              <span style={styles.doorStyleIcon}>{DOOR_STYLE_ICONS[d.value]}</span>
              <span style={styles.doorStyleLabel}>{d.label}</span>
              <span style={styles.doorStyleDesc}>{d.desc}</span>
            </button>
          ))}
        </div>

        {uploadError && <p style={styles.errorText}>{uploadError}</p>}
        <Row>
          {cfg.doorStyle === 'photo' && (
            <PhotoUpload
              label="Door photo (opening screen)"
              value={cfg.doorPhoto}
              uploading={uploading === 'doorPhoto'}
              onPick={(f) => uploadPhoto(f, 'doorPhoto')}
            />
          )}
          <PhotoUpload
            label="Couple photo (revealed by the scratch)"
            value={cfg.heroPhoto}
            uploading={uploading === 'heroPhoto'}
            onPick={(f) => uploadPhoto(f, 'heroPhoto')}
          />
        </Row>
      </Section>

      <Section title="The couple">
        <Row>
          <Field label="Partner 1 name"><input style={styles.input} value={cfg.partner1} onChange={(e) => set('partner1', e.target.value)} /></Field>
          <Field label="Partner 2 name"><input style={styles.input} value={cfg.partner2} onChange={(e) => set('partner2', e.target.value)} /></Field>
        </Row>
        <Field label="Families line"><input style={styles.input} value={cfg.familiesLine} onChange={(e) => set('familiesLine', e.target.value)} /></Field>
        <Field label="Invite line"><input style={styles.input} value={cfg.inviteLine} onChange={(e) => set('inviteLine', e.target.value)} /></Field>
        <Row>
          <Field label="Ceremony start (date &amp; time)">
            <input type="datetime-local" style={styles.input} value={toLocalInput(cfg.date)} onChange={(e) => set('date', fromLocalInput(e.target.value))} />
          </Field>
          <Field label="Event ends (for Add to calendar)">
            <input type="datetime-local" style={styles.input} value={toLocalInput(cfg.dateEnd)} onChange={(e) => set('dateEnd', fromLocalInput(e.target.value))} />
          </Field>
        </Row>
        <Row>
          <Field label="City / Province (shown on cover)"><input style={styles.input} value={cfg.locationShort} onChange={(e) => set('locationShort', e.target.value)} /></Field>
          <Field label="Hashtag (optional)"><input style={styles.input} value={cfg.hashtag} onChange={(e) => set('hashtag', e.target.value)} placeholder="#JhauAndSheila" /></Field>
        </Row>
        <Field label="Theme">
          <select style={styles.input} value={cfg.theme} onChange={(e) => set('theme', e.target.value)}>
            {THEMES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </Field>
      </Section>

      <Section title="Welcome message">
        <Field label="Title"><input style={styles.input} value={cfg.welcomeTitle} onChange={(e) => set('welcomeTitle', e.target.value)} /></Field>
        <Field label="Message (one paragraph per line)">
          <textarea
            style={{ ...styles.input, minHeight: 90 }}
            value={cfg.welcomeMessage.join('\n')}
            onChange={(e) => set('welcomeMessage', e.target.value.split('\n'))}
          />
        </Field>
      </Section>

      <Section title="Schedule">
        <Row>
          <Field label="Section title"><input style={styles.input} value={cfg.scheduleTitle} onChange={(e) => set('scheduleTitle', e.target.value)} /></Field>
          <Field label="Subtitle"><input style={styles.input} value={cfg.scheduleLede} onChange={(e) => set('scheduleLede', e.target.value)} /></Field>
        </Row>
        {cfg.schedule.map((item, i) => (
          <RepeatRow key={i} onRemove={() => set('schedule', cfg.schedule.filter((_, j) => j !== i))}>
            <input style={{ ...styles.input, maxWidth: 110 }} placeholder="2:00 PM" value={item.time} onChange={(e) => set('schedule', patch(cfg.schedule, i, { ...item, time: e.target.value }))} />
            <input style={styles.input} placeholder="Guests arrive" value={item.title} onChange={(e) => set('schedule', patch(cfg.schedule, i, { ...item, title: e.target.value }))} />
            <input style={styles.input} placeholder="Note (optional)" value={item.note} onChange={(e) => set('schedule', patch(cfg.schedule, i, { ...item, note: e.target.value }))} />
          </RepeatRow>
        ))}
        <AddButton onClick={() => set('schedule', [...cfg.schedule, { time: '', title: '', note: '' }])}>+ Add schedule item</AddButton>
      </Section>

      <Section title="Venues">
        <Field label="Section title"><input style={styles.input} value={cfg.venuesTitle} onChange={(e) => set('venuesTitle', e.target.value)} /></Field>
        <Field label="Subtitle"><input style={styles.input} value={cfg.venuesLede} onChange={(e) => set('venuesLede', e.target.value)} /></Field>
        <VenueBox label="Ceremony" venue={{ ...ceremony, label: 'Ceremony' }} onChange={(v) => setVenue(0, v)} />
        <VenueBox label="Reception" venue={{ ...reception, label: 'Reception' }} onChange={(v) => setVenue(1, v)} />
      </Section>

      <Section title="Attire">
        <Row>
          <Field label="Title"><input style={styles.input} value={cfg.attireTitle} onChange={(e) => set('attireTitle', e.target.value)} /></Field>
          <Field label="Subtitle"><input style={styles.input} value={cfg.attireLede} onChange={(e) => set('attireLede', e.target.value)} /></Field>
        </Row>
        <Field label="Description"><textarea style={{ ...styles.input, minHeight: 60 }} value={cfg.attireText} onChange={(e) => set('attireText', e.target.value)} /></Field>
        <Field label="Note (e.g. colors to avoid)"><input style={styles.input} value={cfg.attireNote} onChange={(e) => set('attireNote', e.target.value)} /></Field>
        <span style={styles.fieldLabel}>Color palette</span>
        {cfg.palette.map((c, i) => (
          <RepeatRow key={i} onRemove={() => set('palette', cfg.palette.filter((_, j) => j !== i))}>
            <input style={styles.input} placeholder="Color name" value={c.name} onChange={(e) => set('palette', patch(cfg.palette, i, { ...c, name: e.target.value }))} />
            <input type="color" style={{ ...styles.input, maxWidth: 60, padding: 4 }} value={/^#([0-9a-f]{6})$/i.test(c.hex) ? c.hex : '#cccccc'} onChange={(e) => set('palette', patch(cfg.palette, i, { ...c, hex: e.target.value }))} />
            <input style={{ ...styles.input, maxWidth: 110 }} placeholder="#2F4A3E" value={c.hex} onChange={(e) => set('palette', patch(cfg.palette, i, { ...c, hex: e.target.value }))} />
          </RepeatRow>
        ))}
        <AddButton onClick={() => set('palette', [...cfg.palette, { name: '', hex: '#2F4A3E' }])}>+ Add color</AddButton>
      </Section>

      <Section title="Frequently asked questions">
        <Row>
          <Field label="Section title"><input style={styles.input} value={cfg.faqTitle} onChange={(e) => set('faqTitle', e.target.value)} /></Field>
          <Field label="Subtitle"><input style={styles.input} value={cfg.faqLede} onChange={(e) => set('faqLede', e.target.value)} /></Field>
        </Row>
        {cfg.faq.map((item, i) => (
          <div key={i} style={styles.faqEditRow}>
            <input style={styles.input} placeholder="Question" value={item.q} onChange={(e) => set('faq', patch(cfg.faq, i, { ...item, q: e.target.value }))} />
            <textarea style={{ ...styles.input, minHeight: 50 }} placeholder="Answer" value={item.a} onChange={(e) => set('faq', patch(cfg.faq, i, { ...item, a: e.target.value }))} />
            <button style={styles.removeBtn} onClick={() => set('faq', cfg.faq.filter((_, j) => j !== i))}>Remove</button>
          </div>
        ))}
        <AddButton onClick={() => set('faq', [...cfg.faq, { q: '', a: '' }])}>+ Add question</AddButton>
      </Section>

      <Section title="Contact">
        <Row>
          <Field label="Name"><input style={styles.input} value={cfg.contact.name} onChange={(e) => set('contact', { ...cfg.contact, name: e.target.value })} /></Field>
          <Field label="Phone"><input style={styles.input} value={cfg.contact.phone} onChange={(e) => set('contact', { ...cfg.contact, phone: e.target.value })} /></Field>
          <Field label="Email"><input style={styles.input} value={cfg.contact.email} onChange={(e) => set('contact', { ...cfg.contact, email: e.target.value })} /></Field>
        </Row>
      </Section>

      <Section title="RSVP form">
        <label style={{ ...styles.fieldLabel, display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderRadius: 10, border: '1px solid ' + (cfg.rsvp.open === false ? '#C0504D' : '#4C7244'), background: cfg.rsvp.open === false ? '#FBECEC' : '#EEF5EA', fontSize: 15 }}>
          <input type="checkbox" style={{ width: 20, height: 20 }} checked={cfg.rsvp.open !== false} onChange={(e) => set('rsvp', { ...cfg.rsvp, open: e.target.checked })} />
          <span><b>{cfg.rsvp.open === false ? 'RSVP is CLOSED' : 'RSVP is OPEN'}</b> — {cfg.rsvp.open === false ? 'guests see "RSVP is now closed" and cannot reply.' : 'guests on the list can reply. Untick to stop replies.'} Remember to press Save.</span>
        </label>
        <Row>
          <Field label="Title"><input style={styles.input} value={cfg.rsvp.title} onChange={(e) => set('rsvp', { ...cfg.rsvp, title: e.target.value })} /></Field>
          <Field label="Reply deadline"><input type="date" style={styles.input} value={cfg.rsvp.deadline} onChange={(e) => set('rsvp', { ...cfg.rsvp, deadline: e.target.value })} /></Field>
          <Field label="Max guests per reply"><input type="number" min={1} style={styles.input} value={cfg.rsvp.maxGuests} onChange={(e) => set('rsvp', { ...cfg.rsvp, maxGuests: Number(e.target.value) || 1 })} /></Field>
        </Row>
        <Field label="Message"><input style={styles.input} value={cfg.rsvp.lede} onChange={(e) => set('rsvp', { ...cfg.rsvp, lede: e.target.value })} /></Field>
        <Field label="Meal choices (comma-separated, leave blank to hide)">
          <input style={styles.input} value={cfg.rsvp.mealOptions.join(', ')} onChange={(e) => set('rsvp', { ...cfg.rsvp, mealOptions: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} placeholder="Beef, Fish, Vegetarian" />
        </Field>
        <label style={{ ...styles.fieldLabel, display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={cfg.rsvp.askSongRequest} onChange={(e) => set('rsvp', { ...cfg.rsvp, askSongRequest: e.target.checked })} />
          Ask guests for a song request
        </label>
      </Section>

      <Section title="Guest list (for the Ninong / Ninang wording + table assignment)">
        <p style={styles.statLabel}>
          Add every guest whose invitation should mention a role (Ninong, Ninang, sponsor, entourage). Anyone not listed still gets the normal RSVP question.
          Table is optional — fill it in and, once that guest confirms "Yes", they'll see their table number on the thank-you screen.
        </p>
        {cfg.guestList.map((g, i) => (
          <RepeatRow key={i} onRemove={() => set('guestList', cfg.guestList.filter((_, j) => j !== i))}>
            <input style={styles.input} placeholder="Full name" value={g.name} onChange={(e) => set('guestList', patch(cfg.guestList, i, { ...g, name: e.target.value }))} />
            <select style={styles.input} value={g.role} onChange={(e) => set('guestList', patch(cfg.guestList, i, { ...g, role: e.target.value }))}>
              {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
            <input style={{ ...styles.input, maxWidth: 100 }} placeholder="Table (optional)" value={g.table || ''} onChange={(e) => set('guestList', patch(cfg.guestList, i, { ...g, table: e.target.value }))} />
          </RepeatRow>
        ))}
        <AddButton onClick={() => set('guestList', [...cfg.guestList, { name: '', role: 'guest', table: '' }])}>+ Add guest</AddButton>

        <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid #e6dfd0' }}>
          <p style={styles.statLabel}>
            <strong>Excel:</strong> make the guest list once in Excel (Name, Role, Table) and upload it here instead of typing each guest.
            The downloaded workbook also counts Yes / No / Pending for you with formulas.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', margin: '10px 0' }}>
            <button type="button" style={styles.secondaryBtn} onClick={downloadGuestWorkbook} disabled={guestBusy}>
              Download guest workbook (.xlsx)
            </button>
            <label htmlFor="guest-import" style={styles.secondaryBtn}>
              {guestBusy ? 'Working…' : 'Import from Excel'}
            </label>
            <input
              id="guest-import"
              type="file"
              accept=".xlsx,.xls,.csv"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) importGuestExcel(f);
              }}
            />
          </div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
            <input type="checkbox" checked={replaceOnImport} onChange={(e) => setReplaceOnImport(e.target.checked)} />
            Replace the whole list when importing (otherwise names are added / updated)
          </label>
          {guestMsg && <p style={{ ...styles.statLabel, marginTop: 10 }}>{guestMsg}</p>}
        </div>
      </Section>

      <Section title="Photo gallery & background music">
        <p style={styles.statLabel}>
          Optional extras for the "The Reception" chapter — leave the gallery empty or the music blank to hide either one.
        </p>
        <Field label="Gallery section title"><input style={styles.input} value={cfg.galleryTitle} onChange={(e) => set('galleryTitle', e.target.value)} /></Field>
        {cfg.photos.map((p, i) => (
          <div key={i} style={styles.galleryCard}>
            <div style={styles.galleryRow}>
              {p.src ? (
                <img src={p.src} alt={p.alt} style={styles.galleryThumb} />
              ) : (
                <div style={styles.galleryThumbPlaceholder}>No photo</div>
              )}
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                <label htmlFor={`gallery-${i}`} style={styles.secondaryBtn}>
                  {uploading === `gallery-${i}` ? 'Uploading…' : p.src ? 'Change photo' : 'Upload photo'}
                </label>
                <input
                  id={`gallery-${i}`}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  disabled={uploading === `gallery-${i}`}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadGalleryPhoto(f, i);
                    e.target.value = '';
                  }}
                />
                <input
                  style={{ ...styles.input, textAlign: 'center' }}
                  placeholder="Caption (optional)"
                  value={p.alt}
                  onChange={(e) => set('photos', patch(cfg.photos, i, { ...p, alt: e.target.value }))}
                />
              </div>
            </div>
            <button type="button" style={styles.removeBtn} onClick={() => set('photos', cfg.photos.filter((_, j) => j !== i))}>Remove photo</button>
          </div>
        ))}
        <div style={{ textAlign: 'center' }}>
          <AddButton onClick={() => set('photos', [...cfg.photos, { src: '', alt: '' }])}>+ Add gallery photo</AddButton>
        </div>

        <div style={{ marginTop: 20 }}>
          <span style={styles.fieldLabel}>Background music (optional, tap to turn on — never plays automatically)</span>
          <div style={styles.photoBox}>
            {cfg.bgMusic ? (
              <audio controls src={cfg.bgMusic} style={{ width: '100%', maxWidth: 320 }} />
            ) : (
              <div style={styles.photoPlaceholder}>No music file yet</div>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <label htmlFor="bgmusic-upload" style={styles.secondaryBtn}>
                {uploading === 'bgmusic' ? 'Uploading…' : cfg.bgMusic ? 'Change music' : 'Upload music (mp3)'}
              </label>
              {cfg.bgMusic && (
                <button type="button" style={styles.removeBtn} onClick={() => set('bgMusic', '')}>Remove</button>
              )}
            </div>
            <input
              id="bgmusic-upload"
              type="file"
              accept="audio/*"
              style={{ display: 'none' }}
              disabled={uploading === 'bgmusic'}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadBgMusic(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      </Section>

      <div style={styles.saveBar}>
        <button onClick={save} style={styles.primaryBtn} disabled={saving}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
        {savedAt && <span style={styles.statLabel}>Saved at {savedAt} — live on the site now.</span>}
      </div>
    </div>
  );
}

function PhotoUpload({
  label,
  value,
  uploading,
  onPick,
}: {
  label: string;
  value: string;
  uploading: boolean;
  onPick: (file: File) => void;
}) {
  const inputId = 'photo-' + label.replace(/\W+/g, '-');
  return (
    <div style={{ flex: '1 1 220px', textAlign: 'center' }}>
      <span style={styles.fieldLabel}>{label}</span>
      <div style={styles.photoBox}>
        {value ? (
          <img src={value} alt={label} style={styles.photoPreview} />
        ) : (
          <div style={styles.photoPlaceholder}>No photo yet</div>
        )}
        <label htmlFor={inputId} style={styles.secondaryBtn}>
          {uploading ? 'Uploading…' : value ? 'Change photo' : 'Upload photo'}
        </label>
        <input
          id={inputId}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          disabled={uploading}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onPick(f);
            e.target.value = '';
          }}
        />
      </div>
    </div>
  );
}

function VenueBox({ label, venue, onChange }: { label: string; venue: Venue; onChange: (v: Venue) => void }) {
  return (
    <div style={styles.venueBox}>
      <b>{label}</b>
      <Row>
        <Field label="Name"><input style={styles.input} value={venue.name} onChange={(e) => onChange({ ...venue, name: e.target.value })} /></Field>
        <Field label="Time"><input style={styles.input} value={venue.time} onChange={(e) => onChange({ ...venue, time: e.target.value })} /></Field>
      </Row>
      <Field label="Full address"><input style={styles.input} value={venue.address} onChange={(e) => onChange({ ...venue, address: e.target.value })} /></Field>
      <Field label="Google Maps link (optional)"><input style={styles.input} value={venue.mapUrl} onChange={(e) => onChange({ ...venue, mapUrl: e.target.value })} /></Field>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={styles.section}>
      <h2 style={styles.sectionTitle}>{title}</h2>
      {children}
    </div>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <div style={styles.row}>{children}</div>;
}

function RepeatRow({ children, onRemove }: { children: React.ReactNode; onRemove: () => void }) {
  return (
    <div style={styles.repeatRow}>
      {children}
      <button style={styles.removeBtn} onClick={onRemove}>Remove</button>
    </div>
  );
}

function AddButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return <button style={styles.addBtn} onClick={onClick}>{children}</button>;
}

function patch<T>(arr: T[], i: number, value: T): T[] {
  const next = [...arr];
  next[i] = value;
  return next;
}

function toLocalInput(iso: string) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(local: string) {
  if (!local) return '';
  // Treat the picked time as Philippine time (+08:00), matching the site.
  return local + ':00+08:00';
}

/* ------------------------------- styles -------------------------------- */

const styles: Record<string, React.CSSProperties> = {
  lockScreen: { minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f6f1e7', fontFamily: 'Georgia, serif', padding: 24 },
  lockBox: { background: '#fff', padding: '40px 36px', borderRadius: 12, boxShadow: '0 8px 30px rgba(0,0,0,.08)', width: '100%', maxWidth: 360, textAlign: 'center' },
  lockTitle: { margin: '0 0 8px', fontSize: 22, color: '#2d2722' },
  lockSub: { margin: '0 0 20px', fontSize: 14, color: '#6b6258' },
  input: { width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1px solid #ddd3c2', fontSize: 14, fontFamily: 'inherit', marginBottom: 0 },
  page: { minHeight: '100vh', background: '#faf7f0', fontFamily: 'Georgia, serif', padding: '32px 20px 100px' },
  wrap: { maxWidth: 900, margin: '0 auto' },
  back: { display: 'inline-block', marginBottom: 20, color: '#8a7a5c', textDecoration: 'none', fontSize: 14 },
  header: { marginBottom: 20 },
  eyebrow: { margin: 0, fontSize: 13, letterSpacing: '.04em', color: '#a88f5f' },
  h1: { margin: '4px 0 0', fontSize: 32, color: '#2d2722' },
  tabs: { display: 'flex', gap: 8, marginBottom: 24, borderBottom: '1px solid #ede4d2' },
  tab: { background: 'none', border: 'none', borderBottom: '2px solid transparent', padding: '10px 4px', marginRight: 20, fontSize: 15, color: '#8a7a5c', cursor: 'pointer', fontFamily: 'inherit' },
  tabActive: { background: 'none', border: 'none', borderBottom: '2px solid #2d2722', padding: '10px 4px', marginRight: 20, fontSize: 15, color: '#2d2722', cursor: 'pointer', fontFamily: 'inherit' },
  headerActions: { display: 'flex', gap: 10, marginBottom: 20 },
  primaryBtn: { background: '#2d2722', color: '#f6f1e7', border: 'none', borderRadius: 8, padding: '12px 20px', fontSize: 14, cursor: 'pointer' },
  secondaryBtn: { background: '#fff', color: '#2d2722', border: '1px solid #ddd3c2', borderRadius: 8, padding: '12px 20px', fontSize: 14, cursor: 'pointer', textAlign: 'center' },
  statsRow: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 14, marginBottom: 26 },
  statCard: { background: '#fff', border: '1px solid #ede4d2', borderRadius: 10, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 4 },
  statNum: { fontSize: 28, color: '#2d2722' },
  statLabel: { fontSize: 13, color: '#8a7a5c' },
  errorText: { color: '#a23b3b', fontSize: 14 },
  tableWrap: { background: '#fff', border: '1px solid #ede4d2', borderRadius: 10, overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 14 },
  th: { textAlign: 'left', padding: '12px 14px', borderBottom: '1px solid #ede4d2', color: '#8a7a5c', fontWeight: 'normal', whiteSpace: 'nowrap' },
  td: { padding: '12px 14px', borderBottom: '1px solid #f2ebdd', color: '#2d2722', verticalAlign: 'top' },
  emptyCell: { padding: '28px 14px', textAlign: 'center', color: '#a89a82' },
  saveBar: { display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24, flexWrap: 'wrap' },
  section: { background: '#fff', border: '1px solid #ede4d2', borderRadius: 10, padding: '20px 22px', marginBottom: 18 },
  sectionTitle: { margin: '0 0 16px', fontSize: 18, color: '#2d2722' },
  row: { display: 'flex', gap: 14, marginBottom: 14, flexWrap: 'wrap' },
  field: { flex: '1 1 160px', display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 },
  fieldLabel: { fontSize: 12, color: '#8a7a5c' },
  repeatRow: { display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10 },
  faqEditRow: { display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16, paddingBottom: 16, borderBottom: '1px solid #f2ebdd' },
  removeBtn: { background: 'none', border: '1px solid #e2cfcf', color: '#a23b3b', borderRadius: 6, padding: '8px 12px', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' },
  addBtn: { background: 'none', border: '1px dashed #c9b893', color: '#8a7a5c', borderRadius: 6, padding: '8px 14px', fontSize: 13, cursor: 'pointer', marginTop: 4 },
  venueBox: { background: '#faf7f0', border: '1px solid #f2ebdd', borderRadius: 8, padding: 16, marginBottom: 14 },
  photoBox: { display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center', textAlign: 'center', marginTop: 6 },
  photoPreview: { width: '100%', maxWidth: 240, aspectRatio: '4/3', objectFit: 'cover', borderRadius: 8, border: '1px solid #ede4d2' },
  photoPlaceholder: { width: '100%', maxWidth: 240, aspectRatio: '4/3', borderRadius: 8, border: '1px dashed #ddd3c2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#a89a82', fontSize: 13 },
  doorStyleGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12, margin: '10px 0 18px' },
  doorStyleCard: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, textAlign: 'center',
    background: '#faf7f0', border: '1.5px solid #ede4d2', borderRadius: 10, padding: '14px 10px',
    cursor: 'pointer', fontFamily: 'inherit',
  },
  doorStyleCardActive: { borderColor: '#B4913F', background: '#fbf3df', boxShadow: '0 0 0 1px #B4913F' },
  doorStyleIcon: { display: 'block', lineHeight: 0 },
  doorStyleLabel: { fontSize: 13.5, fontWeight: 600, color: '#3a3226' },
  doorStyleDesc: { fontSize: 11.5, color: '#8a7a5c', lineHeight: 1.4 },
  galleryCard: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, background: '#faf7f0', border: '1px solid #f2ebdd', borderRadius: 10, padding: 16, marginBottom: 14 },
  galleryRow: { display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center', width: '100%' },
  galleryThumb: { width: 140, height: 140, objectFit: 'cover', borderRadius: 8, border: '1px solid #ede4d2', flexShrink: 0 },
  galleryThumbPlaceholder: { width: 140, height: 140, borderRadius: 8, border: '1px dashed #ddd3c2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#a89a82', fontSize: 11, textAlign: 'center', flexShrink: 0 },
};
