# Getting started with OpenCores

## Starting and stopping

Run `opencores start` to start the model server and the app, and `opencores open` to open the app in the browser at http://127.0.0.1:8790. `opencores stop` stops both. `opencores status` shows what is running and `opencores logs` prints the last lines of the logs.

## Where data lives

Chats, projects, tasks, pages, skills and knowledge are stored in a SQLite file in the `~/.opencores` folder, next to `config.json`. Settings has a "Delete all data" button that empties the database and keeps the configuration.

## Chats and projects

A project groups chats and can carry instructions that apply to every chat inside it. Pin the projects and chats you use most so they stay at the top of the sidebar. Search looks through chat titles and message text.
