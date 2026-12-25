# D.E.C.K — Design, Engineering, Concept Kit

A desktop app that turns a project idea into a complete specification deck — requirements, architecture, epics, user stories, and design canvas — powered by AI.

## What it does

You describe an idea. D.E.C.K. uses AI to generate:

- **Requirements document** — functional and non-functional requirements
- **Project scope** — in/out-of-scope items and assumptions
- **Architecture** — component breakdown and technical decisions
- **Project plan** — tasks, deliverables and milestones
- **Epics & user stories** — with acceptance criteria and BDD scenarios (Given/When/Then)

  Everything is stored locally via IndexedDB — no cloud account required.

## How it works

The interface is currently in Portuguese (pt-BR). The project data in these screenshots is made up.

### 1. First run

![First run](docs/screenshots/empty_projects.jpeg)

With no projects yet, the app asks for two things: which AI to use (a local Ollama or LM Studio is detected automatically) and the idea. Existing `.deck.json` files can be imported here.

---

### 2. New idea

![New idea](docs/screenshots/project_creation.jpeg)

Describe the idea in your own words. The title is optional (the AI suggests one), you pick the language of the documents, and the detected AI can be changed with **Trocar**.

---

### 3. AI providers

![AI providers](docs/screenshots/settings.jpeg)

Local and cloud providers on the left, one panel on the right: API key or URL, default model for new projects and a connection test. In the desktop app keys are encrypted with the OS keychain and are only sent to the provider chosen for a generation.

---

### 4. Generation in progress

![Generation in progress](docs/screenshots/main_project_pending.jpeg)

Inside a project the sidebar is the pipeline: enhanced context, requirements, plan, scope, architecture and epics, each with its status. Documents can be read while the next ones are generated, and generation can be stopped.

---

### 5. Projects

![Projects](docs/screenshots/projects.jpeg)

Each project is a card with the progress of the six steps, status, provider and date. Search, filter, import, and export or delete from the card menu.

---

### 6. Documents

![Documents](docs/screenshots/main_project_done.jpeg)

Each artifact is a reading page with a table of contents, copy, download as Markdown and previous/next. From the project menu you can regenerate a single document, the epics, or an epic's BDD scenarios or user stories. Regenerating a document or the epics also erases and regenerates everything after it.

---

### 7. Requirements document

![Requirements document](docs/screenshots/requirement.jpeg)

Functional and non-functional requirements with identifiers and priority.

---

### 8. When a step fails

![When a step fails](docs/screenshots/main_project_error.jpeg)

The reason and the next step in one place. What was already generated stays saved, and **Tentar de novo** continues from where it stopped.

---

### 9. Switching model

![Switching model](docs/screenshots/select_model.jpeg)

Change the project's provider or model and continue, only save, or regenerate everything (which replaces all documents and epics).

---

### 10. Epics

![Epics](docs/screenshots/project_epics.jpeg)

One row per epic with its number of user stories and scenarios; the epics also appear in the sidebar.

---

### 11. User stories

![User stories](docs/screenshots/epics_US.jpeg)

Stories open one at a time, with acceptance criteria and subtasks.

---

### 12. BDD scenarios

![BDD scenarios](docs/screenshots/epics_BDD.jpeg)

One block per Given/When/Then scenario, and the whole set can be copied as a `.feature` file.

---

### Video

Recorded with the previous interface.

https://github.com/user-attachments/assets/ff221b8b-78ce-4632-ad83-bd39543690d3

## Supported AI providers

| Where | Providers | What you configure |
| ----- | --------- | ------------------ |
| Cloud | OpenAI, Anthropic, Google Gemini, OpenRouter, OpenCode Zen (see note below), Groq, DeepSeek, Mistral, xAI | API key |
| Your machine | Ollama, LM Studio, llama.cpp (`llama-server`), Jan, vLLM | nothing (default URL), or another URL on your network |
| OpenCode on this machine | A running `opencode serve --cors app://deck`, already signed in to OpenCode | server password (default URL `http://127.0.0.1:4096/`) |
| Any OpenAI-compatible API | Together, Fireworks, Azure OpenAI, LocalAI... | URL, and an API key if the server asks for one |

Models are listed from each provider's own `/models` endpoint, so new models show up without an app update. All providers speak the OpenAI-compatible Chat Completions API through `@tklsn/generation-core`, except OpenCode on this machine, which uses the server's experimental text generation endpoint (no streaming).

Note: calling OpenCode Zen directly currently fails inside the desktop app because of a CORS preflight on the service side. Use OpenCode on this machine instead.

Each provider has two generation settings in the Settings page. **Mode** is `default` (one document per request) or `compact` (one field per request, useful for small local models; local servers get a 2048-token output limit in this mode). **Parallel epic steps** (1 to 8) sets how many epics are generated at once: local servers, custom URLs and OpenCode default to 1, the others to 4.

Bring your own API key. Keys are encrypted with the OS keychain via Electron's `safeStorage`.

## Download

Pre-built binaries are available on the [Releases](https://github.com/tklsn/deck/releases) page.

| Platform      | File               |
| ------------- | ------------------ |
| Linux         | `.AppImage`        |
| macOS         | `.dmg`             |
| Windows x64   | `-Setup.exe`       |
| Windows ARM64 | `-arm64-Setup.exe` |

The app checks for updates automatically on startup and notifies you when a new version is available.

> **macOS note:** The app is currently unsigned. On first launch, right-click the `.app` and choose **Open** to bypass the Gatekeeper warning.

## Development

**Requirements:** Node `^22.22`, `^24.15` or `>=26` (Nuxt 5), pnpm 10

Generation runs on [`@tklsn/generation-core`](https://github.com/tklsn/generation-core), a private package in GitHub Packages. To install it you need a GitHub token with `read:packages` in your user `~/.npmrc` (the project `.npmrc` only points the `@tklsn` scope to GitHub):

```
//npm.pkg.github.com/:_authToken=<your token>
```

```bash
pnpm install
pnpm run electron:dev   # Nuxt dev server + Electron, with hot-reload
pnpm run dev            # same app in the browser (no Electron, so no safeStorage)
pnpm test               # generation + IndexedDB tests (mocked AI provider)
```

Projects can be exported and imported as versioned JSON (**Exportar projeto** on the project page, **Importar projeto** on the project list). The same file is the base for sending a project to Sofia.

Foz can also open a project straight in the installed app through `deck://import?file=<percent-encoded absolute path>`. The app shows the path and asks before importing; only local `.deck.json` files are accepted. On Linux the AppImage has to be integrated into the desktop first (e.g. with AppImageLauncher or Gear Lever).

**Build for production:**

```bash
pnpm run build          # nuxt generate + installers for the current platform
pnpm run app:dir        # unpacked app in release/, to try it without installing
```

**Release a new version:**

```bash
pnpm run release        # on main: bumps version, generates changelog, pushes commit and tag
```

Source lives in `app/` (Nuxt layout: `pages/`, `layouts/`, `plugins/`, `components/`, and `core/` for ports, adapters and services).

Pushing a tag triggers the CI workflow which builds and publishes binaries for all three platforms to GitHub Releases automatically.

## Tech stack

- [Electron](https://www.electronjs.org/) — desktop shell
- [Nuxt 5](https://nuxt.com/) (nightly, client-only: `ssr: false`, no server) + [Vue 3](https://vuejs.org/) + [TypeScript](https://www.typescriptlang.org/). Nuxt is the shared project base; the build is static. The Electron main process serves it over `app://deck/`.
- [Tailwind CSS v4](https://tailwindcss.com/) + [Fobos](https://github.com/tklsn/fobos) components
- [Dexie.js](https://dexie.org/) — local IndexedDB storage
- [electron-updater](https://www.electron.build/auto-update) — updates via GitHub Releases: automatic on Windows and Linux; on macOS the app is not signed with a Developer ID, so the sidebar only links to the new version

## Fonts

Bundled in `public/fonts/`, each with its license file:

- [Eudoxus Sans](https://stijndv.com/goodies/eudoxus-sans/) by Stijn de Vries, based on [Plus Jakarta Sans](https://github.com/tokotype/PlusJakartaSans). Copyright 2021 Stijn de Vries & The Plus Jakarta Sans Project Authors. [SIL Open Font License 1.1](public/fonts/EudoxusSans-OFL.txt).
- [Roboto Slab](https://fonts.google.com/specimen/Roboto+Slab) by Christian Robertson, distributed through [Fontsource](https://fontsource.org/fonts/roboto-slab). [Apache License 2.0](public/fonts/RobotoSlab-LICENSE.txt).

---

Built with ❤️ by The Koala Solution 🐨 in 🇧🇷
