'use strict';
// My Money: everything stays in this browser's storage on the phone. Nothing is sent anywhere.

const KEY = 'mymoney.v1';
const PIN_KEY = 'mymoney.pin';
const HIDE_KEY = 'mymoney.hide';
const MAX = 999999999999;

const PLACES = [
  { id: 'bank', name: 'Bank', sub: 'Savings account', hint: 'Which account',
    icon: '<path d="M4 10 14 4l10 6z"/><path d="M7 13v7M14 13v7M21 13v7M4 24h20"/>' },
  { id: 'fd', name: 'Fixed deposit', sub: 'FD', hint: 'Which deposit', added: true,
    icon: '<rect x="6" y="12" width="16" height="12" rx="3"/><path d="M9.5 12V9a4.5 4.5 0 0 1 9 0v3M14 17v2"/>' },
  { id: 'mf', name: 'Mutual funds', sub: 'One-time investment', hint: 'Which fund',
    icon: '<path d="m4 21 7-7 4 4 9-10M17 8h7v7"/>' },
  { id: 'sip', name: 'SIP', sub: 'Monthly investing', hint: 'Which SIP',
    icon: '<path d="M22 19a9.5 9.5 0 1 1 0-10M24 4v6h-6"/>' },
  { id: 'bonds', name: 'Bonds', sub: 'Fixed returns', hint: 'Which bond',
    icon: '<rect x="6" y="4" width="16" height="20" rx="3"/><path d="M10 10h8M10 14h8M10 18h8"/>' },
  { id: 'shares', name: 'Shares', sub: 'Invested for me', hint: 'Which share',
    icon: '<path d="M6 23v-7M14 23V11M22 23V5"/>' },
];

const $ = (id) => document.getElementById(id);
const rupees = (n) => (hide ? '₹ ••••' : '₹' + n.toLocaleString('en-IN'));
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const day = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const sum = (list) => list.reduce((a, e) => a + e.amount, 0);
const grandTotal = (d) => PLACES.reduce((a, p) => a + sum(d.places[p.id]), 0);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function emptyData() {
  return { places: Object.fromEntries(PLACES.map((p) => [p.id, []])), touched: {}, history: {}, goals: [], lastBackup: null };
}

// Accepts stored data or a backup file; returns null if it isn't one.
function clean(raw) {
  if (!raw || typeof raw !== 'object' || raw.app !== 'my-money' || raw.v !== 1 || !raw.places || typeof raw.places !== 'object') return null;
  const out = emptyData();
  for (const p of PLACES) {
    // Places added after the first release are missing from older data and backups.
    const list = p.added && raw.places[p.id] === undefined ? [] : raw.places[p.id];
    if (!Array.isArray(list)) return null;
    for (const e of list) {
      if (!e || !Number.isInteger(e.amount) || e.amount < 0 || e.amount > MAX) return null;
      out.places[p.id].push({
        id: typeof e.id === 'string' ? e.id : newId(),
        name: typeof e.name === 'string' ? e.name.slice(0, 40) : '',
        amount: e.amount,
        updated: typeof e.updated === 'string' && !isNaN(Date.parse(e.updated)) ? e.updated : new Date().toISOString(),
      });
    }
  }
  const whole = (n) => Number.isInteger(n) && n >= 0 && n <= MAX;
  for (const g of Array.isArray(raw.goals) ? raw.goals : []) {
    if (!g || !whole(g.target) || !g.target || !whole(g.saved)) return null;
    out.goals.push({
      id: typeof g.id === 'string' ? g.id : newId(),
      name: typeof g.name === 'string' ? g.name.slice(0, 40) : '',
      target: g.target,
      saved: g.saved,
    });
  }
  const touched = raw.touched || {};
  for (const p of PLACES) {
    if (typeof touched[p.id] === 'string' && !isNaN(Date.parse(touched[p.id]))) out.touched[p.id] = touched[p.id];
  }
  for (const [month, total] of Object.entries(raw.history || {})) {
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month) && Number.isSafeInteger(total) && total >= 0) out.history[month] = total;
  }
  if (typeof raw.lastBackup === 'string' && !isNaN(Date.parse(raw.lastBackup))) out.lastBackup = raw.lastBackup;
  return out;
}

const pack = (d) => ({ app: 'my-money', v: 1, saved: new Date().toISOString(), lastBackup: d.lastBackup, places: d.places, touched: d.touched, history: d.history, goals: d.goals });

let data = emptyData();
let hide = false;
let locked = true; // nothing with an amount in it is drawn while this is true
let unreadable = false; // true: stored numbers exist but can't be read, so never write over them

function load() {
  unreadable = false;
  try {
    const text = localStorage.getItem(KEY);
    if (text === null) { data = emptyData(); return; }
    const read = clean(JSON.parse(text));
    if (!read) throw new Error('unreadable');
    data = read;
  } catch {
    unreadable = true;
    data = emptyData();
  }
}

function problem(message) {
  $('problem').textContent = message;
  $('problem').hidden = !message;
}

// Writes first and only then changes what's on screen.
function commit(next, { replacing = false } = {}) {
  if (unreadable && !replacing) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify(pack(next)));
  } catch {
    problem('This phone did not let the app save. Your last change was not kept.');
    return false;
  }
  data = next;
  unreadable = false;
  problem('');
  return true;
}

const copy = () => JSON.parse(JSON.stringify(data));

function chip(p) {
  const span = document.createElement('span');
  span.className = 'chip ' + p.id;
  span.innerHTML = `<svg viewBox="0 0 28 28" aria-hidden="true">${p.icon}</svg>`;
  return span;
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function setFigure(node, base, n) {
  const text = rupees(n);
  node.textContent = text;
  node.className = base + (text.length > 16 ? ' longer' : text.length > 12 ? ' long' : '');
}

function renderHome() {
  setFigure($('total'), 'figure', grandTotal(data));
  const bar = $('bar');
  bar.replaceChildren();
  const used = PLACES.filter((p) => sum(data.places[p.id]) > 0);
  for (const p of used) {
    const part = el('i', p.id);
    part.style.flexGrow = String(sum(data.places[p.id]) / grandTotal(data));
    bar.append(part);
  }
  if (!used.length) bar.append(el('i', 'track'));
  $('count').textContent = used.length === 0 ? 'Tap a card below to add an amount'
    : used.length === 1 ? 'In 1 place' : `In ${used.length} places`;

  renderGoals();
  renderLine();
  backupWhen();

  $('places').replaceChildren(...PLACES.map((p) => {
    const button = el('button', 'place');
    button.type = 'button';
    button.dataset.place = p.id;
    const text = el('span', 'text');
    text.append(el('b', '', p.name), el('small', '', p.sub));
    if (data.touched[p.id]) text.append(el('small', 'when', 'Updated ' + day(data.touched[p.id])));
    button.append(chip(p), text, el('span', 'amt', rupees(sum(data.places[p.id]))));
    button.addEventListener('click', () => go(p.id));
    const li = el('li');
    li.append(button);
    return li;
  }));
}

// One point a month: the total as it stood at the end of that month, up to 12 months.
function monthly() {
  const now = monthKey(new Date());
  const seen = Object.keys(data.history).filter((m) => m < now).sort();
  if (!seen.length) return grandTotal(data) > 0 || data.history[now] !== undefined ? [[now, grandTotal(data)]] : [];
  const points = [];
  let [year, month] = seen[0].split('-').map(Number);
  let value = 0;
  for (;;) {
    const key = monthKey(new Date(year, month - 1, 1));
    if (key >= now) break;
    if (data.history[key] !== undefined) value = data.history[key];
    points.push([key, value]);
    month += 1;
    if (month > 12) { month = 1; year += 1; }
  }
  points.push([now, grandTotal(data)]);
  return points.slice(-12);
}

function renderGoals() {
  $('goals').replaceChildren(...data.goals.map((goal) => {
    const { name, target, saved } = goal;
    const share = Math.min(1, saved / target);
    const button = el('button', 'goal');
    button.type = 'button';
    const top = el('span', 'goal-top');
    top.append(el('b', '', name), el('span', '', Math.floor(share * 100) + '%'));
    const track = el('span', 'track');
    const done = el('span', 'done');
    done.style.width = share * 100 + '%';
    const cat = el('img');
    cat.src = 'walk.svg';
    cat.alt = '';
    // The cat (44px wide) stands where the bar has got to, without leaving the card.
    cat.style.left = `calc(${share * 100}% - ${share * 44}px)`;
    track.append(done, cat);
    const note = saved >= target ? `You reached ${rupees(target)}.` : `${rupees(saved)} saved of ${rupees(target)}`;
    button.append(top, track, el('span', 'goal-note', note));
    button.addEventListener('click', () => openGoal(goal));
    const li = el('li');
    li.append(button);
    return li;
  }));
  $('goal-add').disabled = unreadable;
}

const monthName = (key) => new Date(key + '-01T12:00:00').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

function renderLine() {
  const points = monthly();
  const svg = $('line');
  const shape = (name, attrs) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  };
  svg.replaceChildren();
  if (!points.length) {
    $('m-first').textContent = 'Your line starts with your first amount.';
    $('m-last').textContent = '';
    return;
  }
  const values = points.map((p) => p[1]);
  const low = Math.min(...values);
  const spread = Math.max(...values) - low;
  const xy = values.map((v, i) => [
    values.length === 1 ? 150 : (i / (values.length - 1)) * 300,
    spread ? 44 - ((v - low) / spread) * 40 : 24,
  ]);
  if (xy.length > 1) svg.append(shape('polyline', { points: xy.map((p) => p.join(',')).join(' ') }));
  const end = xy[xy.length - 1];
  svg.append(shape('path', { d: `M${end[0]} ${end[1]}h0.01` }));
  $('m-first').textContent = points.length === 1 ? monthName(points[0][0]) + ': the line grows each month.' : monthName(points[0][0]);
  $('m-last').textContent = points.length === 1 ? '' : monthName(points[points.length - 1][0]);
}

function renderDetail(p) {
  $('d-icon').className = 'chip ' + p.id;
  $('d-icon').innerHTML = `<svg viewBox="0 0 28 28" aria-hidden="true">${p.icon}</svg>`;
  $('d-name').textContent = p.name;
  $('d-sub').textContent = p.sub;
  const list = data.places[p.id];
  setFigure($('d-total'), 'place-total', sum(list));
  $('d-empty').hidden = list.length > 0;
  $('d-list').replaceChildren(...list.map((e) => {
    const button = el('button', 'entry');
    button.type = 'button';
    const text = el('span', 'text');
    text.append(el('b', '', e.name || p.name), el('small', '', 'Updated ' + day(e.updated)));
    button.append(text, el('span', 'amt', rupees(e.amount)));
    button.addEventListener('click', () => openEdit(p, e));
    const li = el('li');
    li.append(button);
    return li;
  }));
}

// Pages: home, or one place at #<id>.
const current = () => PLACES.find((p) => '#' + p.id === location.hash);
let cameFromHome = false;

function render() {
  drawEyes();
  if (locked) return;
  const p = current();
  $('home').hidden = !!p;
  $('detail').hidden = !p;
  if (p) renderDetail(p); else renderHome();
  if (unreadable) problem('The saved numbers on this phone could not be read, so nothing will be written over them. Restore a backup to carry on.');
  $('add').disabled = unreadable;
}

function go(id) {
  cameFromHome = true;
  location.hash = id;
}

$('back').addEventListener('click', () => {
  if (cameFromHome) history.back();
  else { history.replaceState(null, '', location.pathname); render(); }
});
addEventListener('hashchange', () => {
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  render();
  scrollTo(0, 0);
});
addEventListener('storage', (e) => {
  if (e.key === PIN_KEY || e.key === null) lock();
  else if (e.key === KEY && !locked) { load(); render(); }
});

function record(next, placeId) {
  next.touched[placeId] = new Date().toISOString();
  next.history[monthKey(new Date())] = grandTotal(next);
}

// Add or change one amount.
let editing = null; // { place, entry }
let deleteArmed = false;

const digitsOf = (text) => text.split('.')[0].replace(/\D/g, '').slice(0, 12);

function openEdit(place, entry) {
  editing = { place, entry };
  deleteArmed = false;
  $('edit-title').textContent = entry ? 'Change amount' : 'Add an amount';
  $('f-name').value = entry ? entry.name : '';
  $('f-name').placeholder = place.hint;
  const masked = !!entry && hide;
  $('f-amount').value = entry && !masked ? entry.amount.toLocaleString('en-IN') : '';
  $('f-amount').placeholder = masked ? '••••' : '0';
  $('amount-label').textContent = masked ? 'New amount (leave empty to keep it)' : 'Amount in rupees';
  $('edit-error').hidden = true;
  $('edit-delete').hidden = !entry;
  $('edit-delete').textContent = 'Delete';
  $('edit').showModal();
  $('f-amount').focus();
}

function groupAsTyped(e) {
  const input = e.target;
  if (input.value.includes('.')) return; // tidied on save, paise are dropped
  const digitsAfter = input.value.slice(input.selectionStart).replace(/\D/g, '').length;
  const digits = digitsOf(input.value);
  input.value = digits ? Number(digits).toLocaleString('en-IN') : '';
  let at = input.value.length;
  for (let seen = 0; at > 0 && seen < digitsAfter; at--) if (/\d/.test(input.value[at - 1])) seen++;
  input.setSelectionRange(at, at);
  $('edit-error').hidden = true;
  $('goal-error').hidden = true;
}
for (const id of ['f-amount', 'g-target', 'g-saved']) $(id).addEventListener('input', groupAsTyped);

// Savings goals. None come preset.
let goalEditing = null; // the goal being changed, or null for a new one
let goalDeleteArmed = false;

function openGoal(goal) {
  if (unreadable) return;
  goalEditing = goal;
  goalDeleteArmed = false;
  const masked = !!goal && hide;
  $('goal-title').textContent = goal ? 'Change goal' : 'New savings goal';
  $('g-name').value = goal ? goal.name : '';
  $('g-name').placeholder = 'Name your goal';
  for (const [field, label] of [['target', 'Target in rupees'], ['saved', 'Saved so far']]) {
    $('g-' + field).value = goal && !masked ? goal[field].toLocaleString('en-IN') : '';
    $('g-' + field).placeholder = masked ? '••••' : '0';
    $(`g-${field}-label`).textContent = masked ? label + ' (leave empty to keep it)' : label;
  }
  $('goal-error').hidden = true;
  $('goal-delete').hidden = !goal;
  $('goal-delete').textContent = 'Delete';
  $('goal-edit').showModal();
}
$('goal-add').addEventListener('click', () => openGoal(null));
$('goal-cancel').addEventListener('click', () => $('goal-edit').close());

function goalProblem(message) {
  $('goal-error').textContent = message;
  $('goal-error').hidden = false;
}

$('goal-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const keep = (field) => (hide && goalEditing ? String(goalEditing[field]) : '');
  const name = $('g-name').value.trim();
  const target = digitsOf($('g-target').value) || keep('target');
  const saved = digitsOf($('g-saved').value) || keep('saved') || '0';
  if (!name) { goalProblem('Give the goal a name.'); return; }
  if (!Number(target)) { goalProblem('Type a target above zero.'); return; }
  const next = copy();
  const goal = { id: goalEditing ? goalEditing.id : newId(), name, target: Number(target), saved: Number(saved) };
  const at = next.goals.findIndex((g) => g.id === goal.id);
  if (at >= 0) next.goals[at] = goal; else next.goals.push(goal);
  commit(next);
  $('goal-edit').close();
  render();
});

$('goal-delete').addEventListener('click', () => {
  if (!goalDeleteArmed) {
    goalDeleteArmed = true;
    $('goal-delete').textContent = 'Tap again to delete';
    return;
  }
  const next = copy();
  next.goals = next.goals.filter((g) => g.id !== goalEditing.id);
  commit(next);
  $('goal-edit').close();
  render();
});

$('edit-form').addEventListener('submit', (event) => {
  event.preventDefault();
  let digits = digitsOf($('f-amount').value);
  if (!digits && hide && editing.entry) digits = String(editing.entry.amount);
  if (!digits) { $('edit-error').hidden = false; return; }
  const next = copy();
  const list = next.places[editing.place.id];
  const fields = { name: $('f-name').value.trim(), amount: Number(digits) };
  const at = editing.entry ? list.findIndex((e) => e.id === editing.entry.id) : -1;
  const before = list[at];
  if (before && before.name === fields.name && before.amount === fields.amount) { $('edit').close(); return; }
  const entry = { id: before ? before.id : newId(), ...fields, updated: new Date().toISOString() };
  if (before) list[at] = entry; else list.push(entry);
  record(next, editing.place.id);
  commit(next);
  $('edit').close();
  render();
});

$('edit-delete').addEventListener('click', () => {
  if (!deleteArmed) {
    deleteArmed = true;
    $('edit-delete').textContent = 'Tap again to delete';
    return;
  }
  const next = copy();
  next.places[editing.place.id] = next.places[editing.place.id].filter((e) => e.id !== editing.entry.id);
  record(next, editing.place.id);
  commit(next);
  $('edit').close();
  render();
});
$('edit-cancel').addEventListener('click', () => $('edit').close());
$('add').addEventListener('click', () => openEdit(current(), null));

// "Update an amount": choose the place first.
$('update').addEventListener('click', () => {
  $('pick-list').replaceChildren(...PLACES.map((p) => {
    const button = el('button');
    button.type = 'button';
    button.append(chip(p), el('span', '', p.name));
    button.addEventListener('click', () => { $('pick').close(); go(p.id); });
    const li = el('li');
    li.append(button);
    return li;
  }));
  $('pick').showModal();
});
$('pick-cancel').addEventListener('click', () => $('pick').close());

// Backup and restore, as a file kept by the person using the app.
function backupWhen() {
  $('backup-when').textContent = data.lastBackup ? 'Last backup: ' + day(data.lastBackup) : 'No backup saved yet.';
  $('backup-save').disabled = unreadable;
}

// The share sheet and file picker can hide the page; that alone shouldn't lock the app.
let picking = 0; // when one was opened, or 0

$('backup-save').addEventListener('click', async () => {
  const now = new Date();
  const stamp = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const name = `my-money-backup-${stamp}.json`;
  const file = new File([JSON.stringify(pack({ ...data, lastBackup: now.toISOString() }), null, 2)], name, { type: 'application/json' });
  $('backup-status').textContent = '';
  picking = Date.now();
  let shared = false;
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        shared = true;
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        // Some browsers (Chrome) refuse to share this kind of file, so download it instead.
      }
    }
    if (!shared && !locked) {
      const link = el('a');
      link.href = URL.createObjectURL(file);
      link.download = name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    }
  } catch (error) {
    $('backup-status').textContent = error.name === 'AbortError' ? 'Backup not saved.' : 'Could not save the backup.';
    return;
  } finally {
    picking = 0;
  }
  if (locked) return;
  const next = copy();
  next.lastBackup = now.toISOString();
  commit(next);
  backupWhen();
  $('backup-status').textContent = shared
    ? 'Backup made. Check that it is in your Files app.'
    : 'Backup downloaded. Check that it is in your Downloads.';
});

let incoming = null;
$('backup-restore').addEventListener('click', () => { picking = Date.now(); $('backup-file').click(); });
$('backup-file').addEventListener('cancel', () => { picking = 0; });
$('backup-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  picking = 0;
  if (locked) return;
  if (!file) return;
  let raw = null;
  try {
    if (file.size < 1000000) raw = JSON.parse(await file.text());
  } catch { /* handled below */ }
  if (locked) return;
  incoming = clean(raw);
  if (!incoming) {
    $('backup-status').textContent = 'That file is not a My Money backup. Nothing changed.';
    return;
  }
  const saved = raw.saved && !isNaN(Date.parse(raw.saved)) ? ' from ' + day(raw.saved) : '';
  incoming.lastBackup = incoming.lastBackup || null;
  $('confirm-text').textContent =
    `The backup${saved} has a total of ${rupees(grandTotal(incoming))}. ` +
    (unreadable ? 'It replaces the numbers on this phone that could not be read.'
      : `It replaces what is here now, ${rupees(grandTotal(data))}.`);
  $('confirm').showModal();
});
$('confirm-yes').addEventListener('click', () => {
  const done = commit(incoming, { replacing: true });
  $('confirm').close();
  $('backup-status').textContent = done ? 'Restored.' : 'Could not restore.';
  backupWhen();
  render();
});
$('confirm-no').addEventListener('click', () => $('confirm').close());

// Eye button: hide or show every amount.
const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/></svg>';

function drawEyes() {
  for (const button of document.querySelectorAll('.eye')) {
    button.innerHTML = hide ? EYE_OFF : EYE;
    button.setAttribute('aria-pressed', String(hide));
    button.setAttribute('aria-label', hide ? 'Show amounts' : 'Hide amounts');
  }
}
for (const button of document.querySelectorAll('.eye')) {
  button.addEventListener('click', () => {
    hide = !hide;
    try { localStorage.setItem(HIDE_KEY, hide ? '1' : '0'); } catch { /* lasts until the app closes */ }
    render();
  });
}

// PIN lock. It keeps out a curious glance; it does not encrypt the saved numbers.
let typed = '';
let firstTry = '';
let busy = false;

function readPin() {
  try {
    const text = localStorage.getItem(PIN_KEY);
    if (text === null) return null;
    const pin = JSON.parse(text);
    return pin && typeof pin.salt === 'string' && typeof pin.hash === 'string' ? pin : { broken: true };
  } catch {
    return { broken: true };
  }
}

const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');

async function hashPin(pin, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 150000 }, key, 256));
}

const waitLeft = (pin) => Math.max(0, Math.ceil(((pin && pin.until) || 0) - Date.now()) / 1000);

function drawLock(message) {
  const pin = readPin();
  $('lock-title').textContent = pin ? 'Enter your PIN' : firstTry ? 'Type it once more' : 'Choose a 4-digit PIN';
  $('lock-note').textContent = message !== undefined ? message
    : pin ? '' : firstTry ? '' : 'You’ll type it each time you open the app.';
  $('forgot').hidden = !pin;
  $('dots').replaceChildren(...[0, 1, 2, 3].map((i) => el('i', i < typed.length ? 'on' : '')));
  $('dots').setAttribute('aria-label', `${typed.length} of 4 digits typed`);
}

function lock() {
  locked = true;
  typed = '';
  firstTry = '';
  data = emptyData();
  incoming = null;
  editing = null;
  goalEditing = null;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  // Take the amounts out of the page, not just out of sight.
  for (const id of ['places', 'd-list', 'bar', 'line', 'goals']) $(id).replaceChildren();
  for (const id of ['total', 'd-total', 'confirm-text', 'backup-status']) $(id).textContent = '';
  for (const id of ['f-name', 'f-amount', 'g-name', 'g-target', 'g-saved']) $(id).value = '';
  $('home').hidden = true;
  $('detail').hidden = true;
  $('lock').hidden = false;
  drawLock();
}

function unlock() {
  locked = false;
  typed = '';
  firstTry = '';
  $('lock').hidden = true;
  load();
  render();
  scrollTo(0, 0);
}

async function press(key) {
  if (!locked || busy || $('reset').open) return;
  if (key === 'del') typed = typed.slice(0, -1);
  else if (typed.length < 4) typed += key;
  drawLock();
  if (typed.length < 4) return;

  const pin = readPin();
  const entered = typed;
  typed = '';
  busy = true;
  try {
    if (!pin) {
      if (!firstTry) { firstTry = entered; drawLock(); return; }
      if (entered !== firstTry) { firstTry = ''; drawLock('Those two didn’t match. Choose again.'); return; }
      const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
      localStorage.setItem(PIN_KEY, JSON.stringify({ salt, hash: await hashPin(entered, salt), fails: 0 }));
      unlock();
      return;
    }
    if (pin.broken) { drawLock('The PIN on this phone can’t be read. Use “Forgot PIN?”.'); return; }
    if (waitLeft(pin) > 0) { drawLock(`Too many tries. Wait ${Math.ceil(waitLeft(pin))} seconds.`); return; }
    if ((await hashPin(entered, pin.salt)) === pin.hash) {
      localStorage.setItem(PIN_KEY, JSON.stringify({ salt: pin.salt, hash: pin.hash, fails: 0 }));
      unlock();
      return;
    }
    const fails = (pin.fails || 0) + 1;
    const until = fails >= 5 ? Date.now() + 30000 : 0;
    localStorage.setItem(PIN_KEY, JSON.stringify({ salt: pin.salt, hash: pin.hash, fails, until }));
    drawLock(until ? 'Too many tries. Wait 30 seconds.' : 'Wrong PIN. Try again.');
  } catch {
    drawLock('This phone did not let the app check the PIN.');
  } finally {
    busy = false;
  }
}

$('pad').replaceChildren(...['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((key) => {
  if (!key) return el('span');
  const button = el('button', key === 'del' ? 'plain' : '', key === 'del' ? 'Delete' : key);
  button.type = 'button';
  button.addEventListener('click', () => press(key));
  return button;
}));
addEventListener('keydown', (e) => {
  if (!locked) return;
  if (/^\d$/.test(e.key)) press(e.key);
  else if (e.key === 'Backspace') press('del');
});

// Forgotten PIN: erase the amounts first, then the PIN, so a reset never shows anything.
$('forgot').addEventListener('click', () => $('reset').showModal());
$('reset-no').addEventListener('click', () => $('reset').close());
$('reset-yes').addEventListener('click', () => {
  $('reset').close();
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(HIDE_KEY);
    localStorage.removeItem(PIN_KEY);
  } catch {
    drawLock('The app could not be reset.');
    return;
  }
  data = emptyData();
  unreadable = false;
  hide = false;
  problem('');
  history.replaceState(null, '', location.pathname);
  lock();
});

// Ask for the PIN again whenever the app is left.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    if (locked) return;
    if (!picking || Date.now() - picking > 120000) lock();
    else hiddenAt = Date.now();
  } else {
    if (!locked && hiddenAt && Date.now() - hiddenAt > 60000) lock();
    hiddenAt = 0;
  }
});
// A touch on the app means the share sheet or file picker is closed.
document.addEventListener('pointerdown', () => { picking = 0; }, true);
addEventListener('pageshow', (e) => { if (e.persisted) lock(); });

// Start locked.
try { hide = localStorage.getItem(HIDE_KEY) === '1'; } catch { /* shown */ }
drawEyes();
lock();

const onHomeScreen = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent);
for (const note of document.querySelectorAll('.install')) note.hidden = onHomeScreen || !apple;

if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
