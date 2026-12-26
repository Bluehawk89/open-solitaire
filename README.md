# Open Solitaire

**A beautiful, free, open-source solitaire collection.**

Open Solitaire is being built as a modern, offline-first home for classic solitaire games. The first game is **Klondike**. The long-term goal is a polished Windows application, with other desktop platforms considered after the Windows experience is dependable.

 > **Project status: Early development.** The game is playable and CI produces a temporary Windows installer for testing. A published, supported release is not available yet.

## What we're building

- Familiar green felt, elegant cards, and restrained gold accents
- Klondike first, followed by games such as Spider, FreeCell, TriPeaks, Pyramid, and Yukon
- Undo and redo, hints, save and resume, statistics, themes, and card backs
- Keyboard support, scalable cards, high contrast, reduced motion, and left-handed layout
- Offline-first play with no account or internet connection required

## Principles

- Free forever; open source under **GPL-3.0-or-later**
- No advertising, tracking, telemetry, subscriptions, or paywalls
- No mandatory account and no required network connection
- Local-first storage; player data stays on the device
- Accessibility and clear privacy practices are core requirements

## Development status

| Area | Status |
| --- | --- |
| Project foundation and policy documents | In progress |
| Klondike game engine and rules | In progress |
| Playable interface | In progress |
| Windows desktop packaging | CI build available for testing |
| Installer packaging | Builds successfully in CI; Windows user testing is ongoing |
| Additional solitaire games | Planned |

Features will only be marked complete after they are implemented and tested. A temporary Windows installer is produced by GitHub Actions for testing. It is not yet a published release or a guarantee of full Windows compatibility.

## Technology

- **Interface:** React, TypeScript, and Vite.
- **Desktop shell:** Wails v3, with a Go application entry point.
- **Game logic:** a standalone TypeScript Klondike engine with automated rule tests.
- **Windows builds:** GitHub Actions builds the frontend and native Windows executable. Installer packaging is being validated separately.

The game engine is kept separate from the desktop shell so the rules can be tested independently and the application can evolve across desktop platforms.

## AI transparency

AI tools assist with drafting and implementation. Significant AI-assisted contributions will be documented, and code will be reviewed and tested before being treated as accepted project work. See [AI_DISCLOSURE.md](AI_DISCLOSURE.md).

There are no in-game AI features planned. The game does not need to send player data to an AI service.

## Getting started

Development instructions will be expanded as the project foundation is completed. You do not need to install developer tools to use a future release installer.

## License

Open Solitaire is licensed under the [GNU General Public License v3.0 or later](LICENSE).

---

*Built for people who just want to enjoy solitaire.*
