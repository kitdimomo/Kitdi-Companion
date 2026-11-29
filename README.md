# Tankkeeper

Tankkeeper is a personal aquarium record book. This version stores everything in IndexedDB in the browser you have open. It does not upload records and it does not sync them to another device or browser.

## Run locally

Requirements: Node.js 22 or newer.

```bash
npm install
npm run dev
```

The dev server listens on port 43123. Open [http://127.0.0.1:43123](http://127.0.0.1:43123).

```bash
npm run build
npm run typecheck
npm test
npm run lint
```

## Where data is stored

Records, settings, and any photos included in a backup live in an IndexedDB database named `tankkeeper` for this site. Refreshing the page or closing the browser does not clear it. Clearing site data, using a different browser, or opening a private window does. Nothing in this version sends the aquarium to a server.

Settings can export a versioned JSON backup. Import checks the file and shows a preview first. Restore replaces the records on this device only after you confirm it, and it does not merge them in silence.

Measurements are litres, centimetres, and Celsius. Timestamps are stored in UTC and shown in Africa/Johannesburg unless you save another timezone.

## Where to read next

- [Architecture](docs/ARCHITECTURE.md) — how records, history, and the storage seam stay apart.
- [This version](docs/ROADMAP.md) — what the shell includes, and what it deliberately leaves out.

## License

MIT. Copyright 2026 Ro Cat.
