import { knit, knitWords } from '../public/judge.js';
import {
  createStage, spoken, chargeSection, pleaSection, testimonySection, proofSection, verdictSection,
} from '../public/stage.js';

// The live court names each stage for what happens next. Show only what was known at the time.
const scenes = [
  { name: 'charge', paper: chargeSection, stage: 'plea', lines: (t) => spoken.charge({ charge: t.charge }) },
  { name: 'plea', paper: pleaSection, stage: 'witness' },
  { name: 'witness', paper: testimonySection, stage: 'verdict', witness: true, lines: spoken.testimony },
  { name: 'proof', paper: proofSection, stage: 'verdict', witness: true },
  { name: 'verdict', paper: verdictSection, stage: 'closed', witness: true, lines: spoken.verdict },
];

export function createReplay(trial, { show, perform, stop, end }, aloud = true) {
  let index = -1;
  let turn = 0;
  let timer;

  function interrupt() {
    // A finished voice may already have queued its next step when someone presses Skip.
    turn++;
    clearTimeout(timer);
    stop();
  }

  async function speak(scene) {
    const mine = turn;
    const finished = await perform(scene.lines(trial), aloud);
    if (finished && mine === turn) go(index + 1);
  }

  function go(next) {
    interrupt();
    index = next;
    const scene = scenes[index];
    if (!scene) { end(); return; }
    show(scene.name, index);
    if (scene.lines) { speak(scene); return; }
    const ms = scene.name === 'plea' ? 3000 + trial.plea.words.length * 55 : 7500;
    timer = setTimeout(() => go(index + 1), ms);
  }

  return {
    play() { go(0); },
    skip() { if (scenes[index]) go(index + 1); },
    sound(on) {
      if (on === aloud) return;
      aloud = on;
      const scene = scenes[index];
      if (scene?.lines) { interrupt(); speak(scene); }
    },
    stop() { interrupt(); index = -1; },
  };
}

const text = (s) => typeof s === 'string' && s.trim().length > 0;
const date = (s) => text(s) && Number.isFinite(Date.parse(s));
const count = (n) => Number.isSafeInteger(n) && n >= 0;
const list = (items, valid) => Array.isArray(items) && items.every(valid);
const quotes = (items) => list(items, (q) => text(q?.kind) && date(q.at) && text(q.quote));
const answer = (a) => text(a?.question) && text(a.statement) && quotes(a.quotes);
const day = (d) => date(d?.date) && text(d.text) && typeof d.missed === 'boolean';

// Check the whole record before the first scene so damaged papers never lead to a partial trial.
export function trialDate(trial) {
  if (trial?.format !== 1) throw new Error('This page cannot play that trial format.');
  const { promise, charge, github, plea, testimony, verdict, timezone, mugs, horrors } = trial;
  const proof = testimony?.proof;
  const valid = count(trial.id) && trial.id > 0 && date(trial.opened_at) && date(trial.closed_at) && text(timezone)
    && count(mugs) && count(horrors) && text(promise?.kind) && date(promise.at) && text(promise.text)
    && text(charge?.text) && typeof charge.suspicion === 'boolean' && quotes(charge.evidence)
    && (github === null || list(github, day))
    && ['guilty', 'not guilty'].includes(plea?.plea) && typeof plea.words === 'string'
    && date(testimony?.sealed_at) && date(testimony.known_until) && count(testimony.entries_since)
    && list(testimony.answers, answer) && testimony.answers.length > 0
    && text(proof?.checkpoint) && text(proof.sprite) && count(proof.total_ms) && typeof proof.sent_home === 'boolean'
    && ['guilty', 'not guilty', 'not proven'].includes(verdict?.verdict)
    && (verdict.verdict !== 'guilty' || horrors > 0) && text(verdict.offence) && text(verdict.reason)
    && (verdict.sentence === null || text(verdict.sentence)) && typeof verdict.overruled === 'boolean';
  if (!valid) throw new Error('The trial record is damaged or incomplete.');
  return new Date(trial.closed_at).toLocaleDateString('en-GB', { timeZone: timezone, dateStyle: 'long' });
}

const $ = (id) => document.getElementById(id);

function watch(trial, date) {
  const stage = createStage($('scene'), $('caption'), { localOnly: true });
  const before = trial.horrors - Number(trial.verdict.verdict === 'guilty');
  const play = $('play');
  const skip = $('skip');
  const sound = $('sound');
  const bench = $('bench');
  const record = $('papers');

  function controls(playing) {
    const old = playing ? play : skip;
    const next = playing ? skip : play;
    const focused = document.activeElement === old;
    if (!bench.contains($('controls'))) bench.append($('controls'));
    next.hidden = false;
    old.hidden = true;
    if (focused) next.focus({ preventScroll: true });
  }

  function show(part, index) {
    if (part === 'charge') {
      record.replaceChildren();
      $('intro').hidden = true;
      $('code').hidden = true;
      $('caption').hidden = false;
      controls(true);
    }
    const scene = scenes[index];
    const closed = part === 'verdict';
    const current = {
      stage: scene.stage,
      testimony: scene.witness ? trial.testimony : undefined,
      verdict: closed ? trial.verdict : undefined,
    };
    stage.show(current, { mugs: trial.mugs, horrors: closed ? trial.horrors : before }, trial.timezone);
    if (closed) stage.judge.bang();

    const section = scene.paper(trial, trial.timezone);
    record.append(section);
    $('part').textContent = `Part ${index + 1} of ${scenes.length} · The ${part}`;
    // Wait for the new caption to settle before measuring the sticky bench on phones.
    requestAnimationFrame(() => {
      if (record.lastElementChild !== section) return;
      const narrow = matchMedia('(max-width: 860px)').matches;
      section.style.scrollMarginTop = `${narrow ? bench.offsetHeight + 12 : 32}px`;
      section.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  }

  function end() {
    play.textContent = 'Play again';
    $('code').hidden = false;
    controls(false);
  }

  const replay = createReplay(trial, { show, perform: stage.perform, stop: stage.stop, end }, stage.canSpeak);
  $('about').textContent = `In this replay of a real trial from ${date}, a person’s past self takes the stand over a promise in their diary.`;
  stage.show(null, { mugs: trial.mugs, horrors: before }, trial.timezone);
  bench.hidden = false;
  $('controls').hidden = false;
  sound.hidden = !stage.canSpeak;
  sound.onclick = () => {
    const on = sound.getAttribute('aria-pressed') !== 'true';
    sound.setAttribute('aria-pressed', String(on));
    sound.textContent = on ? 'Sound on' : 'Sound off';
    replay.sound(on);
  };
  play.onclick = replay.play;
  skip.onclick = replay.skip;
  window.addEventListener('pagehide', () => {
    replay.stop();
    // A page restored from the back/forward cache has no voice left to advance it.
    if (!skip.hidden) { play.textContent = 'Play again'; controls(false); }
  });
}

async function load() {
  knitWords($('banner'), 'PAST YOU V. YOU');
  const wall = knit(document.createElement('canvas'), ['GG', 'GG'], { cell: [20, 17], colour: () => '#0c6a43' });
  document.body.style.setProperty('--wall', `url(${wall.toDataURL()})`);
  const response = await fetch('./trial.json', { mode: 'same-origin', redirect: 'error' }).catch(() => null);
  if (!response?.ok) {
    $('about').textContent = 'The trial file is missing or could not be loaded.';
    return;
  }
  try {
    const trial = await response.json();
    watch(trial, trialDate(trial));
  } catch (error) {
    $('about').textContent = error instanceof SyntaxError || error instanceof RangeError
      ? 'The trial record is damaged or incomplete.' : error.message;
  }
}

if (typeof document !== 'undefined') load();
