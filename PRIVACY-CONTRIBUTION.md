# Contributing practice exercises: what is sent, and what never is

> **Draft written by engineers. It has not been reviewed by a lawyer and must be reviewed before launch.**
> For the lawyer: no contact address is offered for privacy questions or deletion (the owner's decision);
> deletion is requested from the app itself. Please confirm whether the applicable law requires one.

OpenCores can send some of the work your model does while it learns to the OpenCores project, so that the
next versions of the Core models can be trained on it. This is called **contribution**. This page explains,
in plain words, what that means. The technical design is in `learn/CONTRIBUTION.md`.

## It is off unless you say yes

- At first start, right after the question about learning, the app asks once whether you want to
  contribute. Nothing is chosen for you. If you say no, or never answer, nothing is sent.
- You can change your answer at any time: **Learning page → Help improve Core**, or
  `opencores learn contribute on|off` in a terminal.
- Until the OpenCores project runs its server, nothing is sent even if you say yes. The Learning page tells
  you when that is the case.

## What is sent

**Level 1 (what "yes" means).** While it learns, Core writes small programming exercises for itself from a
fixed list of topics that ships with the app, writes tests for them, solves them several times, and checks
the solutions by running them. Only exercises that pass these checks can be sent. For each one:

- the exercise text, its tests and the checked solution;
- the other attempts at solving it, whether each passed, and for failed ones only the *name* of the error
  (for example `AssertionError`), not the error output;
- how well the tests catch mistakes (a "mutation score") and how many attempts passed;
- which model and which learned version of it made the exercise, and the app and engine versions.

These exercises are written by the model from the shipped topic list. They do not contain your chats,
your files or your requests.

**Level 2 (a separate switch, off unless you turn it on).** Some practice exercises are made from code you
ran in the app (for example, a task you asked for whose Python code ran and passed), or may come from them.
They are rewritten by the model as new, self-contained exercises. If you turn Level 2 on, those can be sent
too, after the checks below. Level 2 is never turned on by the first-start question.

## What is never sent

Your conversations; your files and their names or paths; your projects or repository names; your
environment variables, passwords, keys or tokens; the contents of your library and personal packs; anything
from the emergency packs or what you asked them; information about how, when or how much you use the app.
Also never sent: the exercises your computer keeps aside to test new versions of the model.

## The checks on your computer, before anything is sent

Every exercise, at both levels, is checked on your computer. If anything in it looks like one of the
following, **the whole exercise is not sent** (it is not edited or blanked out, it is dropped):

- keys, tokens, passwords, private keys, or long random-looking strings;
- e-mail addresses, phone numbers;
- file paths that point to a home folder, your computer's user name, the words of your name as set on your
  computer account, or your computer's name;
- web or network addresses (host names, IP addresses), except example addresses;
- anything that is not a plain programming exercise (for example code that reads files, starts programs or
  uses the network), or anything too long.

For Level 2, an exercise is also not sent if it repeats 8 or more words or pieces of code in a row from
your original request or code, or if the app cannot find your original request to compare it with.

**What these checks cannot do:** they find things that have a recognisable shape. They cannot recognise
every private detail written in plain words, such as the name of a client, a product or a medical
condition. That is why Level 2 is separate and off by default, and why you can look before sending.

## Seeing what is sent

- **See exactly what would be sent** (Learning page, or `opencores learn contribute preview`) shows the exact
  text of the next upload. Nothing is sent by looking.
- **What was sent** (Learning page, or `opencores learn contribute log full`) shows every upload this
  computer made, with its exact text. The record is kept on your computer in
  `~/.opencores/contribute/sent.jsonl`.

## Who you are to the project

There is no account and no e-mail. Your app makes a random key the first time it sends something. Uploads
are signed with that key, so the project can tell that a group of exercises came from the same
installation (to stop or remove bad data) and so that only you can ask for that installation's data to be
deleted. The project does not know who owns a key.

- **New random id** (Learning page, or `opencores learn contribute rotate`) replaces the key. Later uploads
  cannot be linked to earlier ones.
- The project's server sees your internet address when your app connects, as every server does. It keeps
  it only in memory, to limit how often one address can send, and forgets it within a day. It is not written
  to disk or to logs.

## How to stop, and how to delete

- **Stop:** switch contribution off. Nothing more is sent. Exercises waiting to be sent are discarded.
- **Delete:** **Delete what I sent** (Learning page, or `opencores learn contribute forget`). This switches
  contribution off, sends the project a deletion request signed with your key (and with each earlier key,
  if you replaced it), and deletes the local record and keys. If the server cannot be reached, the app keeps
  the request and sends it again automatically. Deletion is requested this way, from the app; there is no
  e-mail or postal address for it, because the project does not know who you are: the signed request is
  what proves that the exercises are yours.
- On the project's side, deletion removes your exercises from the stored data and from every future
  version of the dataset, and from earlier versions the project still keeps. Two honest limits: **a model
  already trained with your exercises cannot unlearn them**, and **copies of a dataset version already
  published cannot be recalled**.

## What the project does with what you send

The project's server does not trust anything it receives. It runs every exercise again, in an isolated
sandbox with no network, and keeps only exercises that pass. It checks that no exercise matches the tests
used to measure the models, so that contributed data is never evaluation data. Kept exercises become part
of a dataset used to train future Core models, with a record of which installation (as a scrambled code, not
your key) and which model they came from.

## Licence

Exercises you send are given under the same licence as the published OpenCores dataset, so that anyone can
use them on the same terms as the rest of the dataset.

---

## Consent text shown in the app

English (keys `contribute.askTitle`, `contribute.askBody`, `contribute.askYes`, `contribute.askNo`,
`contribute.askLater`, `contribute.licence`; the other 13 interface languages use the same keys in
`lib/i18n/locales/`):

> **Help improve the Core models?**
> While it learns, Core writes practice exercises and checks them by itself. You can let this computer send
> those checked exercises to the OpenCores project, to help train the next versions of the models.
>
> What is sent: exercises, tests and solutions that Core made itself, and which model made them. Never sent:
> your chats, files, code, library, or anything about how you use the app. No account, no email.
>
> It stays off unless you say yes.
>
> [No] [Yes, send checked exercises]
>
> You can change this, see what would be sent, or delete what was sent at any time on the Learning page.
> Exercises you send are shared under the same licence as the published OpenCores dataset.

Español:

> **¿Ayudar a mejorar los modelos Core?**
> Mientras aprende, Core escribe ejercicios de práctica y los comprueba por sí mismo. Puedes dejar que esta
> computadora envíe esos ejercicios comprobados al proyecto OpenCores, para ayudar a entrenar las próximas
> versiones de los modelos.
>
> Qué se envía: ejercicios, pruebas y soluciones que hizo Core, y qué modelo los hizo. Nunca se envía: tus
> chats, archivos, código, biblioteca, ni nada sobre cómo usas la app. Sin cuenta, sin correo.
>
> Queda apagado salvo que digas que sí.
>
> [No] [Sí, enviar ejercicios comprobados]
>
> Puedes cambiarlo, ver qué se enviaría o borrar lo que se envió cuando quieras, en la página Aprendizaje.
> Los ejercicios que envíes se comparten con la misma licencia que el conjunto de datos publicado de OpenCores.
