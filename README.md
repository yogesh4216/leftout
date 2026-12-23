# LeftOut

**Finds the people your message would mislead, before you press send.**

![LeftOut testing a scholarship message: 3 of 14 people get the wrong answer](docs/images/1-result.png)

Rules for scholarships, loans and public schemes are long, so people share short messages about them. Short messages leave rules out. Someone reads “you can apply”, spends a day and some money on papers, and is turned away. Someone else is wrongly told no, and never tries.

AI writes such messages now, and it leaves rules out too. In a first look at 16 real Indian schemes, 12 of the 16 AI messages told someone “you can apply” when the rules say no.

LeftOut compares the message with the official rules. It shows who would get a wrong answer, the sentence in the rules that proves it, and a line to add.

Made for [ForgeHacks December 2026](https://forgehacks-december-2026.devpost.com/), track: AI for Social Good.

## Try it

You need [Node](https://nodejs.org) 22.9 or newer. There is nothing to install.

```bash
npm start
```

Open http://localhost:3000. The three saved examples work right away.

To check **your own text**, the page needs an AI. Get a [free Gemini key](https://aistudio.google.com/apikey), copy `.env.example` to `.env`, put the key in it, and start again.

## How it works

```mermaid
flowchart LR
  T[Official rules<br>+ your message] --> A[AI reading 1<br>turns every rule<br>into a small test]
  T --> B[AI reading 2<br>who would<br>be misled?]
  A --> C[Plain code<br>tests made-up people<br>on both texts]
  C --> D[Last AI check<br>looks at everyone found]
  B --> D
  D --> E[You decide]
```

1. **One AI reading turns both texts into small tests**, such as “attendance below 75% → can not get it”.
2. **Plain code makes up people and tests them.** It starts with someone who fits both texts and changes one thing at a time: 70% attendance, then a third brother, then a different class. Whoever gets two different answers is a person the message would mislead. There is no AI in this step.
3. **A second, separate AI reading** is simply asked who would be misled. It runs at the same time and does not see the first one.
4. **A last AI check looks at everyone they found**, without being told who found them or why. If it does not agree, the page does not call the answer wrong. It says “Check this one yourself” and shows the line that caused the doubt.

Two more things keep the AI honest:

- It can only point at sentence numbers. The page takes the quote from the official text itself, so a quote can not be invented.
- Sentences that no reading used are listed on the page, so you can see what was passed over.

LeftOut also finds the opposite mistake: people who are told no when the rules say yes.

![Two cards: a certain wrong answer with a line to add, and one that says “Check this one yourself”](docs/images/3-check-this-one-yourself.png)

## How well does it work?

We took one rule out of a good message and looked at who notices. The test used 21 schemes that were never looked at while LeftOut was being built. All three rows use the same AI, Gemini 3.1 Flash-Lite.

| 21 schemes, 42 messages | Missing rule found | False alarms |
| --- | --- | --- |
| **LeftOut** | **18 of 21** | **2** |
| The AI, simply asked who would be misled | 16 of 21 | 11 |
| The AI, asked and then told to check itself | 15 of 21 | 9 |

Please read this with care:

- LeftOut also said “check this one yourself” 28 times, on 16 of the 42 messages. 4 of those were about the missing rule. 24 times nothing was wrong. That is the price of its few false alarms, and a person has to read those notes.
- The test is small. Two rules more or less can be luck. The difference in false alarms is clearer.
- The three rules LeftOut missed: only for Indian people and organisations, a three-year lock-in before an upgrade, and registration under a state law.
- 30 schemes were drawn by lot. The AI’s free daily limit stopped the work twice: 28 schemes got their messages, and the first 21 of those were tested. Nothing was left out by choice.
- A program decided whether the missing rule was found. Whether any other answer was a false alarm was judged by Claude Code, the AI coding assistant that also wrote the code, and not by an expert. Every judgement is in [`bench/labels.json`](bench/labels.json) with its reason.

The “12 of 16” above is from before LeftOut was built. The 16 schemes were drawn by lot from those whose rules have exceptions. All 16 messages are in [`bench/first-look.json`](bench/first-look.json), with one misled person for each. LeftOut was later tuned on these schemes, so they are not part of the table.

To repeat the test with your own key: `npm run bench`, then `npm run bench:score`.

## What it can not do

- It can miss a rule or misread one. It helps the person who writes the message. It does not decide who gets anything.
- It was only tested on Indian public schemes, in English. Other languages are untested.
- It reads pasted text, not PDFs or pictures.
- If the official text you paste is old or incomplete, so is the answer.

Your text is sent to Google’s Gemini and is not stored or logged by LeftOut. On a free Gemini key, Google may use it to improve its products, so leave out anyone’s private details.

## Put it online

1. Import this repository on [Vercel](https://vercel.com/new). Leave every setting as it is: `public/` is the page and `api/read.js` is the only function.
2. Add an environment variable `GEMINI_API_KEY` with your key.
3. Deploy.

Each visitor can check 12 messages in ten minutes. The settings in `.env.example` change this.

## The code

No framework and no dependencies to run it.

| Where | What |
| --- | --- |
| `public/engine.js` | Makes up the people and tests them. No AI |
| `public/reader.js` | The three questions to the AI, and how the answers are checked and combined |
| `public/report.js`, `fixes.js`, `text.js` | Cards, lines to add, cutting text into sentences |
| `public/app.js`, `index.html`, `style.css` | The page |
| `public/examples.js` | The three saved examples |
| `api/read.js`, `server/` | Sends the three questions to Gemini, with a limit per visitor |
| `bench/` | The accuracy test: schemes, messages, results and every judgement |

```bash
npm test                                         # 64 tests, no AI needed
npm install && npx playwright install chromium   # only for the next one
npm run test:browser                             # 15 tests that click through the page
```

## Sources

- Scheme rules come from [myScheme](https://www.myscheme.gov.in), the Indian government’s scheme finder, through [this open dataset](https://github.com/Aryan-Pardeshi/gov-myscheme-dataset) (Apache 2.0). The copy may be out of date.
- The short messages were written by Gemini models. The people are made up.
- Fonts: [Khand](https://fonts.google.com/specimen/Khand) and [Hind](https://fonts.google.com/specimen/Hind), SIL Open Font License.
- The code was written with [Claude Code](https://claude.com/claude-code), an AI coding assistant.

MIT licence. This is a hackathon project, not official advice.
