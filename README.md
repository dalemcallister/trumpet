# Trumpet

An Android app for learning songs on a B♭ trumpet. It shows each note's name, valves and air speed in time with the music, so reading sheet music isn't needed.

- `app/src/main/assets/www` is the app itself: plain HTML, CSS and JavaScript with no dependencies.
- `app/src/main/java` is a thin Android shell that shows it. It uses the internet only for the embedded YouTube player.

## Run

- Tests: `npm test`
- In a browser: `python3 -m http.server -d app/src/main/assets/www`
- Android build: `./gradlew assembleDebug`, which writes `app/build/outputs/apk/debug/app-debug.apk`

## Songs

Only public-domain tunes and original exercises are built in. For other songs, search the web for a MIDI file from inside the app (`FindActivity`), open a YouTube video in the app and tap the fingerings it shows, let the app listen through the microphone, or add a MIDI file. Sound is analysed as it arrives and never stored, and the notes stay on the phone. Don't commit copyrighted songs here.
