# Trumpet

An Android app for learning songs on a B♭ trumpet. It shows each note's name, valves and air speed in time with the music, so reading sheet music isn't needed.

- `app/src/main/assets/www` is the app itself: plain HTML, CSS and JavaScript with no dependencies.
- `app/src/main/java` is a thin Android shell that shows it. The app needs no internet access.

## Run

- Tests: `npm test`
- In a browser: `python3 -m http.server -d app/src/main/assets/www`
- Android build: `./gradlew assembleDebug`, which writes `app/build/outputs/apk/debug/app-debug.apk`

## Songs

Only public-domain tunes and original exercises are built in. For other songs, add a MIDI file from the phone. Don't commit copyrighted songs here.
