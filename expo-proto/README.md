# Kinbar Proto (Expo prototype, do not merge)

One native screen of Kinbar, the live workout, in React Native with Expo SDK 58, to compare with the HTML app.
Sample data only; nothing is saved.

```bash
cd expo-proto
npm install
npx expo start          # scan the QR code with Expo Go; add --tunnel if the phone is on another network
npx jest                # coach.js must match src/index.html
```

- `coach.js`: coaching rules copied verbatim from `src/index.html` (see the header for the only edits).
- `workout.js`: sample Push day, set logging, PRs, summary (pure functions, tested).
- `restNotify.js`: local "rest done" notification.
- `App.js`: the screens.
