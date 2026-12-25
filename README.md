# GATE DA Mock Exams

Timed mock exams that run in the browser, with scoring, explained answers and a weak-topic report. There is no server and no build step.

- `papers/`: one file per mock, with its length, marks, questions, answers and explanations.
- `app.js`, `calculator.js`, `style.css`: the start page, exam screen and result page.
- `v1`: the first version of Mock 1, kept so that attempts and result links made with it still open.
- `vendor/katex`: KaTeX, used to show the maths.

To run it on your computer, open `index.html`.

## Add a mock

1. Copy `papers/mock-1.js` to `papers/mock-2.js`. Change the `id`, `title` and questions, and delete the `earlier` line.
2. Add a `<script>` line for it in `index.html`, below the one for Mock 1.

The first subject group (aptitude) comes first in the exam. The other subjects are shuffled into one fixed order.

## Change a mock

Raise the `?v=` numbers in `index.html` so browsers load the new files. Fixing a typo is safe. If you add, remove or move questions, or change their marks, also give the mock a new `id`. Results saved under the old `id` are then no longer listed.

## Where results are kept

Results and exams in progress are saved in the browser that took the exam (`localStorage`). A result link holds the answers inside the link itself.

The answers to every mock are in `papers/`, so anyone who looks at the source can find them.
