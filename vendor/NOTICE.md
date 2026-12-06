# Third-party parts of the built-in voice

These files are copied unchanged from their published packages and served from this site.

| File | What it is | Version | License |
| --- | --- | --- | --- |
| `ort.wasm.bundle.min.mjs`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm` | ONNX Runtime Web, runs the speech model (https://github.com/microsoft/onnxruntime) | 1.22.0 (npm `onnxruntime-web`) | MIT, Copyright (c) Microsoft Corporation (text below) |
| `phonemizer.js` | phonemizer.js, turns words into speech sounds (https://github.com/xenova/phonemizer.js) | 1.2.1 (npm `phonemizer`) | Apache-2.0 (`LICENSE-Apache-2.0.txt`) |
| (inside `phonemizer.js`) | eSpeak NG, compiled to WebAssembly (source: https://github.com/espeak-ng/espeak-ng) | as bundled in phonemizer.js 1.2.1 | GPL-3.0-or-later (`LICENSE-GPL-3.0.txt`) |
| `../voice/model-*.bin` | Kokoro-82M v1.0 speech model, 8-bit, split into four parts (https://huggingface.co/hexgrad/Kokoro-82M; ONNX export from https://github.com/thewh1teagle/kokoro-onnx) | v1.0 int8 | Apache-2.0 |
| `../voice/heart.bin` | Kokoro's "af_heart" voice style | v1.0 | Apache-2.0 |
| `../tts-worker.js` (parts) | Text clean-up and sound fixes adapted from kokoro-js (https://github.com/hexgrad/kokoro/tree/main/kokoro.js) | 1.2.1 | Apache-2.0 |

## ONNX Runtime (MIT)

MIT License

Copyright (c) Microsoft Corporation

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
