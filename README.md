# Automata Lab

An interactive, guided course on finite automata, following chapter 1 ("Regular languages") of
Michael Sipser's *Introduction to the Theory of Computation*.

**Live:** https://automata-lab.carusogiorgio602.workers.dev

## What's inside

- **Course** – 12 lessons, from "what is a finite automaton?" to the pumping lemma. Each lesson
  explains one idea, shows a live machine you can step through, and ends with graded tasks:
  multiple-choice questions, accept/reject predictions, DFA/NFA building in a visual editor,
  regular expressions, the subset-construction table, GNFA state elimination, and a
  pumping-lemma game against an opponent that always picks the hardest split.
- **Practice** – 21 extra problems. Wrong answers come back with the shortest string your
  machine or expression gets wrong, and you can watch your machine run on it.
- **Lab** – a free workbench: draw machines or type commands (`run`, `tree`, `todfa`, `gnfa`,
  `rip`, `toregex`, `minimize`, `union`, `product`, `equiv`, `pump`, …).
- **Glossary** – the vocabulary of the chapter.

Progress and machines are stored in the browser (`localStorage`); there is no backend.

## How it works

Plain HTML, CSS and JavaScript, no build step and no dependencies at runtime.

| File | Role |
| --- | --- |
| `public/js/engine.js` | DFA/NFA/GNFA engine: simulation, ε-closure, subset construction, Thompson-style regex → NFA (Lemma 1.55), GNFA ripping (Lemma 1.60), product, minimisation, equivalence with shortest counterexample, pumping split |
| `public/js/diagram.js` | state-diagram rendering, automatic layout, the visual editor |
| `public/js/widgets.js` | lesson widgets and graded tasks |
| `public/js/lessons.js` | lesson content, practice problems, glossary |
| `public/js/lab.js` | the Lab console |
| `public/js/app.js` | routing and pages |

Answers are graded by language equivalence: the submitted machine or expression and a reference
regular expression are both turned into DFAs and explored in parallel until they disagree.

## Run locally

```sh
cd public && python3 -m http.server 8000
```

## Deploy

Served as an assets-only Cloudflare Worker:

```sh
npm install
npx cf deploy
```

## License

Code: MIT (see `LICENSE`). The lessons are original text; examples and theorem numbers refer
to Sipser's book, which is not included.
