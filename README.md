# GATE DA Mock 1

A timed mock exam that runs in the browser, with scoring, explained answers and a weak-topic report. There is no server and no build step.

- `questions.js`: exam length, marks, questions, answers and explanations. Edit this file to change the paper.
- `app.js`, `calculator.js`, `style.css`: the exam screen and the result page.
- `vendor/katex`: KaTeX, used to show the maths.
- `v1`: the first version of the paper, kept so that older attempts and result links still open.

The exam shows aptitude first and then all other subjects in one fixed shuffled order. When you add, remove or move questions, change `PAPER.id` in `questions.js`, and raise the `?v=` numbers in `index.html` so browsers load the new files.

To run it on your computer, open `index.html`.

The answers are in `questions.js`, so anyone who looks at the source can find them.
