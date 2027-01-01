# Trumpet model

Makes `app/src/main/assets/www/js/trumpet-model.json`, the small network that tells a trumpet from other instruments. Only needed to retrain it. These are working scripts, not part of the app.

1. In an empty folder, copy these scripts and install the samples with npm: `soundfont-for-samplers`, `generaluser`, `@coderline/alphatab` and the `tonejs-instrument-*-mp3` packages named in `lib.py`.
2. Unpack the `basic-pitch` Python wheel into `basic-pitch/`, and install `numpy scipy scikit-learn onnxruntime tinysoundfont` with pip. `ffmpeg` is also needed.
3. Save `train.tfrecord` and `validation.tfrecord` from `https://storage.googleapis.com/mt3/data/datasets/urmp/` as `urmp/t` and `urmp/v`. These are real players, from the University of Rochester's URMP dataset. **Its terms of use have not been confirmed: check them before publishing the app.**
4. Sampled bands: `python gen.py synth fl,tj,sv,gu 1 420`, with several seeds. Real players: `python gen_real.py train 1 1 fl,tj,sv,gu` and the same with `test`, with several seeds.
5. `python train.py trumpet-model.json 7 all 1 synth_*.npz real*.npz`.

`phone.py` imitates a song played by a speaker in a room and picked up by a phone. Leaving it out of the first version made that version miss most real trumpets.

## Results

Ten 12-second excerpts of real trumpet players, from five pieces kept out of training, with a sampled rhythm section added and heard through `phone.py`. They hold 200 trumpet notes. `python urmp.py` makes them.

| | Right | Wrong |
|---|---|---|
| Main tune, no trumpet model | 98 | 238 |
| First model, sampled trumpets only | 34 | 32 |
| This recipe, without those pieces or the `gu` sounds | 110 | 33 |

The shipped model is trained on everything, so it has no independent test. Other wind instruments are still often taken for a trumpet when there is no trumpet.
