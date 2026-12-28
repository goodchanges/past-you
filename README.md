# Past You v. You

A personal agent that puts you on trial for your broken promises. The witness is you, from the day you made them.

![A snowman judge in a curly wig and a hideous knitted sweater, beside a knitted GUILTY verdict](docs/courtroom.jpg)

Other chatbots pretend to be your past self. This one brings the actual machine back to testify.

**[Watch a real trial](https://goodchanges.github.io/past-you/replay/)**, with sound. No sign-in needed.

Built for [Hack-mas 2026](https://fly.io/hackmas/) on [Fly.io Sprites](https://sprites.dev).

## What happens

1. **You keep a diary.** Promises, plans and excuses. Entries can't be edited or deleted.
2. **You seal the day.** The agent freezes a checkpoint of its own computer.
3. **You get charged.** The prosecutor reads your diary and GitHub's push log, and picks a promise you seem to have broken.
4. **You plead.** "I never said that" is a popular choice.
5. **Past you testifies.** The sealed day is brought back as a separate Sprite, questioned, then deleted.
6. **Justice Noel Fairisle rules**, and hands down a small, silly sentence.

The judge's sweater is knitted from your record. Every sealed day adds a mug of hot cocoa. Every conviction adds something worse.

## Why the witness is real

The witness isn't a prompt that says "pretend it's Saturday". It is a fork of the checkpoint you sealed on Saturday: its own Sprite, with Saturday's disk and Saturday's code. Whatever you wrote on Sunday isn't hidden from it. It was never there.

```mermaid
sequenceDiagram
    actor You
    participant Court as court-main
    participant Bailiff as court-bailiff
    participant Witness as court-witness-xyz
    You->>Court: Seal the day
    Court->>Court: Create a checkpoint of itself
    Note over You,Court: Days pass and promises wobble
    You->>Court: I never said that
    Court->>Bailiff: Bring back checkpoint v6
    Bailiff->>Witness: Fork the checkpoint into a new Sprite
    Court->>Witness: What did you promise?
    Witness-->>Court: An answer, with exact quotes from its own diary
    Court->>Bailiff: Send it home
    Bailiff->>Witness: Delete the Sprite
```

In testing, a witness was usually brought back, questioned and deleted in 4 to 13 seconds.

**See for yourself:**

1. Write an entry and seal the day.
2. Write a second entry: "I have bought a trumpet."
3. Under "Call a past you to the stand", ask the sealed day about the trumpet. It has no record of one.
4. Run `fly sprites list` while it testifies. There is an extra Sprite called `court-witness-…`, and moments later it's gone.

After each trial, the page shows the checkpoint, the witness's Sprite name, the last thing it knew, how many entries it never saw, and whether it has been deleted.

## How you get convicted

The AI writes the lines. Code decides what counts as proof.

| Verdict | What it takes |
|---|---|
| Guilty of a broken promise | A real quote from a later diary entry, or a missed day in GitHub's log, and a deadline that has passed |
| Guilty of a false denial | You say you never promised it, and the witness quotes you promising it |
| Guilty by confession | You plead guilty |
| Not guilty | The judge finds that the record shows you kept it |
| Not proven | Anything else |

- Every quote must match the diary word for word. Any that doesn't is thrown out.
- GitHub evidence uses the time GitHub received a push, because commit dates can be faked. A day only counts as missed once it's over, and only against promises about code.
- If GitHub can't be reached, that is never held against you.
- If the AI is unavailable, the witness reads its diary entry aloud and the trial still finishes.

## Who can touch what

Three kinds of Sprite, each with as little access as possible.

| | `court-main` | `court-witness-…` | `court-bailiff` |
|---|---|---|---|
| **Job** | Diary, trial and web page | Answers questions about one sealed day | Brings witnesses back and deletes them |
| **AI connectors** (Gemini, with OpenRouter as a backup) | Yes | Yes | No |
| **GitHub connector** | One address: this repo's push log | No | No |
| **Sprites key** | No | No | Yes, limited to `court-` Sprites |
| **Who can call it** | You, signed in to Fly.io | Only `court-main` | Only `court-main` |

The AI and GitHub keys stay in Sprites connectors, so they are never on a Sprite and can't end up inside a sealed day. Connectors can't control Sprites themselves, so that one key lives on the bailiff, which is never sealed or copied.

## Try it on your computer

You need Node 22 or later. There is nothing to install.

```sh
npm test
npm run dev
```

Open http://localhost:8099. This is a practice court: the page and the rules are real, but the witness is simulated, there is no AI, and sealed days are forgotten when you stop it.

## Watch a trial without signing in

The court is private, because it holds a real diary. The [replay page](https://goodchanges.github.io/past-you/replay/) is the part anyone can watch. It performs one finished trial with the same judge, voices and captions. It can't change anything, and it never contacts the court or an AI.

Try it with a made-up trial about a cactus:

```sh
npm run replay -- test/fixtures/trial.json
```

Open http://localhost:8098/replay/.

To publish a trial of your own, run this in Bash with the case number you want:

```sh
fly sprites exec -s court-main -o personal -- curl -s localhost:8080/api/state | node scripts/export-trial.js 2
```

It writes `replay/trial.json` and prints everything that will become public, so **read it before you commit it**. Only that trial is included, along with how many days you had sealed and how many convictions you had. The rest of your diary stays private. The page then works on GitHub Pages, served from the root of the `main` branch.

## Run your own court

You need a Fly.io account with Sprites 2, version 0.5.34 or later of the [Fly.io CLI](https://fly.io/docs/flyctl/install/), and a Bash shell (Git Bash works on Windows).

**1. Create the two Sprites**, with a monthly spending cap on each:

```sh
fly auth login
fly sprites create court-main -o personal --max-cpus 2 --max-ram-gb 2 --idle-timeout 1m --label court --skip-console
fly sprites create court-bailiff -o personal --max-cpus 1 --max-ram-gb 1 --idle-timeout 30s --label bailiff --skip-console
fly sprites spend-limit set court-main 0.60 -o personal
fly sprites spend-limit set court-bailiff 0.20 -o personal
```

**2. Copy the code over:**

```sh
bash scripts/deploy.sh bailiff
bash scripts/deploy.sh court
```

**3. Let the court call the bailiff and its witnesses.** Nothing else may:

```sh
fly sprites grants create court-to-bailiff -o personal --source court-main --target court-bailiff/http --description "Only the court may instruct the bailiff"
fly sprites grants create court-to-witness -o personal --service http --source court-main --target-label court --description "Only the court may question witnesses"
```

**4. Give the bailiff its key.** It goes straight to the Sprite without being shown, and expires after 14 days:

```sh
fly tokens create sprites --org personal --name court-bailiff-key --expiry 336h --name-prefix court- --max-sprites 40 \
  --sprite "court-main=read,fork" --sprite "*=read,create,destroy" |
  fly sprites exec -s court-bailiff -o personal --stdin -- sh -c 'umask 077; cat > ~/bailiff.key'
```

**5. Connect an AI model.** In the Fly.io dashboard, add a Gemini connector and limit it to the Sprite label `court`. Add OpenRouter the same way if you want a backup.

**6. Connect GitHub (optional).** Set `repository` in `package.json` to your own repo and deploy the court again. Create a [fine-grained token](https://github.com/settings/personal-access-tokens/new) for that one repo with read-only access to Contents, then run this in PowerShell on Windows:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\connect-github.ps1
```

**7. Go to court.** `fly sprites url -s court-main -o personal` shows the address. Write something you'll regret, and seal the day.

## Good to know

- **A sealed day keeps that day's code too.** The way the court questions a witness has to stay the same, or old witnesses stop understanding it.
- **The witness's memory is real, but its voice is an AI's.** It can phrase things oddly. The quotes underneath are the evidence.
- **Your diary goes to the AI model.** On Gemini's free tier, Google may use it to improve its products, so write entries you'd be happy to make public.
- **The free plan allows three Sprites**, so only one witness can testify at a time.
- **The spoken voices come from your browser**, so they differ between computers. Captions work without them.
- **It's your computer, so you could cheat.** This is a conscience with a gavel, not a court of law.

## Where things are

| File | What it does |
|---|---|
| `server.js` | The court. On any Sprite not named `court-main`, it only answers questions as a witness |
| `bailiff.js`, `lib/bailiff.js` | Forks a sealed day and deletes the witness afterwards |
| `lib/testify.js` | The witness's answers, and the check on every quote |
| `lib/trial.js` | Charge, plea, testimony, verdict, and the rules of evidence |
| `lib/github.js` | Turns GitHub's push log into a day-by-day record |
| `public/stage.js` | The voices, captions and trial papers, shared by the court and the replay |
| `public/judge.js` | The judge, the sweater and the unfortunate gingerbread witness |
| `lib/replay.js`, `scripts/export-trial.js` | Pick out the parts of one trial that may become public |
| `replay/` | The page that performs a published trial |
