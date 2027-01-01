# Trumpet model

Makes `app/src/main/assets/www/js/trumpet-model.json`, the small network that tells a trumpet from other instruments. Only needed to retrain it. These are working scripts, not part of the app.

1. In an empty folder, copy these scripts and install the samples with npm: `soundfont-for-samplers`, `generaluser`, `@coderline/alphatab` and the `tonejs-instrument-*-mp3` packages named in `lib.py`.
2. Unpack the `basic-pitch` Python wheel into `basic-pitch/`, and install `numpy scipy scikit-learn onnxruntime tinysoundfont` with pip. `ffmpeg` is also needed.
3. Make training mixes: `python gen.py tr fl,tj,sv,gu 1 300`, several times with different seeds. Make test mixes: `python gen.py te gu 9 90`.
4. `python train.py 9 64 1e-2`, then `python export.py`.

Tested with one sound library (`gu`) kept out of training, on 22 fresh mixes: about 75% of the trumpet's notes were found with 11 wrong notes, against 177 wrong notes without the model. The shipped model is trained on all four libraries.
