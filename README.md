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

### 1. Empty project list

![Empty project list](docs/screenshots/empty_projects.jpeg)

Initial state of the app. The "My Projects" screen shows an empty state prompting the user to create their first project.

---

### 2. Project creation

![Project creation](docs/screenshots/project_creation.jpeg)

Project creation form. The user provides:

- **Title** — project name
- **Prompt** — free-form description of the idea (no format restrictions)
- **Language** — output language for all generated artifacts (e.g. `pt-BR`, `en-US`)
- **AI Provider** — provider to use for generation (cloud, local or any OpenAI-compatible API; see [Supported AI providers](#supported-ai-providers))
- **Model** — specific model from the selected provider

---

### 3. API key settings

![API key settings](docs/screenshots/settings.jpeg)

Global settings panel, "AI providers". Cloud providers each take their own API key; local servers (Ollama, LM Studio, llama.cpp, Jan, vLLM) take an editable URL, and any OpenAI-compatible endpoint can be added with a URL and an optional key. Keys stay on your machine and are never sent to external servers.

---

### 4. Generation in progress

![Generation in progress](docs/screenshots/main_project_pending.jpeg)

Project dashboard during artifact generation. Artifacts are processed sequentially, the screen updates automatically as each one completes:

1. Enhanced Context *(processing)*
2. Requirements Document *(pending)*
3. Project Plan *(pending)*
4. Project Scope *(pending)*
5. Project Architecture *(pending)*
6. Epics *(pending)*

---

### 5. Generation complete

![Generation complete](docs/screenshots/main_project_done.jpeg)

All artifacts generated successfully. Each card shows a **Done** badge and a **View** link. The **View Epics** and **Export** buttons become available once processing finishes.

---

### 6. Partial generation failure

![Partial generation failure](docs/screenshots/main_project_error.jpeg)

Partial failure scenario: the **Project Scope** artifact failed. The alert banner shows how many artifacts failed and offers two recovery actions — **Retry** (reprocesses with the same provider) and **Switch provider** (opens project settings).

---

### 7. Project settings — switching provider/model

![Project settings](docs/screenshots/select_model.jpeg)

Per-project settings modal, accessible at any time. Lets the user swap provider and model without leaving the project. Available actions:

- **Save** — persist the new configuration for future generations
- **Retry** — reprocess failed artifacts with the new provider
- **Regenerate all** — discard all artifacts and restart generation from scratch

---

### 8. Artifact view — Requirements Document

![Requirements Document](docs/screenshots/requirement.jpeg)

Requirements Document artifact view. Content is generated in Markdown and rendered in the UI. The example shows functional requirements grouped by theme (e.g. profile management, clinical workflows), each with detailed acceptance criteria.

---

### 9. Epic list

![Epic list](docs/screenshots/project_epics.jpeg)

Overview of all generated epics. Each card shows the epic name, a short description, and the generation status of its User Stories and BDD scenarios. The example produced 5 epics:

- Integration & Monitoring
- Identity & Access Management
- Clinical Scheduling Flow
- Financial & Engagement
- Clinical Data Management (EHR)

---

### 10. Epic detail — User Stories

![User Stories](docs/screenshots/epics_US.jpeg)

Epic detail with the **User Stories** tab active. Each story includes a title, description, acceptance criteria, and subtasks. The example shows the *Integration & Monitoring* epic with stories covering IoT device integration and scheduling/payment API connections.

---

### 11. Epic detail — BDD scenarios

![BDD scenarios](docs/screenshots/epics_BDD.jpeg)

Same epic detail with the **BDD** tab active. Given/When/Then scenarios are generated for each story, covering both happy paths and failure cases. The example shows scenarios for IoT Bridge integration: successful connection, invalid credentials, and polling with no active devices.

### 12. Video

https://github.com/user-attachments/assets/ff221b8b-78ce-4632-ad83-bd39543690d3

## Supported AI providers

| Where | Providers | What you configure |
| ----- | --------- | ------------------ |
| Cloud | OpenAI, Anthropic, Google Gemini, OpenRouter, OpenCode Zen (Chat Completions models), Groq, DeepSeek, Mistral, xAI | API key |
| Your machine | Ollama, LM Studio, llama.cpp (`llama-server`), Jan, vLLM | nothing (default URL), or another URL on your network |
| Any OpenAI-compatible API | Together, Fireworks, Azure OpenAI, LocalAI... | URL, and an API key if the server asks for one |

Models are listed from each provider's own `/models` endpoint, so new models show up without an app update. All providers speak the OpenAI-compatible Chat Completions API through `@tklsn/generation-core`.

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

**Build for production:**

```bash
pnpm run build          # nuxt generate + installers for the current platform
pnpm run app:dir        # unpacked app in release/, to try it without installing
```

**Release a new version:**

```bash
pnpm run release        # bumps version, generates changelog, pushes tag
```

Source lives in `app/` (Nuxt layout: `pages/`, `layouts/`, `plugins/`, `components/`, and `core/` for ports, adapters and services).

Pushing a tag triggers the CI workflow which builds and publishes binaries for all three platforms to GitHub Releases automatically.

## Tech stack

- [Electron](https://www.electronjs.org/) — desktop shell
- [Nuxt 5](https://nuxt.com/) (nightly, client-only: `ssr: false`, no server) + [Vue 3](https://vuejs.org/) + [TypeScript](https://www.typescriptlang.org/). Nuxt is the shared project base; the build is static. The Electron main process serves it over `app://deck/`.
- [Tailwind CSS v4](https://tailwindcss.com/) + [shadcn-vue](https://www.shadcn-vue.com/)
- [Dexie.js](https://dexie.org/) — local IndexedDB storage
- [electron-updater](https://www.electron.build/auto-update) — auto-updates via GitHub Releases

## Fonts

Bundled in `public/fonts/`, each with its license file:

- [Eudoxus Sans](https://stijndv.com/goodies/eudoxus-sans/) by Stijn de Vries, based on [Plus Jakarta Sans](https://github.com/tokotype/PlusJakartaSans). Copyright 2021 Stijn de Vries & The Plus Jakarta Sans Project Authors. [SIL Open Font License 1.1](public/fonts/EudoxusSans-OFL.txt).
- [Roboto Slab](https://fonts.google.com/specimen/Roboto+Slab) by Christian Robertson, distributed through [Fontsource](https://fontsource.org/fonts/roboto-slab). [Apache License 2.0](public/fonts/RobotoSlab-LICENSE.txt).

---

Built with ❤️ by The Koala Solution 🐨 in 🇧🇷
