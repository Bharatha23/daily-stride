# Daily Stride

Habits, daily goals and running in one browser app (PWA). No account, no server, no AI. Data stays in your browser (IndexedDB).

## Run locally
Needs Node 22 or newer.

    npm install
    npm run dev        # development
    npm run build      # output in dist/
    npm run preview

## Put it online (needed for phone install, offline use and GPS: all require HTTPS)
**GitHub Pages:** push this folder to a repository's `main` branch, then in Settings > Pages set Source to "GitHub Actions". The included workflow tests, builds and publishes. Your address is `https://<user>.github.io/<repo>/`. A public repository shows the code, never your data.

**Any static host:** upload the contents of `dist/`.

## Use on Android and laptop
Open the address in Chrome. On Android: menu > Add to Home screen. On a laptop: the install icon in the address bar. Open it once online; after that it works offline.

## Backup, restore and moving between devices
Settings > Export backup (JSON). On the other device: Settings > choose the file > Merge or Replace. Phone and laptop do **not** sync. Clearing site data erases everything, so export weekly. CSV exports are for spreadsheets and cannot be re-imported.

## Scores
- **Daily performance:** daily goals share 100 points by weight (partial credit can be switched off).
- **Habit score:** positive habits share 100 points, minus penalties for limits you exceed. With only limits, it starts at 100.
- **Running score:** planned sessions done in 14 days (70%) and progress to your main goal (30%). Without a plan, run days in the last 7.
- **Overall:** weighted average, default 50/30/20. A score without data is left out. Untracked days have no score.

Past days keep the targets and weights saved with them. The running score is recalculated from your runs and goals, so editing or deleting a goal can change it for past days.

## Limitations
- GPS stops or becomes unreliable when the screen locks, you switch apps, or you open another screen in this app. **Not tested on a real Android phone.**
- Reminders fire only while the app is open. Use the calendar export for reliable alerts. Calendar reminders have not been tested on a phone.
- Predictions, training plans and tips are simple rules, not coaching or medical advice.
- Online map tiles are off by default; turning them on sends the viewed map area to OpenStreetMap.

## Testing
    npm test                 # calculations
    npm run build && npm run test:e2e   # browser tests; needs Playwright with Chromium

### Check on your phone
1. Start a GPS run outdoors, walk 200 m with the screen on, and compare with a known distance.
2. Lock the screen for 2 minutes while walking, unlock, and see how much distance was lost.
3. Turn on flight mode and reopen the app.
4. Close Chrome completely, reopen, and confirm your entries are there.
