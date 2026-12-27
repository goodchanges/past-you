// Only named, simple values can cross into a public replay. If a field becomes
// an object later, its new contents need their own review before we publish it.
function fields(source, ...names) {
  const result = {};
  for (const name of names) {
    const value = source[name];
    if (value !== null && !['string', 'number', 'boolean'].includes(typeof value)) {
      throw new Error(`Invalid trial field: ${name}.`);
    }
    result[name] = value;
  }
  return result;
}

const quote = (q) => fields(q, 'kind', 'at', 'quote');

export function publicTrial(state, id) {
  if (!Array.isArray(state?.trials) || !Array.isArray(state.seals)) throw new Error('Expected the court state from /api/state.');
  const trial = state.trials.find((t) => t.id === id);
  if (!trial) throw new Error('No such case.');
  if (trial.stage !== 'closed') throw new Error('Only a closed case can be published.');

  const { charge, testimony } = trial;
  const closed = Date.parse(trial.closed_at);
  if (!Number.isFinite(closed)) throw new Error('The case has no valid closing time.');

  return {
    format: 1,
    ...fields(trial, 'id', 'opened_at', 'closed_at', 'timezone'),
    promise: fields(trial.promise, 'kind', 'at', 'text'),
    charge: { ...fields(charge, 'text', 'suspicion'), evidence: charge.evidence.map(quote) },
    github: trial.github?.map((day) => fields(day, 'date', 'text', 'missed')) ?? null,
    plea: fields(trial.plea, 'plea', 'words'),
    testimony: {
      ...fields(testimony, 'sealed_at', 'known_until', 'entries_since'),
      answers: testimony.answers.map((a) => ({
        ...fields(a, 'question', 'statement'), quotes: a.quotes.map(quote),
      })),
      proof: fields(testimony.proof, 'checkpoint', 'sprite', 'total_ms', 'sent_home'),
    },
    verdict: fields(trial.verdict, 'verdict', 'offence', 'reason', 'sentence', 'overruled'),
    // The sweater must look as it did when the judge ruled, even if more cases have closed since.
    mugs: state.seals.filter((s) => Date.parse(s.at) <= closed).length,
    horrors: state.trials.filter((t) => t.stage === 'closed' && t.verdict?.verdict === 'guilty' && Date.parse(t.closed_at) <= closed).length,
  };
}
