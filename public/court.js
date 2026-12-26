import { convictions, createJudge, knit, knitWords } from './judge.js';

const $ = (id) => document.getElementById(id);
const el = (tag, text, className) => Object.assign(document.createElement(tag), { textContent: text ?? '', ...(className && { className }) });
const when = (iso) => new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const dayOf = (iso) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' });
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const say = (text) => { $('notice').textContent = text; };

const button = (label, onclick, className = '') => Object.assign(el('button', label), { type: 'button', onclick, className });
const part = (title, ...children) => { const s = el('section'); s.append(Object.assign(el('h3', title), { tabIndex: -1 }), ...children); return s; };
const quote = (q) => { const b = el('blockquote', q.quote ?? q.text); b.append(el('small', q.kind === 'github' ? 'GitHub’s own record' : `${q.kind}, ${when(q.at)}`)); return b; };
const row = (...children) => { const d = el('div', '', 'row'); d.append(...children); return d; };

let state = { entries: [], seals: [], trials: [] };
const judge = createJudge($('scene'));
knitWords($('banner'), 'PAST YOU V. YOU');
document.body.style.setProperty('--wall', `url(${knit(document.createElement('canvas'), ['GG', 'GG'], { cell: [20, 17], colour: () => '#0c6a43' }).toDataURL()})`);

async function send(path, body) {
  const res = await fetch(path, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    .catch(() => { throw new Error('The court did not answer. Check your connection and try again.'); });
  const data = await res.json().catch(() => { throw new Error('The court did not answer properly. Reload the page and sign in again if asked.'); });
  if (!res.ok) throw new Error(data.error);
  return data;
}
async function busy(form, work) {
  const buttons = form.querySelectorAll('button');
  buttons.forEach((b) => { b.disabled = true; });
  try { await work(); } catch (error) { say(error.message); } finally { buttons.forEach((b) => { b.disabled = false; }); }
}

// Reads the courtroom aloud with the browser's own voices. It prefers voices stored on
// this computer, so the words do not have to go to a voice service.
const ROLES = { judge: { pitch: 0.6, rate: 0.9 }, witness: { pitch: 1.1, rate: 1 }, prosecutor: { pitch: 1.3, rate: 1.1 } };
const NAMES = { judge: 'Justice Fairisle', witness: 'You, back then', prosecutor: 'The prosecutor' };
const speech = window.speechSynthesis;
let soundOn = Boolean(speech) && localStorage.getItem('sound') !== 'off';
let scene = 0; // goes up whenever a new scene starts, so an old one stops talking
speech?.getVoices(); // browsers load the list the first time it is asked for

function caption(role, text) {
  judge.speaking(role);
  if (role) { $('caption').replaceChildren(el('b', NAMES[role]), text); return; }
  const guilty = convictions(state.trials);
  $('caption').replaceChildren(el('b', 'The sweater is your record'),
    `${state.seals.length ? `${count(state.seals.length, 'cocoa mug')} for ${count(state.seals.length, 'sealed day')}.` : 'Seal a day to add a cocoa mug.'} ${guilty ? `${count(guilty, 'new horror')} for ${count(guilty, 'conviction')}.` : 'It gets worse every time you are found guilty.'}`);
}
function hush() { scene += 1; speech?.cancel(); caption(); }
window.addEventListener('pagehide', hush);

const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
function utter(role, text) {
  const english = speech.getVoices().filter((v) => /^en/i.test(v.lang));
  const local = english.filter((v) => v.localService);
  const voices = local.length ? local : english;
  const u = Object.assign(new SpeechSynthesisUtterance(text), ROLES[role]);
  const voice = voices[Object.keys(ROLES).indexOf(role) % voices.length];
  if (voice) { u.voice = voice; u.lang = voice.lang; }
  const over = new Promise((done) => { u.onend = u.onerror = done; });
  speech.speak(u);
  return Promise.race([over, pause(5000 + text.length * 150)]); // some browsers forget to say when they have finished
}

// Plays the lines one sentence at a time. Without sound, the captions still tell the story.
async function perform(lines, aloud) {
  hush();
  const mine = scene;
  for (const { role, text } of lines) {
    for (const sentence of (text.match(/[^.!?]+[.!?]*/g) ?? []).map((t) => t.trim()).filter(Boolean)) {
      caption(role, sentence);
      await (aloud && speech ? Promise.all([utter(role, sentence), pause(500 + sentence.length * 25)]) : pause(900 + sentence.length * 45));
      if (mine !== scene) return;
    }
  }
  caption();
}
const spoken = {
  charge: (t) => [{ role: 'prosecutor', text: t.charge.text }, ...(t.plea ? [] : [{ role: 'judge', text: 'How do you plead?' }])],
  testimony: (t) => t.testimony.answers.map((a) => ({ role: 'witness', text: a.statement })),
  verdict: ({ verdict: v }) => [{ role: 'judge', text: `${v.verdict[0].toUpperCase()}${v.verdict.slice(1)}. ${v.reason}` }, ...(v.sentence ? [{ role: 'judge', text: `Your sentence. ${v.sentence}` }] : [])],
};
const newest = { plea: 'charge', verdict: 'testimony', closed: 'verdict' }; // what has just happened at each stage
const listen = (lines) => (speech ? [row(button('Listen', () => perform(lines, true), 'quiet'))] : []);
function showSound() { $('sound').hidden = !speech; $('sound').textContent = soundOn ? 'Sound is on' : 'Sound is off'; }
$('sound').addEventListener('click', () => { soundOn = !soundOn; localStorage.setItem('sound', soundOn ? 'on' : 'off'); if (!soundOn) hush(); showSound(); });

const current = () => state.trials.findLast((t) => t.stage !== 'dropped');

// The judge, the witness and the sweater follow the record.
function showScene() {
  const trial = current();
  judge.wear({ mugs: state.seals.length, horrors: convictions(state.trials) });
  judge.mood({ plea: 'charge', witness: 'waiting', verdict: 'waiting', closed: trial?.verdict?.verdict === 'guilty' ? 'guilty' : 'free' }[trial?.stage] ?? 'calm');
  judge.witness(trial?.testimony && dayOf(trial.testimony.sealed_at), trial?.stage === 'closed');
}

// Each step of a trial is saved on the court's own disk, so a reload picks up where you left off.
async function act(path, body, waiting) {
  hush();
  $('trial').querySelectorAll('button, select, textarea').forEach((b) => { b.disabled = true; });
  $('waiting').textContent = waiting;
  judge.mood('waiting');
  try {
    const trial = await send(path, body);
    state.trials = [...state.trials.filter((t) => t.id !== trial.id).map((t) => (['closed', 'dropped'].includes(t.stage) ? t : { ...t, stage: 'dropped' })), trial];
    $('waiting').textContent = '';
    showTrial(); showScene(); caption();
    if (trial.stage === 'closed') judge.bang();
    const latest = $('trial').querySelector('[data-latest]');
    latest?.querySelector('h3').focus({ preventScroll: true });
    latest?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    if (newest[trial.stage]) perform(spoken[newest[trial.stage]](trial), soundOn);
  } catch (error) { showTrial(); showScene(); $('waiting').textContent = error.message; }
}
const callWitness = (id) => act('/api/trials/witness', { id }, 'The bailiff is bringing that day back. This takes a few seconds…');

function newCharge(label) {
  const lastSeal = state.seals.at(-1)?.at ?? '';
  const options = state.entries.filter((e) => e.kind !== 'excuse' && e.at <= lastSeal);
  if (!options.length) return el('p', 'Write a promise below and seal the day. Then the court has a witness, and you have a problem.');
  const pick = el('select'); pick.setAttribute('aria-label', 'Which promise?');
  pick.append(Object.assign(el('option', 'Let the prosecutor choose'), { value: '' }),
    ...options.map((e) => Object.assign(el('option', e.text.length > 60 ? e.text.slice(0, 59) + '…' : e.text), { value: e.id })));
  return row(pick, button(label, () => act('/api/trials', { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, ...(pick.value && { entry_id: Number(pick.value) }) }, 'The prosecutor is reading your diary…')));
}

const OFFENCES = { 'broken promise': 'Of breaking a promise.', 'false denial': 'Of denying a promise you really made.', confession: 'By your own confession.' };
const WOOL = { guilty: { wool: 'W', back: 'R', edge: 'Y' }, 'not guilty': { wool: 'W', back: 'G', edge: 'P' }, 'not proven': { wool: 'K', back: 'Y', edge: 'B' } };

function showTrial() {
  const trial = current();
  if (!trial) { $('trial').replaceChildren(newCharge('Put me on trial')); return; }
  const card = el('div', '', 'case');
  const { charge, plea, testimony, verdict } = trial;
  const add = (section, latest) => { if (latest) section.dataset.latest = ''; card.append(section); };

  const charged = part(`Case no. ${trial.id}: ${charge.suspicion ? 'on suspicion' : 'the charge'}`, el('p', charge.text, 'said'), el('p', 'You wrote:'), quote(trial.promise));
  if (charge.evidence.length) charged.append(el('p', 'And later:'), ...charge.evidence.map(quote));
  if (trial.github?.length) {
    const log = el('ul', '', 'log');
    log.append(...trial.github.map((d) => el('li', d.text, d.missed ? 'missed' : '')));
    charged.append(el('p', 'GitHub’s own record:'), log);
  }
  charged.append(...listen(spoken.charge(trial)));
  add(charged, trial.stage === 'plea');

  if (trial.stage === 'plea') {
    const words = Object.assign(el('textarea'), { id: 'defence', maxLength: 500, placeholder: 'I never said that.' });
    const label = Object.assign(el('label', 'Anything to say for yourself?'), { htmlFor: 'defence' });
    const plead = (answer) => async () => {
      const said = words.value;
      await act('/api/trials/plea', { id: trial.id, plea: answer, words: said }, 'Noted.');
      if (state.trials.find((t) => t.id === trial.id)?.stage === 'witness') callWitness(trial.id);
    };
    add(part('How do you plead?', label, words, row(button('Not guilty', plead('not guilty')), button('Guilty', plead('guilty'), 'grave'))));
  }
  if (plea) add(part(`You plead ${plea.plea}`, ...(plea.words ? [el('p', plea.words, 'said')] : [])));
  if (trial.stage === 'witness') add(part('The witness', el('p', 'Your past self has not testified yet.'), row(button('Call the witness', () => callWitness(trial.id)))), true);

  if (testimony) {
    add(part(`The witness: you, ${when(testimony.sealed_at)}`, ...testimony.answers.flatMap((a, i) => [
      el('small', i ? 'Shown what you said today:' : a.question), el('p', a.statement, 'said'), ...a.quotes.map(quote)]), ...listen(spoken.testimony(trial))), trial.stage === 'verdict');
    const facts = el('dl', '', 'proof');
    for (const [k, v] of [['Brought back from', `${testimony.proof.checkpoint}, sealed ${when(testimony.sealed_at)}`], ['Its own computer', testimony.proof.sprite],
      ['Last thing it knows', when(testimony.known_until)], ['Written since', `${count(testimony.entries_since, 'entry', 'entries')} it has never seen`],
      ['Time on the stand', `${(testimony.proof.total_ms / 1000).toFixed(1)} seconds`], ['Afterwards', testimony.proof.sent_home ? 'deleted' : 'still being deleted']]) facts.append(el('dt', k), el('dd', v));
    add(part('Proof that the witness is real', facts));
  }
  if (trial.stage === 'verdict') add(part('The verdict', row(button('Hear the verdict', () => act('/api/trials/verdict', { id: trial.id }, 'The judge is adjusting the sweater…'), 'grave'))));
  if (verdict) {
    const v = verdict.verdict;
    const knitted = el('p', '', 'verdict');
    const cloth = knitWords(document.createElement('canvas'), v.toUpperCase(), WOOL[v]); cloth.setAttribute('aria-hidden', 'true');
    knitted.append(el('span', v, 'sr'), cloth);
    const done = part('The verdict', knitted, ...(v === 'guilty' ? [el('p', OFFENCES[verdict.offence] ?? `Of ${verdict.offence}.`)] : []), el('p', verdict.reason, 'said'));
    if (verdict.sentence) done.append(el('p', `Your sentence: ${verdict.sentence}`));
    if (verdict.overruled) done.append(el('small', 'The judge had other ideas, but the record decides.'));
    done.append(...listen(spoken.verdict(trial)));
    add(done, true);
    add(part('Try another promise', newCharge('Put me on trial again')));
  }
  $('trial').replaceChildren(card);
}

async function refresh() {
  state = await send('/api/state');
  showTrial(); showScene(); caption();
  $('entries').replaceChildren(...state.entries.toReversed().map((e) => {
    const li = el('li', e.text); li.append(el('small', `${e.kind}, ${when(e.at)}`)); return li;
  }));
  if (!state.entries.length) $('entries').append(el('li', 'Nothing on record yet.'));
  $('day').replaceChildren(...state.seals.toReversed().map((s) => Object.assign(el('option', `You, ${when(s.at)}`), { value: s.checkpoint })));
  if (!state.seals.length) $('day').append(Object.assign(el('option', 'No sealed days yet'), { value: '' }));
}

$('diary').addEventListener('submit', (event) => {
  event.preventDefault();
  busy($('diary'), async () => {
    await send('/api/diary', { kind: $('kind').value, text: $('text').value });
    $('text').value = ''; say('Entered into the record.'); await refresh();
  });
});
$('seal').addEventListener('click', () => busy($('diary'), async () => {
  say('Sealing the day…');
  const { checkpoint } = await send('/api/seal', {});
  await refresh(); say(`Sealed as ${checkpoint}. This you can be called back to testify, and the judge has a new mug.`);
}));
$('ask').addEventListener('submit', (event) => {
  event.preventDefault();
  busy($('ask'), async () => {
    $('testimony').replaceChildren(el('p', 'Bringing that day back…'));
    try {
      const t = await send('/api/question', { checkpoint: $('day').value, question: $('question').value });
      const proof = `Witness ${t.proof.sprite}, restored from ${t.proof.checkpoint} in ${(t.proof.total_ms / 1000).toFixed(1)}s. ` +
        (t.known_until ? `Knows nothing after ${when(t.known_until)}.` : '');
      $('testimony').replaceChildren(el('p', t.statement, 'said'), ...t.quotes.map(quote), el('small', proof));
    } catch (error) { $('testimony').replaceChildren(el('p', error.message)); }
  });
});

showSound(); caption();
refresh().catch((error) => { $('waiting').textContent = error.message; });
