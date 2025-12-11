//
// server.js — CLEAN EDM FFT PIPELINE (Reset Build)
//

const express = require("express");
const cors = require("cors");
const path = require("path");
const { exec } = require("child_process");
const WebSocket = require("ws");
const mic = require("mic");
const { fft, util: fftUtil } = require("fft-js");

// ----------------------------------------------------
// App setup
// ----------------------------------------------------
const app = express();
app.use(cors());

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// Apple Music JSON
app.get("/current", (req, res) => {
  exec(
    "osascript getCurrentTrack.scpt",
    { maxBuffer: 10 * 1024 * 1024 },
    (err, stdout) => {
      if (err) return res.json({ playing: false });
      try {
        return res.json(JSON.parse(stdout.trim()));
      } catch {
        return res.json({ playing: false });
      }
    }
  );
});

// ----------------------------------------------------
// WebSocket (FFT out)
// ----------------------------------------------------
const RTA_PORT = 8081;
const wss = new WebSocket.Server({ port: RTA_PORT });
function broadcast(bands) {
  const msg = JSON.stringify({ bands });
  for (let c of wss.clients)
    if (c.readyState === WebSocket.OPEN) c.send(msg);
}

// ----------------------------------------------------
// CLEAN FFT PIPELINE — EDM-STYLE
// ----------------------------------------------------
const FFT_SIZE = 4096;

// Clean EDM split
const LOW_BARS  = 20;  // 30–110 Hz
const MID_BARS  = 20;  // 110–1200 Hz
const HIGH_BARS = 20;  // 1200–16000 Hz

const NUM_BARS = LOW_BARS + MID_BARS + HIGH_BARS;

let sampleBuffer = [];
let lastBands = new Array(NUM_BARS).fill(0);
let gotAudio = false;

try {
  const micInstance = mic({
    rate: "44100",
    channels: "2",
    device: "default",
    fileType: "raw",
    bufferSize: 256,
    debug: false
  });

  const stream = micInstance.getAudioStream();

  // Stereo → mono
  stream.on("data", (data) => {
    gotAudio = true;

    for (let i = 0; i < data.length; i += 4) {
      const L = data.readInt16LE(i) / 32768;
      const R = data.readInt16LE(i + 2) / 32768;
      sampleBuffer.push((L + R) * 0.5);
    }

    // Process FFT chunks
    while (sampleBuffer.length >= FFT_SIZE) {
      const frame = sampleBuffer.slice(0, FFT_SIZE);
      sampleBuffer = sampleBuffer.slice(FFT_SIZE);

      const ph = fft(frame);
      const mags = fftUtil.fftMag(ph);
      const half = mags.slice(0, mags.length / 2);

      const RATE = 44100;
      const BINS = half.length;

      function hzToBin(hz) {
        return Math.floor((hz / (RATE / 2)) * BINS);
      }

      let bands = [];
      let lastBin = 0;

      function addRegion(bars, minHz, maxHz, log = true) {
        for (let i = 0; i < bars; i++) {
          const r0 = i / bars;
          const r1 = (i + 1) / bars;

          const startHz = log
            ? minHz * Math.pow(maxHz / minHz, r0)
            : minHz + (maxHz - minHz) * r0;

          const endHz = log
            ? minHz * Math.pow(maxHz / minHz, r1)
            : minHz + (maxHz - minHz) * r1;

          let s = hzToBin(startHz);
          let e = hzToBin(endHz);

          if (s < lastBin) s = lastBin;
          if (e <= s) e = s + 2;
          if (e > BINS) e = BINS;

          lastBin = e;

          let sum = 0, count = 0;
          for (let k = s; k < e; k++) {
            sum += half[k];
            count++;
          }
          bands.push(count ? sum / count : 0);
        }
      }

      // CLEAN EDM REGIONS
      addRegion(LOW_BARS,  5,   80, true); // KICK ZONE (linear)
      addRegion(MID_BARS,  80, 700, false);  // SNARE / BODY
      addRegion(HIGH_BARS, 700,16000,false);  // AIR / BRIGHTNESS

      // -------------------------------------------------------------------
      // EDM shaping (simple, punchy, predictable)
      // -------------------------------------------------------------------
      const INPUT_GAIN = 0.018; // EDM-friendly
      const DYNAMIC = 0.45;     // <1 punchy, >1 smoother

      const shaped = bands.map(v => {
        let x = v * INPUT_GAIN;    // gain
        x = Math.pow(x, DYNAMIC);  // dynamic curve
        return Math.min(x, 1);
      });

      // -------------------------------------------------------------------
      // CLEAN MOTION — Fast attack, slow decay
      // -------------------------------------------------------------------
      const ATTACK  = 0.45; // Fast (snare/kick reveal)
      const RELEASE = 0.45; // Slower (smooth fall)
      const LIMIT   = 0.45; // Prevent jumps

      let smooth = new Array(NUM_BARS);

      for (let i = 0; i < NUM_BARS; i++) {
        let incoming = shaped[i];
        let current  = lastBands[i];

        if (incoming > current)
          current += (incoming - current) * ATTACK;
        else
          current -= (current - incoming) * RELEASE;

        // clamp step size
        const dif = current - lastBands[i];
        if (Math.abs(dif) > LIMIT)
          current = lastBands[i] + Math.sign(dif) * LIMIT;

        smooth[i] = Math.max(0, Math.min(current, 1));
      }

      lastBands = smooth;
    }
  });

  stream.on("error", (e) => console.error("MIC ERR:", e));

  micInstance.start();
  console.log("🎙 Capturing audio from BlackHole (clean EDM mode)");

} catch (e) {
  console.error("MIC INIT FAILED:", e);
}

// ----------------------------------------------------
// 5) Output @ 60 fps
// ----------------------------------------------------
setInterval(() => {
  if (!gotAudio) broadcast(new Array(NUM_BARS).fill(0));
  else broadcast(lastBands);
}, 1000 / 60);

// ----------------------------------------------------
// 6) Start HTTP server
// ----------------------------------------------------
const PORT = 3000;
app.listen(PORT, () =>
  console.log(`HTTP running http://localhost:${PORT}`)
);
