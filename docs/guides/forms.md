---
title: Building a test on your site
slug: forms
order: 48
section: Use a brain
persona: Building a test
for: Score a questionnaire on your website. You need the quiz add-on and permission to edit forms.
summary: Your questions, your scoring, your results
material:
  - from: Questions
    where: A form in Tally or Google Forms, or a document
    becomes: form
    how: Start a new form from the quiz starter and write them in under Questions
  - from: Points per answer
    where: A spreadsheet
    becomes: form
    how: Download points from Questions, fill them in, and bring them back in
  - from: Result texts and lines
    where: A spreadsheet or a document
    becomes: form
    how: Read your own file on the table they belong to
  - from: Your method for the report
    where: A document
    becomes: form
    how: Write it under Report, in your own words
  - from: Answers
    where: Wherever your old form kept them
    becomes: quiz-result
    how: Kept by the brain from the first visitor on
---

## How a form works

You need a Brain with a website, the quiz add-on and permission to edit forms. Before collecting personal information, decide who needs it and tell participants that **Brain admins can read their responses**. Test with fictional answers first.

A form is one entry in your brain. It holds the page a visitor sees, the questions, how the answers are scored, and what happens when they send it. Your site serves it at its own address, such as `/brand-test`, and every time someone takes it, the brain scores their answers, shows their result on the thanks page, and keeps what they answered as a **quiz result**. The brain does the scoring by your rules. The AI does not score.

A form that scores answers is served by the quiz add-on. If **New form** offers no quiz, ask whoever runs your brain to add it.

Exact steps: [Publishing integrations](../publishing-integrations.md#quizzes).

## Start a form

In Studio, open **Library → Forms** and choose **New form**. Pick **Quiz — scored questions with results**: two questions, two types and a thanks page that shows the result, ready for you to rewrite. **Empty form** starts from nothing.

Studio edits a form in parts, in the order a visitor meets them. Each part appears once the form has it:

| Part            | What it holds                                                                  |
| --------------- | ------------------------------------------------------------------------------ |
| **Start**       | The page's address, its name and the introduction before the first question    |
| **Types**       | The parts of the test and the types each one sorts a visitor into              |
| **Questions**   | The questions, step by step, and what each answer counts for                   |
| **Results**     | What a visitor reads about each type they get                                  |
| **Comparisons** | How results are read against each other, and the tables they use               |
| **Lines**       | One line for every pair of types a comparison looks up                         |
| **End**         | The button, the thanks page, the alert you get, and where the answers are kept |
| **Report**      | What the brain is told when it writes a report for the visitor                 |

**Save** checks the whole form. If something would break it on the site, the save is refused and the message takes you to the part and the place.

Exact steps: [Studio](../studio.md#library).

## Name the types

A test sorts a visitor into types: a brand type, a working style, an audience. Each kind of result is a part of the test, and each part has its own types. In **Types**, name each part and its types, and add or remove types. Parts that share their types, such as "who you are" and "who you reach", are shown side by side, each with its own names for them.

Below the types, say how each part decides when it is close: the question whose answer settles a tie, when to name a second type beside the first, when there is no clear result, and the type to give when no answer counts.

## Write the questions

**Questions** shows each step and question as the visitor answers them. Every answer shows what it counts for by name, such as "Brand type: The Cartographer +2". Pick the type from the list and change the points with − and +. Add, move and remove answers, questions and steps in place.

If you keep your points in a spreadsheet, **Download points** gives you a sheet with a row per answer and a column per type. Fill it in in any spreadsheet app, save it as CSV, and choose **Bring in points**. Studio lists every change next to the current value, and nothing changes until you choose **Apply**. A sheet that does not fit the form, such as one with an answer missing or a word where a number belongs, is refused whole, with every problem named.

## Write the results

**Results** holds what a visitor reads about each type, on the thanks page and in their report. **Lines** holds one line for every pair of types a comparison looks up, such as a brand type with an audience; pick a row to read its lines in full.

Both can come from a spreadsheet the same way as points: **Download texts** or **Download lines**, fill them in, and bring them back in. If your texts are already in a file of your own, in your own layout, choose **Read your own file** on that table instead. The brain reads a CSV, text or Markdown file and proposes what it found for that table. Review the changes, then **Apply** or **Discard**. Anything it could not place is listed under **Not placed**, with the reason.

## Compare results

**Comparisons** is for tests that read results against each other, not only one by one. A comparison can:

- say how alike two parts scored, from 0 to 100;
- look up a pair of results in a table and give its line;
- draw a profile from several parts on a set of axes.

Each comparison can have bands, such as "close", "apart" and "far apart", each starting from the value you set. The tables it uses are filled in here, or from a sheet with **Download values** and **Bring in values**. In a table of distances, each pair is entered once and holds for both directions.

Exact steps: [Publishing integrations](../publishing-integrations.md#quizzes).

## Try it

Choose **Try it** to open a panel beside the parts. Answer as a visitor would, or choose **Answer at random**. The brain scores the form as it is now, before you save, the way the site will: every part's result with each type's points, each comparison's value and band, and the line the visitor would get. Nothing is saved or sent.

Change a point or a table and try again. When your own worked examples come out right, save.

## The end and the report

**End** sets what happens when a visitor sends their answers: the label on the button, the thanks page and whether it shows their result, and whether you get an email for each one.

**Report** turns each result into a written report. Write your method in your own words: what to look at, what to say, in what order. The brain writes a report from each result by those instructions and emails it to a visitor who left their email, without you reading it first. Their reply comes to the address on your profile. Without a report, the visitor gets the thanks page only.

## A second language

Above the parts, the language switch shows **Original**, each language the form has, and **Add language**. In a language, every text shows the original over a box for its translation, and each part's tab counts what it has left to translate. Sheets and your own files are read in the language you are showing. The translated form is served at the same address under the language, such as `/zh-tw/brand-test`.

Exact steps: [Studio](../studio.md#library).

## Where answers go

Every test taken is a quiz result in **Library**, listed under its form, with the questions and answers as the visitor saw them and the results as shown. Changing the form later does not change results already kept. A result whose visitor left an email is also a to-do in **Inbox → Quiz results**, until you mark it **Done**.

Saved quiz results are **Restricted**: all Brain admins can read them, not just the form author. They are not listed on the public site or searched by the Brain's chat. The participant still sees their own result and may receive a report if configured.

Exact steps: [Studio](../studio.md#the-inbox).

## Check the live form

Review the introduction, scoring and result using **Try it**. Ask an admin to check the [site preview and publication](../studio.md#publish). Open the live form address signed out and verify the questions and privacy explanation. Don't submit real participant details as a test.

## A week later

Your test is on your site at an address you chose, scored by your own method. Each visitor got their result and, if you wrote a report method, a report in their inbox. Their answers are in your Library, one result each, with the ones who left an email waiting in your Inbox. When your method changes, you change the points or a table, try it, and save. The next visitor is scored by the new version.

Exact steps: [Publishing integrations](../publishing-integrations.md#forms).
