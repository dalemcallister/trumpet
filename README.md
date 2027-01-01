# Trumpet

An Android app for learning songs on a B♭ trumpet. It shows each note's name, valves and air speed in time with the music, so reading sheet music isn't needed.

- `app/src/main/assets/www` is the app itself: plain HTML, CSS and JavaScript with no dependencies.
- `app/src/main/java` is a thin Android shell that shows it. It uses the internet only for the embedded YouTube player.

## Run

- Tests: `npm test`
- In a browser: `python3 -m http.server -d app/src/main/assets/www`
- Android build: `./gradlew assembleDebug`, which writes `app/build/outputs/apk/debug/app-debug.apk`

## Songs

Only public-domain tunes and original exercises are built in. For other songs, record music with the phone's microphone. The app works out the tune on the phone itself, using Spotify's Basic Pitch model (`vendor/`) and a small network that keeps only the trumpet (`tools/trumpet-model`), and keeps the notes but not the sound. You can also tap in the fingerings from a YouTube video or add a MIDI file. Don't commit copyrighted songs here.
