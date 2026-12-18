// PM-SETU · V2 story: the machine-use screen on the lab wall. Each machine carries a small clamp-on sensor (current and
// vibration); the screen is the plain kind a workshop actually runs on a wall TV: today's run hours per machine against
// the shift, what is running right now, and the week. No holograms, no glow: flat panels, a little type, real numbers.
// drawDashboard(g, W, H, t) draws one frame at time t (seconds since it came on); the bars fill in over the first seconds.
// The numbers are illustrative (a training workshop's ordinary day), not data from any real institute.
const DEV = "'Noto Sans Devanagari','Kohinoor Devanagari','Mukta',system-ui,sans-serif", LAT = 'Inter,system-ui,sans-serif';
export const MACHINES = [
  // hi, en, today's run hours, status ('run' | 'idle' | 'off'), the week's hours Mon..Sat
  ['सीएनसी लेथ 1', 'CNC lathe 1', 6.4, 'run', [5.8, 6.1, 6.6, 5.9, 6.3, 6.4]],
  ['सीएनसी लेथ 2', 'CNC lathe 2', 5.1, 'run', [4.9, 5.4, 5.0, 5.6, 5.2, 5.1]],
  ['वीएमसी', 'Vertical machining centre', 4.2, 'idle', [3.6, 4.4, 4.1, 3.9, 4.6, 4.2]],
  ['रोबोट सेल', 'Robot cell', 3.6, 'run', [2.2, 2.8, 3.1, 3.4, 3.3, 3.6]],
  ['वेल्डिंग बूथ', 'Welding booth', 2.9, 'idle', [3.1, 2.7, 3.3, 2.6, 3.0, 2.9]],
  ['खराद (पुरानी)', 'Manual lathe', 1.2, 'off', [1.5, 1.1, 1.4, 1.0, 1.3, 1.2]],
];
const SHIFT = 8;
const COL = { bg: '#1b1f22', panel: '#23292d', line: '#323a40', ink: '#e8e6e1', dim: '#9aa3a8', run: '#4caf6a', idle: '#d9a43a', off: '#6b7378', bar: '#5f8fb0', barBg: '#2c3439' };
const ez = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

export function drawDashboard(g, W, H, t = 10, o = {}) {
  const u = W / 1920;   // laid out at 1920 x 1080
  const T = (s, x, y, px, col, f = DEV, w = 600, a = 'left') => { g.font = `${w} ${px * u}px ${f}`; g.fillStyle = col; g.textAlign = a; g.textBaseline = 'alphabetic'; g.fillText(s, x * u, y * u); };
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x * u, y * u, w * u, h * u); };
  g.save(); g.fillStyle = COL.bg; g.fillRect(0, 0, W, H);
  // header: the workshop, the shift, the time
  T('मशीन उपयोग · आज', 64, 104, 52, COL.ink); T('MACHINE USE · TODAY', 64, 146, 22, COL.dim, LAT, 600);
  T(o.title || 'हब आईटीआई · सीएनसी वर्कशॉप', 1856, 98, 30, COL.ink, DEV, 600, 'right'); T('Shift 09:00 – 17:00', 1856, 140, 22, COL.dim, LAT, 500, 'right');
  const mins = 14 * 60 + 32 + Math.floor(t / 4), clock = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  T(clock, 1856, 186, 26, COL.ink, LAT, 600, 'right');
  R(64, 206, 1792, 2, COL.line);
  // column heads
  T('मशीन / Machine', 64, 262, 22, COL.dim, DEV, 600); T('अभी / Now', 640, 262, 22, COL.dim, DEV, 600);
  T(`आज चली / Run today (of ${SHIFT} h)`, 860, 262, 22, COL.dim, DEV, 600); T('इस हफ़्ते / This week', 1560, 262, 22, COL.dim, DEV, 600);
  let total = 0;
  MACHINES.forEach(([hi, en, hrs, st, wk], i) => {
    const y = 300 + i * 112, k = ez((t - .4 - i * .18) / 1.4), h = hrs * k; total += h;
    R(64, y, 1792, 96, i % 2 ? COL.bg : COL.panel);
    T(hi, 92, y + 46, 32, COL.ink); T(en, 92, y + 78, 19, COL.dim, LAT, 500);
    // status: a dot and a word; a running machine's dot breathes the way a sensor's LED blinks
    const pulse = st === 'run' ? .65 + .35 * Math.sin(t * 3 + i) : 1;
    g.globalAlpha = pulse; g.beginPath(); g.arc(660 * u, (y + 47) * u, 11 * u, 0, Math.PI * 2); g.fillStyle = COL[st]; g.fill(); g.globalAlpha = 1;
    T({ run: 'चालू', idle: 'रुकी', off: 'बंद' }[st], 684, y + 46, 26, COL.ink); T({ run: 'Running', idle: 'Idle', off: 'Off' }[st], 684, y + 76, 18, COL.dim, LAT, 500);
    // today's hours against the shift
    R(860, y + 30, 560, 36, COL.barBg); R(860, y + 30, 560 * h / SHIFT, 36, st === 'off' ? COL.off : COL.bar);
    T(`${h.toFixed(1)} h`, 1440, y + 58, 28, COL.ink, LAT, 600); T(`${Math.round(100 * h / SHIFT)}%`, 1440, y + 84, 18, COL.dim, LAT, 500);
    // the week: six small columns
    wk.forEach((w, d) => { const bh = 56 * w / SHIFT * ez((t - 1 - i * .1 - d * .05) / .8); R(1560 + d * 46, y + 78 - bh, 30, bh, d === 5 ? COL.bar : '#46545c'); });
  });
  // footer: the workshop's day in one line, and where the numbers come from
  R(64, 984, 1792, 2, COL.line);
  T(`कुल चली: ${total.toFixed(1)} घंटे · ${MACHINES.length} मशीनें`, 64, 1040, 28, COL.ink);
  T('Clamp-on sensors on each machine (current and vibration), updated every minute', 1856, 1040, 20, COL.dim, LAT, 500, 'right');
  g.restore();
}
