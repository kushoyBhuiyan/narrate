import { KokoroTTS, TextSplitterStream, env } from 'kokoro-js';
import { env as hfEnv } from '@huggingface/transformers';
import { phonemize } from 'phonemizer';

const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX-timestamped';
const RATE = 24000;
const PAD = 480;
const PAUSE = 0.08 * RATE;
const FLOOR = 0.002;
const UNVOICED = /[\s;:,.!?¡¿—…"«»“”(){}[\]ˈˌ]/;
const STOP = /[,.;:!?…]/;
const WORD_STOP = /[,.;:!?…]["'”’)\]]*$/;

env.wasmPaths = new URL('ort/', self.location.href).href;
if (hfEnv.backends?.onnx) {
  hfEnv.backends.onnx.logLevel = 'error';
  if (hfEnv.backends.onnx.wasm) {
    hfEnv.backends.onnx.wasm.numThreads = Math.min(4, Math.max(1, Math.floor((navigator.hardwareConcurrency || 4) / 2)));
  }
}

const rawError = console.error;
console.error = (...args) => {
  if (typeof args[0] === 'string' && args[0].includes('[W:onnxruntime:')) return;
  rawError.apply(console, args);
};
const rawWarn = console.warn;
console.warn = (...args) => {
  if (typeof args[0] === 'string' && args[0].includes('Unable to determine content-length')) return;
  rawWarn.apply(console, args);
};

if (navigator.gpu?.requestAdapter && navigator.userAgent.includes('Windows')) {
  const requestAdapter = navigator.gpu.requestAdapter.bind(navigator.gpu);
  navigator.gpu.requestAdapter = (options) => {
    if (options && 'powerPreference' in options) {
      const { powerPreference: _ignored, ...rest } = options;
      return Object.keys(rest).length ? requestAdapter(rest) : requestAdapter();
    }
    return requestAdapter(options);
  };
}

const sizes = new Map();
let loading = null;
let captured = null;
let chain = Promise.resolve();
let cancelledBefore = 0;

function progress(report) {
  if (report.status === 'progress' && report.file.endsWith('.onnx')) {
    postMessage({ type: 'progress', percent: Math.round(report.progress) });
  }
}

async function gpuAdapter() {
  try {
    const adapter = await navigator.gpu?.requestAdapter();
    if (!adapter || adapter.info?.isFallbackAdapter) return null;
    return adapter;
  } catch {
    return null;
  }
}

function capture(tts, device) {
  const model = tts.model;
  tts.model = async (inputs) => (captured = await model(inputs));
  postMessage({ type: 'ready', device });
  return tts;
}

async function load() {
  const forced = new URL(self.location.href).searchParams.get('device');
  const adapter = forced === 'wasm' ? null : await gpuAdapter();
  if (adapter) {
    try {
      return capture(await KokoroTTS.from_pretrained(MODEL, { dtype: 'fp32', device: 'webgpu', progress_callback: progress }), 'webgpu');
    } catch {}
  }
  return capture(await KokoroTTS.from_pretrained(MODEL, { dtype: 'q8', device: 'wasm', progress_callback: progress }), 'wasm');
}

function trim(samples) {
  let start = 0;
  let end = samples.length;
  while (start < end && Math.abs(samples[start]) < FLOOR) start++;
  while (end > start && Math.abs(samples[end - 1]) < FLOOR) end--;
  const head = Math.max(0, start - PAD);
  return { head, samples: samples.slice(head, Math.min(samples.length, end + PAD)) };
}

function byLetters(words, length) {
  const weights = words.map((word) => Math.max(1, word.replace(/[^\p{L}\p{N}]/gu, '').length));
  const total = weights.reduce((a, b) => a + b, 0);
  let before = 0;
  return weights.map((weight) => {
    const at = (before / total) * length;
    before += weight;
    return at;
  });
}

async function sizeOf(word, language) {
  const key = language + word;
  if (!sizes.has(key)) {
    if (sizes.size >= 5000) sizes.clear();
    let size = 1;
    try {
      const sounds = (await phonemize(word, language)).join('');
      size = Math.max(1, [...sounds].filter((char) => !UNVOICED.test(char)).length);
    } catch {}
    sizes.set(key, size);
  }
  return sizes.get(key);
}

async function wordStarts(words, phonemes, durations, length, language) {
  const chars = [...phonemes];
  if (!words.length) return [];
  if (!durations || durations.length !== chars.length + 2) return byLetters(words, length);

  let sum = 0;
  for (const d of durations) sum += Number(d);
  if (!Number.isFinite(sum) || sum <= 0) return byLetters(words, length);
  const scale = length / sum;
  const sounds = [];
  const cuts = [0];
  const onsets = new Set();
  let spaced = true;
  let clock = Number(durations[0]) * scale;
  chars.forEach((char, i) => {
    if (!UNVOICED.test(char)) {
      if (spaced) onsets.add(sounds.length);
      spaced = false;
      sounds.push(clock);
    } else if (char === ' ') spaced = true;
    else if (STOP.test(char) && sounds.length > cuts.at(-1)) cuts.push(sounds.length);
    clock += Number(durations[i + 1]) * scale;
  });
  if (!sounds.length) return byLetters(words, length);
  if (cuts.at(-1) < sounds.length) cuts.push(sounds.length);

  let groups = [[]];
  for (const word of words) {
    groups.at(-1).push(word);
    if (WORD_STOP.test(word)) groups.push([]);
  }
  groups = groups.filter((group) => group.length);
  let edges = cuts;
  if (groups.length !== cuts.length - 1) {
    groups = [words];
    edges = [0, sounds.length];
  }

  const starts = [];
  for (const [g, group] of groups.entries()) {
    const from = edges[g];
    const span = edges[g + 1] - from;
    const lengths = await Promise.all(group.map((word) => sizeOf(word, language)));
    const total = lengths.reduce((a, b) => a + b, 0);
    let before = 0;
    for (const size of lengths) {
      const guess = from + Math.min(span - 1, Math.round((before / total) * span));
      const snapped = sounds[[guess, guess - 1, guess + 1].find((index) => onsets.has(index)) ?? guess];
      starts.push(snapped > (starts.at(-1) ?? -1) ? snapped : sounds[guess]);
      before += size;
    }
  }
  return starts;
}

async function speak({ id, text, voice, speed }) {
  try {
    loading ??= load();
    const tts = await loading;
    const language = voice[0] === 'a' ? 'en-us' : 'en';
    const parts = [];
    let times = [];
    let offset = 0;
    const sentences = new TextSplitterStream();
    sentences.push(text);
    sentences.close();
    const rateSpeed = Math.max(0.5, Math.min(2, speed * 0.88));
    for await (const { text: sentence, phonemes, audio } of tts.stream(sentences, { voice, speed: rateSpeed })) {
      const durations = captured?.durations?.data;
      captured = null;
      const { head, samples } = trim(audio.audio);
      const words = sentence.split(/\s+/).filter(Boolean);
      for (const at of await wordStarts(words, phonemes, durations, audio.audio.length, language)) {
        times.push(Math.max(0, offset + at - head) / RATE);
      }
      parts.push(samples);
      offset += samples.length + PAUSE;
    }
    const samples = new Float32Array(Math.max(0, offset - PAUSE));
    let cursor = 0;
    for (const part of parts) {
      samples.set(part, cursor);
      cursor += part.length + PAUSE;
    }
    const words = text.split(' ');
    if (times.length !== words.length) times = byLetters(words, samples.length).map((at) => at / RATE);
    postMessage({ type: 'audio', id, samples, rate: RATE, times }, [samples.buffer]);
  } catch (error) {
    if (!(await loading?.catch(() => null))) loading = null;
    postMessage({ type: 'error', id, message: String(error?.message ?? error) });
  }
}

self.onmessage = (event) => {
  if (event.data.type === 'cancel') {
    cancelledBefore = Math.max(cancelledBefore, event.data.before);
    return;
  }
  chain = chain.then(() => {
    if (event.data.id < cancelledBefore) return;
    return speak(event.data);
  });
};
