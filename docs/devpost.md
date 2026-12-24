# Text for the Devpost page

Copy each part into the matching box on Devpost.

## Project name

LeftOut

## Elevator pitch

Finds the people your message would wrongly tell “you can apply”, before you press send.

## About the project

### Inspiration

People in my WhatsApp groups share short messages about schemes and scholarships. Some of these messages leave out important rules. If you trust such a message, you can lose a day and some money on papers, only to be turned away.

People use AI to write these messages too, and AI also leaves rules out. In a small test, Gemini Flash-Lite wrote 16 short messages about real Indian schemes that have exceptions. 12 of the 16 told someone “you can apply” when the rules say no.

That is why I made LeftOut. It finds the people a message would mislead, before the message is sent.

### What it does

Type the name of a scheme, and LeftOut fills in the official rules. Then paste the message you plan to send. LeftOut makes up people from the rules, sends each one to an “Apply here” counter, and compares two answers: what the message tells them, and what the rules say.

For everyone who gets a wrong answer, you see:

- who it is, such as “Asha had 70% attendance last year”
- the exact sentence in the rules
- one line to add to your message

Then you copy the fixed message and send it as you always do, for example on WhatsApp. LeftOut is like a spell checker: it never sends anything itself.

It also finds the opposite mistake: people who are told no when the rules say yes. If the AI is not sure, the page says “Check this one yourself” and shows why.

The rules of 523 Indian central government schemes are saved in it. For any other scheme you paste the rules yourself.

### How we built it

- **Two separate AI readings.** One turns both texts into small tests. The other is simply asked who would be misled.
- **Plain code in between.** It makes up people, changes one thing at a time, and tests them on both texts. There is no AI in this step.
- **A last AI check** looks at everyone they found, without knowing who found them. If it does not agree, the page does not call the answer wrong.
- **No invented quotes.** The AI can only point at sentence numbers. The page takes the quote from the official text itself.
- **A search that forgives spelling.** People type names the way they hear them. “pradhanmantri kishan yojna” still finds Pradhan Mantri Kisan Samman Nidhi.

The page is plain HTML, CSS and JavaScript with no framework. A small Node function sends the questions to Google’s Gemini. The code was written with Claude Code, an AI coding assistant.

### Challenges we ran into

Our first version did worse than simply asking the AI. In a practice test it found 27 of 39 missing rules, and a direct question found 34. The reason: a rule that the first reading wrongly marked as “already in the message” never got a second look. So the direct question became a second reading of its own, and a last check now looks at what both of them found.

The open copy of the scheme rules was damaged, too. “₹ 3,00,000” had become “₹ 3,00,0” and “00” on the next line, and words were stuck together. A wrong amount gives a wrong answer. So our script mends only spaces, line breaks, list marks and broken characters, and it stops if a letter or a number would change.

### Accomplishments that we’re proud of

- We took one rule out of the messages for 21 schemes. LeftOut finds 17 of the 21 missing rules and raises 2 false alarms. The same AI, simply asked, finds 16 and raises 11.
- Real texts showed us our own worst mistake: some lines that LeftOut suggested were wrong. We rebuilt the last check and tested both versions on 12 new texts. Before, 11 of 46 lines were wrong. Now it is 3 of 46.
- It asks for help less often. “Check this one yourself” came up 24 times when nothing was wrong. Now it is 3 times.
- We show the limits, too. The tests are small, and Claude judged the answers, not an expert. Every judgement is in the repository with its reason. The video shows the numbers of our first version (18 of 21).
- The page runs on plain code with nothing to install, and 125 automatic tests check it.

### What we learned

- One AI answer can look perfect and still miss a rule in the middle of a long text. Two different questions miss different things.
- Checking on made-up people is easy to understand. “Asha had 70% attendance” says more than “condition 7 is missing”.
- It is worth testing against the simplest method. That is how we found out that our first design was the wrong one.

### What’s next for LeftOut

- Test it with people who really send these messages, such as teachers and community workers
- Get the rules straight from the official pages, because the saved copy is from about 2024
- Test other languages, starting with Hindi
- Read PDFs and photos of notices

## Built with

javascript, node.js, html5, css3, gemini, vercel, playwright, claude-code

## Pictures

In `docs/images/`, already in the shape Devpost likes (3:2):

1. `cover.png` as the first picture
2. `1-result.png`
3. `2-wrongly-told-no.png`
4. `3-check-this-one-yourself.png`
5. `4-how-it-works.png`
6. `5-find-a-scheme.png`

## Links to add

- The live page: https://leftout-mu.vercel.app
- The GitHub repository: https://github.com/yogesh4216/leftout
- The video: https://youtu.be/o4qLIzOKmu0
