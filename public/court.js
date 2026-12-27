import { convictions, knit, knitWords } from './judge.js';
import {
  button, el, part, quote, row, when, spoken, createStage,
  chargeSection, pleaSection, testimonySection, proofSection, verdictSection,
} from './stage.js';

const $ = (id) => document.getElementById(id);
const say = (text) => { $('notice').textContent = text; };

let state = { entries: [], seals: [], trials: [] };
const { judge, show, canSpeak, perform, stop } = createStage($('scene'), $('caption'));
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

const newest = { plea: 'charge', verdict: 'testimony', closed: 'verdict' }; // what has just happened at each stage
let soundOn = canSpeak && localStorage.getItem('sound') !== 'off';
window.addEventListener('pagehide', stop);
function showSound() { $('sound').hidden = !canSpeak; $('sound').textContent = soundOn ? 'Sound is on' : 'Sound is off'; }
$('sound').addEventListener('click', () => { soundOn = !soundOn; localStorage.setItem('sound', soundOn ? 'on' : 'off'); if (!soundOn) stop(); showSound(); });

const current = () => state.trials.findLast((t) => t.stage !== 'dropped');

function showScene() {
  show(current(), { mugs: state.seals.length, horrors: convictions(state.trials) });
}

// Each step of a trial is saved on the court's own disk, so a reload picks up where you left off.
async function act(path, body, waiting) {
  stop();
  $('trial').querySelectorAll('button, select, textarea').forEach((b) => { b.disabled = true; });
  $('waiting').textContent = waiting;
  judge.mood('waiting');
  try {
    const trial = await send(path, body);
    state.trials = [...state.trials.filter((t) => t.id !== trial.id).map((t) => (['closed', 'dropped'].includes(t.stage) ? t : { ...t, stage: 'dropped' })), trial];
    $('waiting').textContent = '';
    showTrial(); showScene();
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

function showTrial() {
  const trial = current();
  if (!trial) { $('trial').replaceChildren(newCharge('Put me on trial')); return; }
  const card = el('div', '', 'case');
  const add = (section, latest, lines) => {
    if (latest) section.dataset.latest = '';
    if (lines && canSpeak) section.append(row(button('Listen', () => perform(lines, true), 'quiet')));
    card.append(section);
  };

  add(chargeSection(trial), trial.stage === 'plea', spoken.charge(trial));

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
  if (trial.plea) add(pleaSection(trial));
  if (trial.stage === 'witness') add(part('The witness', el('p', 'Your past self has not testified yet.'), row(button('Call the witness', () => callWitness(trial.id)))), true);

  if (trial.testimony) {
    add(testimonySection(trial), trial.stage === 'verdict', spoken.testimony(trial));
    add(proofSection(trial));
  }
  if (trial.stage === 'verdict') add(part('The verdict', row(button('Hear the verdict', () => act('/api/trials/verdict', { id: trial.id }, 'The judge is adjusting the sweater…'), 'grave'))));
  if (trial.verdict) {
    add(verdictSection(trial), true, spoken.verdict(trial));
    add(part('Try another promise', newCharge('Put me on trial again')));
  }
  $('trial').replaceChildren(card);
}

async function refresh() {
  state = await send('/api/state');
  showTrial(); showScene();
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
      $('testimony').replaceChildren(el('p', t.statement, 'said'), ...t.quotes.map((q) => quote(q)), el('small', proof));
    } catch (error) { $('testimony').replaceChildren(el('p', error.message)); }
  });
});

showSound();
refresh().catch((error) => { $('waiting').textContent = error.message; });
