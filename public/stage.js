import { createJudge, knitWords } from './judge.js';

// Leave timeZone undefined in the live court to use the visitor's local time.
export const when = (iso, timeZone) => new Date(iso).toLocaleString([], { timeZone, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const dayOf = (iso, timeZone) => new Date(iso).toLocaleDateString([], { timeZone, day: 'numeric', month: 'short' });
export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const sentences = (text) => (text.match(/[^.!?]+[.!?]*/g) ?? []).map((t) => t.trim()).filter(Boolean);

export const spoken = {
  charge: (t) => [{ role: 'prosecutor', text: t.charge.text }, ...(t.plea ? [] : [{ role: 'judge', text: 'How do you plead?' }])],
  testimony: (t) => t.testimony.answers.map((a) => ({ role: 'witness', text: a.statement })),
  verdict: ({ verdict: v }) => [{ role: 'judge', text: `${v.verdict[0].toUpperCase()}${v.verdict.slice(1)}. ${v.reason}` }, ...(v.sentence ? [{ role: 'judge', text: `Your sentence. ${v.sentence}` }] : [])],
};

export const el = (tag, text, className) => Object.assign(document.createElement(tag), { textContent: text ?? '', ...(className && { className }) });
export const button = (label, onclick, className = '') => Object.assign(el('button', label), { type: 'button', onclick, className });
export const part = (title, ...children) => { const s = el('section'); s.append(Object.assign(el('h3', title), { tabIndex: -1 }), ...children); return s; };
export const row = (...children) => { const d = el('div', '', 'row'); d.append(...children); return d; };

export function quote(q, timeZone) {
  const b = el('blockquote', q.quote ?? q.text);
  b.append(el('small', q.kind === 'github' ? 'GitHub’s own record' : `${q.kind}, ${when(q.at, timeZone)}`));
  return b;
}

export function chargeSection(trial, timeZone) {
  const { charge } = trial;
  const charged = part(`Case no. ${trial.id}: ${charge.suspicion ? 'on suspicion' : 'the charge'}`, el('p', charge.text, 'said'), el('p', 'You wrote:'), quote(trial.promise, timeZone));
  if (charge.evidence.length) charged.append(el('p', 'And later:'), ...charge.evidence.map((q) => quote(q, timeZone)));
  if (trial.github?.length) {
    const log = el('ul', '', 'log');
    log.append(...trial.github.map((d) => el('li', d.text, d.missed ? 'missed' : '')));
    charged.append(el('p', 'GitHub’s own record:'), log);
  }
  return charged;
}

export function pleaSection({ plea }) {
  return part(`You plead ${plea.plea}`, ...(plea.words ? [el('p', plea.words, 'said')] : []));
}

export function testimonySection({ testimony }, timeZone) {
  const section = part(`The witness: you, ${when(testimony.sealed_at, timeZone)}`);
  testimony.answers.forEach((a, i) => {
    section.append(el('small', i ? 'Shown what you said today:' : a.question), el('p', a.statement, 'said'),
      ...a.quotes.map((q) => quote(q, timeZone)));
  });
  return section;
}

export function proofSection({ testimony }, timeZone) {
  const { proof, sealed_at, known_until, entries_since } = testimony;
  const facts = el('dl', '', 'proof');
  for (const [k, v] of [
    ['Brought back from', `${proof.checkpoint}, sealed ${when(sealed_at, timeZone)}`],
    ['Its own computer', proof.sprite],
    ['Last thing it knows', when(known_until, timeZone)],
    ['Written since', `${count(entries_since, 'entry', 'entries')} it has never seen`],
    ['Time on the stand', `${(proof.total_ms / 1000).toFixed(1)} seconds`],
    ['Afterwards', proof.sent_home ? 'deleted' : 'still being deleted'],
  ]) facts.append(el('dt', k), el('dd', v));
  return part('Proof that the witness is real', facts);
}

const OFFENCES = { 'broken promise': 'Of breaking a promise.', 'false denial': 'Of denying a promise you really made.', confession: 'By your own confession.' };
const WOOL = { guilty: { wool: 'W', back: 'R', edge: 'Y' }, 'not guilty': { wool: 'W', back: 'G', edge: 'P' }, 'not proven': { wool: 'K', back: 'Y', edge: 'B' } };

export function verdictSection({ verdict }) {
  const v = verdict.verdict;
  const knitted = el('p', '', 'verdict');
  const cloth = knitWords(document.createElement('canvas'), v.toUpperCase(), WOOL[v]); cloth.setAttribute('aria-hidden', 'true');
  knitted.append(el('span', v, 'sr'), cloth);
  const done = part('The verdict', knitted, ...(v === 'guilty' ? [el('p', OFFENCES[verdict.offence] ?? `Of ${verdict.offence}.`)] : []), el('p', verdict.reason, 'said'));
  if (verdict.sentence) done.append(el('p', `Your sentence: ${verdict.sentence}`));
  if (verdict.overruled) done.append(el('small', 'The judge had other ideas, but the record decides.'));
  return done;
}

// Reads the courtroom aloud with the browser's own voices. It prefers voices stored on
// this computer, so the words do not have to go to a voice service.
const ROLES = { judge: { pitch: 0.6, rate: 0.9 }, witness: { pitch: 1.1, rate: 1 }, prosecutor: { pitch: 1.3, rate: 1.1 } };
const NAMES = { judge: 'Justice Fairisle', witness: 'You, back then', prosecutor: 'The prosecutor' };

export function createPerformer({ caption, localOnly = false, speech = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance }) {
  const canSpeak = Boolean(speech && Utterance);
  let current;
  if (canSpeak) speech.getVoices(); // browsers load the list the first time it is asked for

  function stop() {
    current?.abort();
    current = null;
    speech?.cancel();
    caption();
  }

  // Cancelling speech doesn't reliably fire onend. Release both waits ourselves on stop.
  function wait(ms, signal, utterance) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (utterance) speech.cancel(); // the browser never reported that it finished
        finish();
      }, ms);
      function finish() {
        clearTimeout(timer);
        signal.removeEventListener('abort', finish);
        if (utterance) utterance.onend = utterance.onerror = null;
        resolve();
      }
      signal.addEventListener('abort', finish);
      if (utterance) {
        utterance.onend = utterance.onerror = finish;
        speech.speak(utterance);
      }
    });
  }

  function utterance(role, text) {
    const english = speech.getVoices().filter((v) => /^en/i.test(v.lang));
    const local = english.filter((v) => v.localService);
    if (localOnly && !local.length) return null; // The replay must never send words to a voice service.
    const voices = local.length ? local : english;
    const u = Object.assign(new Utterance(text), ROLES[role]);
    const voice = voices[Object.keys(ROLES).indexOf(role) % voices.length];
    if (voice) { u.voice = voice; u.lang = voice.lang; }
    return u;
  }

  // Only a complete performance returns true. A replay should stop advancing on false.
  async function perform(lines, aloud) {
    stop();
    current = new AbortController();
    const { signal } = current;
    for (const { role, text } of lines) {
      for (const sentence of sentences(text)) {
        caption(role, sentence);
        if (signal.aborted) return false;
        const voice = aloud && canSpeak && utterance(role, sentence);
        if (voice) {
          await Promise.all([
            wait(500 + sentence.length * 25, signal),
            wait(5000 + sentence.length * 150, signal, voice),
          ]);
        } else {
          await wait(900 + sentence.length * 45, signal);
        }
        if (signal.aborted) return false;
      }
    }
    current = null;
    caption();
    return true;
  }

  return { canSpeak, perform, stop };
}

// The judge, the witness and the sweater follow the record shown on this page.
export function createStage(scene, captions, { localOnly = false } = {}) {
  const judge = createJudge(scene);
  let record = { mugs: 0, horrors: 0 };

  function caption(role, text) {
    judge.speaking(role);
    if (role) { captions.replaceChildren(el('b', NAMES[role]), text); return; }
    const { mugs, horrors } = record;
    const days = mugs ? `${count(mugs, 'cocoa mug')} for ${count(mugs, 'sealed day')}.` : 'Seal a day to add a cocoa mug.';
    const guilty = horrors ? `${count(horrors, 'new horror')} for ${count(horrors, 'conviction')}.` : 'It gets worse every time you are found guilty.';
    captions.replaceChildren(el('b', 'The sweater is your record'), `${days} ${guilty}`);
  }

  function show(trial, sweater, timeZone) {
    record = sweater;
    judge.wear(record);
    judge.mood({ plea: 'charge', witness: 'waiting', verdict: 'waiting', closed: trial?.verdict?.verdict === 'guilty' ? 'guilty' : 'free' }[trial?.stage] ?? 'calm');
    judge.witness(trial?.testimony && dayOf(trial.testimony.sealed_at, timeZone), trial?.stage === 'closed');
    caption();
  }

  caption();
  return { judge, show, ...createPerformer({ caption, localOnly }) };
}
