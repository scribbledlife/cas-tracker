# CAS Tracker

Run it (from this folder):

    npm run build     (first time, and after code changes)
    npm start

Open http://127.0.0.1:3000. Stop with Ctrl+C.

- All data is in `data/`: the database in `data/db`, uploaded files in `data/files`. Do not move it into OneDrive.
- Back up: stop the app, then `npm run backup -- "E:\cas-backups"`. Without a path it goes to `backups/` on this computer.
- Restore: stop the app, replace `data/` with the contents of a backup folder.
- Mission Architect and Scout Terminal (optional AI): copy `.env.example` to `.env.local`, add a Gemini API key, restart. Scout uses Google Search, which needs billing turned on for the key.
- Tests: `npm test`
