(() => {
  if (window.__kokoroReader) return;
  window.__kokoroReader = true;

  const SKIP =
    'nav,aside,footer,form,button,figure,pre,script,style,noscript,svg,iframe,select,textarea,dialog,[hidden],[aria-hidden="true"],[role="navigation"],[role="complementary"],[role="note"]';
  const SILENT = 'sup,script,style,noscript,button,svg,[aria-hidden="true"]';
  const CODE =
    'pre,div.highlight,div.codehilite,.code-block,.codeblock,.hljs,.cm-editor,.CodeMirror,.monaco-editor,.gist,.blob-code,.notion-code-block,div[class*="language-"],code[class*="language-"]';
  const INLINE_CODE = 'code,kbd,samp,tt,var';
  const TEXT_LEAVES = 'p,div:not(:has(p,div,li,ul,ol,table,h1,h2,h3,h4,h5,h6,blockquote,pre))';
  const LINK = 'a[href]:not([href^="#"])';
  const MONOSPACE = /mono|courier|consolas|menlo|monaco/i;
  const GOOGLE_DOC = /^\/document\/(?:u\/\d+\/)?d\/([\w-]+)/;
  const URL_TEXT = /^(?:[a-z][\w+.-]*:\/\/|www\.)\S+$|^[\w-]+(?:\.[\w-]+)+\/\S*$/i;
  const NESTED = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,div,section,article,ul,ol,dl,table';
  const BLOCK_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'DD', 'DT']);
  const ALWAYS_NOISE = /(^|[\s_-])(comments?|disqus|sidebar|advert\w*|cookies?)([\s_-]|$)/i;
  const SMALL_NOISE =
    /(^|[\s_-])(share|sharing|social|related|promo|newsletter|subscribe|sponsor\w*|breadcrumbs?|footnotes?|toc|byline|tags|pagination)([\s_-]|$)/i;
  const UNSPOKEN = /\[(?:\d+|citation needed|edit|note \d+)\]/gi;
  const CHARS_PER_SECOND = 16;
  const SPEEDS = [0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
  const VOICES = [
    ['American', [
      ['af_heart', 'Heart'], ['af_bella', 'Bella'], ['af_nicole', 'Nicole'], ['af_sarah', 'Sarah'],
      ['af_kore', 'Kore'], ['af_aoede', 'Aoede'], ['af_nova', 'Nova'], ['af_alloy', 'Alloy'],
      ['af_sky', 'Sky'], ['af_jessica', 'Jessica'], ['af_river', 'River'], ['am_michael', 'Michael'],
      ['am_fenrir', 'Fenrir'], ['am_puck', 'Puck'], ['am_echo', 'Echo'], ['am_eric', 'Eric'],
      ['am_liam', 'Liam'], ['am_onyx', 'Onyx'], ['am_adam', 'Adam'],
    ]],
    ['British', [
      ['bf_emma', 'Emma'], ['bf_isabella', 'Isabella'], ['bf_alice', 'Alice'], ['bf_lily', 'Lily'],
      ['bm_george', 'George'], ['bm_fable', 'Fable'], ['bm_lewis', 'Lewis'], ['bm_daniel', 'Daniel'],
    ]],
  ];
  const ICONS = {
    play: 'M8 5v14l11-7z',
    pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
    prev: 'M6 6h2v12H6zm3.5 6 8.5 6V6z',
    next: 'M16 6h2v12h-2zM6 18l8.5-6L6 6z',
    close: 'M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z',
  };
  const WIDGET_CSS = `
    :host { all: initial; position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); z-index: 2147483647; color-scheme: dark; }
    .bar { position: relative; display: flex; align-items: center; gap: 4px; box-sizing: border-box; max-width: calc(100vw - 24px); padding: 8px 10px 10px; overflow: hidden; border: 1px solid rgba(255,255,255,.1); border-radius: 16px; background: #1c1c1e; box-shadow: 0 10px 30px rgba(0,0,0,.35); color: #f2f2f7; font: 13px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; }
    button, select { margin: 0; border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; }
    button { display: grid; place-items: center; flex: none; width: 32px; height: 32px; padding: 0; border-radius: 50%; }
    button:hover, select:hover { background: rgba(255,255,255,.12); }
    button:focus-visible, select:focus-visible { outline: 2px solid #ffd60a; outline-offset: 1px; }
    svg { width: 20px; height: 20px; fill: currentColor; }
    .main { position: relative; width: 38px; height: 38px; margin: 0 2px; background: #ffd60a; color: #1c1c1e; }
    .main:hover { background: #ffe14d; }
    .main::after { content: ""; position: absolute; inset: -3px; border: 2px solid transparent; border-top-color: #ffd60a; border-radius: 50%; opacity: 0; }
    [data-state="loading"] .main::after { opacity: 1; animation: spin .9s linear infinite; }
    [data-state="playing"] .play, [data-state="loading"] .play, :not([data-state="playing"]):not([data-state="loading"]) > .main .pause { display: none; }
    .status { flex: 1 1 auto; min-width: 90px; max-width: 300px; padding: 0 8px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-variant-numeric: tabular-nums; }
    [data-state="error"] .status { white-space: normal; color: #ff9f8a; }
    select { height: 30px; padding: 0 4px; border-radius: 8px; }
    .progress { position: absolute; left: 0; bottom: 0; height: 2px; width: 100%; background: #ffd60a; transform-origin: left; transform: scaleX(0); transition: transform .3s; }
    @keyframes spin { to { transform: rotate(360deg); } }
    @media (max-width: 480px) { .voice { display: none; } }
    @media (prefers-reduced-motion: reduce) { .main::after { animation-duration: 3s; } .progress { transition: none; } }
  `;

  let segmenter;
  try {
    segmenter = new Intl.Segmenter(document.documentElement.lang || 'en', { granularity: 'sentence' });
  } catch {
    segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
  }

  const pageSheet = new CSSStyleSheet();
  pageSheet.replaceSync(
    '::highlight(kokoro-reader) { background-color: rgba(255, 214, 10, .22); } ::highlight(kokoro-reader-word) { background-color: #ffd60a; color: #1c1c1e; }',
  );

  const KOKORO_IDS = new Set(VOICES.flatMap(([, list]) => list.map(([id]) => id)));
  let blocks = [];
  let chunks = [];
  let totalChars = 0;
  let index = 0;
  let sid = 0;
  let state = 'idle';
  let voice = 'af_heart';
  let speed = 1;
  let ui = null;
  let opening = false;
  let lastUserScroll = 0;
  let words = null;

  const visible = (el) =>
    el.checkVisibility
      ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || getComputedStyle(el).display === 'contents'
      : el.offsetParent !== null;

  function findRoot() {
    if (!document.body) return null;
    const score = new Map();
    let total = 0;
    for (const p of document.querySelectorAll(TEXT_LEAVES)) {
      const length = p.textContent.trim().length;
      if (length < 60 || p.closest(SKIP) || !visible(p)) continue;
      total += length;
      for (let a = p.parentElement; a; a = a.parentElement) score.set(a, (score.get(a) || 0) + length);
    }
    if (!total) return document.querySelector('article, main, [role="main"]') || document.body;
    let root = document.body;
    for (;;) {
      const needed = score.get(root) * 0.85;
      const child = [...root.children].find((c) => (score.get(c) || 0) >= needed);
      if (!child) return root;
      root = child;
    }
  }

  function codeLike(el) {
    if (el.closest(CODE)) return true;
    const inline = el.closest(INLINE_CODE);
    if (inline) {
      const text = inline.textContent.trim();
      if (text.length > 40 || /[\n{}()[\];=<>\\|$]/.test(text)) return true;
    }
    const style = getComputedStyle(el);
    return style.whiteSpace.startsWith('pre') && MONOSPACE.test(style.fontFamily);
  }

  function noisy(el, rootLength) {
    if (el.matches(SKIP) || codeLike(el)) return true;
    if (el.tagName === 'TABLE') return el.textContent.length < rootLength * 0.5;
    const label = `${typeof el.className === 'string' ? el.className : ''} ${el.id}`;
    if (ALWAYS_NOISE.test(label)) return true;
    return SMALL_NOISE.test(label) && el.textContent.length < rootLength * 0.3;
  }

  function readBlock(parts, minLength) {
    const nodes = [];
    let raw = '';
    let linked = 0;
    let cut = false;
    const take = (node) => {
      const parent = node.parentElement;
      if (!parent || parent.closest(SILENT)) return;
      if (codeLike(parent)) {
        cut = true;
        return;
      }
      const link = parent.closest(LINK);
      if (link) {
        if (URL_TEXT.test(link.textContent.trim())) {
          cut = true;
          return;
        }
        linked += node.data.replace(/\s/g, '').length;
      }
      nodes.push({ node, start: raw.length, end: raw.length + node.data.length });
      raw += node.data;
    };
    for (const part of parts) {
      if (part.nodeType === Node.TEXT_NODE) {
        take(part);
        continue;
      }
      const walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) take(node);
    }
    if (raw.trim().length < minLength || !/[\p{L}\p{N}]/u.test(raw)) return null;
    const tag = parts[0].tagName || '';
    const kind = /^H[1-6]$/.test(tag) ? 'heading' : tag === 'LI' ? 'item' : 'text';
    if (kind !== 'heading' && (linked >= raw.replace(/\s/g, '').length * 0.8 || (cut && raw.trim().length < 25))) return null;
    return { kind, nodes, raw: raw.replace(/\s/g, ' ').replace(UNSPOKEN, (match) => ' '.repeat(match.length)) };
  }

  function collectBlocks() {
    const root = findRoot();
    if (!root) return [];
    const rootLength = root.textContent.length;
    const found = [];
    const push = (parts, minLength) => {
      const block = readBlock(parts, minLength);
      if (block) found.push(block);
    };
    (function walk(parent) {
      let run = [];
      let breaks = 0;
      const flush = () => {
        if (run.length) push(run, 25);
        run = [];
        breaks = 0;
      };
      for (const node of parent.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
          if (node.data.trim()) breaks = 0;
          run.push(node);
          continue;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        if (node.tagName === 'BR') {
          if (++breaks >= 2) flush();
          continue;
        }
        if (noisy(node, rootLength) || !visible(node)) continue;
        if (node.childElementCount > 0 && node.querySelector(NESTED)) {
          flush();
          walk(node);
        } else if (BLOCK_TAGS.has(node.tagName)) {
          flush();
          push([node], 1);
        } else if (getComputedStyle(node).display.startsWith('inline')) {
          breaks = 0;
          run.push(node);
        } else {
          flush();
          push([node], 25);
        }
      }
      flush();
    })(root);
    const title = [...document.querySelectorAll('h1')].find(visible);
    if (title && !root.contains(title) && title.compareDocumentPosition(root) & Node.DOCUMENT_POSITION_FOLLOWING) {
      const block = readBlock([title], 1);
      if (block) found.unshift(block);
    }
    return found;
  }

  async function googleDocBlocks(id) {
    const response = await fetch(`/document/d/${id}/mobilebasic`, { credentials: 'include' }).catch(() => null);
    if (!response?.ok) return [];
    const parsed = new DOMParser().parseFromString(await response.text(), 'text/html');
    parsed.querySelectorAll('script,style').forEach((el) => el.remove());
    const holder = document.createElement('div');
    holder.append(...parsed.body.childNodes);
    const found = [];
    for (const el of holder.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li')) {
      if (el.parentElement.closest('p,h1,h2,h3,h4,h5,h6,li')) continue;
      const block = readBlock([el], 1);
      if (block) found.push(block);
    }
    return found;
  }

  const ABBR = [
    [/^e\.g\.,?$/i, 'for example,'],
    [/^i\.e\.,?$/i, 'that is,'],
    [/^etc\.?$/i, 'etcetera,'],
    [/^vs\.?$/i, 'versus'],
    [/^approx\.?$/i, 'approximately'],
    [/^fig\.$/i, 'Figure'],
    [/^dr\.$/i, 'Doctor'],
    [/^mr\.$/i, 'Mister'],
    [/^mrs\.$/i, 'Misses'],
    [/^ms\.$/i, 'Miz'],
    [/^prof\.$/i, 'Professor'],
    [/^w\/o$/i, 'without'],
    [/^w\/$/i, 'with'],
    [/^b\/c$/i, 'because'],
  ];
  const ACRONYMS = new Map([
    ['UI', 'U I'],
    ['UX', 'U X'],
    ['CLI', 'C L I'],
    ['GUI', 'gooey'],
    ['SQL', 'S Q L'],
    ['JS', 'J S'],
    ['TS', 'T S'],
    ['HTML', 'H T M L'],
    ['CSS', 'C S S'],
    ['LLM', 'L L M'],
    ['LLMs', 'L L Ms'],
    ['SDK', 'S D K'],
    ['URL', 'U R L'],
    ['URLs', 'U R Ls'],
    ['API', 'A P I'],
    ['APIs', 'A P I s'],
    ['GPU', 'G P U'],
    ['CPU', 'C P U'],
    ['TTS', 'T T S'],
    ['PR', 'P R'],
    ['PRs', 'P R s'],
    ['NPM', 'N P M'],
    ['npm', 'N P M'],
    ['OS', 'O S'],
    ['PDF', 'P D F'],
    ['README', 'read me'],
    ['GitHub', 'Git Hub'],
  ]);

  function pronouncePiece(piece) {
    const m = piece.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}]+(?:'[\p{L}]+)?)([^\p{L}\p{N}]*)$/u);
    if (!m) return piece;
    const [, lead, core, trail] = m;
    if (ACRONYMS.has(core)) return `${lead}${ACRONYMS.get(core)}${trail}`;
    return piece;
  }

  function speakWord(word) {
    let text = word.replace(/^(?:[a-z][\w+.-]*:\/\/|www\.)\S*?([.,;:!?)]*)$/i, '$1');
    for (const [pattern, replacement] of ABBR) {
      if (pattern.test(text)) {
        text = text.replace(pattern, replacement);
        break;
      }
    }
    text = text
      .replace(/C\+\+/g, 'C plus plus')
      .replace(/C#/g, 'C sharp')
      .replace(/(\d+(?:\.\d+)?)×/g, '$1 times')
      .replace(/(\d)[–—](\d)/g, '$1 to $2')
      .replace(/([A-Za-z])&([A-Za-z])/g, '$1 and $2')
      .replace(/^@([A-Za-z0-9_]+)$/, 'at $1')
      .replace(/->|=>|→|⇒/g, ', ')
      .replace(/\//g, ' or ')
      .replace(/\.\.\./g, '…')
      .replace(/[–—]+/g, ', ')
      .replace(/_/g, ' ')
      .replace(/^[-–—|~=+*<>]+$/, ',')
      .replace(/^[•·‣◦▪▸➔]+$/, '.')
      .replace(/^&$/, 'and')
      .replace(/[*#`]+/g, '')
      .trim();
    return text.split(/\s+/).filter(Boolean).map(pronouncePiece).join(' ');
  }

  const INSTANT_PRESETS = [
    { id: 'preset:calm-female', name: 'Calm & Relaxed (Female)', rateScale: 0.85, pitch: 0.94, match: /google uk english female|zira|aria|jenny|sonia|libby|hazel|susan/i },
    { id: 'preset:calm-male', name: 'Calm & Relaxed (Male)', rateScale: 0.85, pitch: 0.9, match: /google uk english male|david|mark|george|ryan|guy/i },
    { id: 'preset:warm-story', name: 'Warm Storyteller', rateScale: 0.87, pitch: 0.96, match: /google us english|google uk english female|zira|aria/i },
    { id: 'preset:deep-steady', name: 'Deep & Soothing', rateScale: 0.83, pitch: 0.84, match: /david|google uk english male|mark|george/i },
    { id: 'preset:clear-gentle', name: 'Clear & Gentle', rateScale: 0.89, pitch: 0.98, match: /mark|google us english|zira|jenny/i },
    { id: 'preset:mindful-slow', name: 'Slow & Mindful', rateScale: 0.78, pitch: 0.93, match: /google uk english female|zira|david/i },
  ];
  const PRESET_MAP = new Map(INSTANT_PRESETS.map((p) => [p.id, p]));

  let systemVoices = [];
  let speechQueue = null;

  function pickInstantVoice(list) {
    const score = (v) => {
      let s = 0;
      if (/^en/i.test(v.lang)) s += 100;
      if (/google uk english female/i.test(v.name)) s += 50;
      else if (/google us english/i.test(v.name)) s += 45;
      else if (/google/i.test(v.name)) s += 40;
      if (/natural/i.test(v.name)) s += 35;
      if (/zira|aria|jenny|sonia|libby/i.test(v.name)) s += 15;
      return s;
    };
    return [...list].sort((a, b) => score(b) - score(a));
  }

  async function loadSystemVoices() {
    let list = speechSynthesis.getVoices();
    if (!list.length) {
      await new Promise((resolve) => {
        const done = () => {
          speechSynthesis.removeEventListener('voiceschanged', done);
          resolve();
        };
        speechSynthesis.addEventListener('voiceschanged', done);
        setTimeout(done, 800);
      });
      list = speechSynthesis.getVoices();
    }
    return pickInstantVoice(list.map((v) => ({ name: v.name, lang: v.lang || '', local: v.localService, ref: v })));
  }

  function resolveInstantVoice(voiceId) {
    const preset = PRESET_MAP.get(voiceId);
    if (preset) {
      const matched = systemVoices.find((v) => preset.match.test(v.name)) || systemVoices[0];
      return { ref: matched?.ref, rateScale: preset.rateScale, pitch: preset.pitch };
    }
    const matched = systemVoices.find((v) => v.name === voiceId) || systemVoices[0];
    return { ref: matched?.ref, rateScale: 0.88, pitch: 0.96 };
  }

  function shortVoiceName(name) {
    return name.replace(/^Microsoft\s+/i, '').replace(/\s*-\s*English.*$/i, '').trim() || name;
  }

  function stopInstant() {
    speechQueue = null;
    try {
      speechSynthesis.cancel();
    } catch {}
  }

  function pumpInstant(q) {
    while (q === speechQueue && !q.paused && q.next < chunks.length && q.next <= q.cur + 1) {
      const i = q.next++;
      const chunk = chunks[i];
      const u = new SpeechSynthesisUtterance(chunk.text);
      const profile = resolveInstantVoice(voice);
      if (profile.ref) u.voice = profile.ref;
      u.rate = Math.max(0.5, Math.min(2, speed * profile.rateScale));
      u.pitch = profile.pitch;
      u.onstart = () => {
        if (q !== speechQueue) return;
        q.cur = i;
        index = i;
        setState('playing');
        highlight();
      };
      u.onboundary = (event) => {
        if (q === speechQueue && state === 'playing' && event.name === 'word') highlightWordAt(i, event.charIndex);
      };
      u.onend = () => {
        if (q !== speechQueue || q.paused) return;
        q.cur = i + 1;
        if (q.cur >= chunks.length) {
          speechQueue = null;
          index = 0;
          stopWords();
          CSS.highlights.delete('kokoro-reader');
          setState('idle', 'Finished');
        } else {
          pumpInstant(q);
        }
      };
      u.onerror = (event) => {
        if (q !== speechQueue || event.error === 'interrupted' || event.error === 'canceled') return;
        speechQueue = null;
        stopWords();
        setState('error', `Voice error: ${event.error}`);
      };
      speechSynthesis.speak(u);
    }
  }

  function compose(block, start, end) {
    const spoken = [];
    const words = [];
    let textLen = 0;
    for (const match of block.raw.slice(start, end).matchAll(/\S+/g)) {
      let n = 0;
      let at = textLen;
      for (const piece of speakWord(match[0]).split(/\s+/).filter(Boolean)) {
        if (/[\p{L}\p{N}]/u.test(piece)) {
          if (spoken.length) textLen += 1;
          if (!n) at = textLen;
          spoken.push(piece);
          textLen += piece.length;
          n++;
        } else if (/^[,.;:!?…]+$/.test(piece) && spoken.length && !/[,.;:!?…]$/.test(spoken.at(-1))) {
          spoken[spoken.length - 1] += piece;
          textLen += piece.length;
        }
      }
      words.push({ start: start + match.index, end: start + match.index + match[0].length, n, at });
    }
    return { text: spoken.join(' '), words };
  }

  function chunkBlock(block, blockIndex) {
    const made = [];
    let start = -1;
    let end = 0;
    const flush = () => {
      if (start < 0) return;
      const { text, words } = compose(block, start, end);
      if (text) made.push({ block: blockIndex, start, end, text, words, gap: 0.1 });
      start = -1;
    };
    const add = (from, to) => {
      if (start >= 0 && to - start > 380) flush();
      if (start < 0) start = from;
      end = to;
      if (end - start >= 240) flush();
    };
    for (const sentence of segmenter.segment(block.raw)) {
      let from = sentence.index;
      const to = from + sentence.segment.length;
      while (to - from > 480) {
        const space = block.raw.lastIndexOf(' ', from + 480);
        const cut = space > from ? space : from + 480;
        add(from, cut);
        flush();
        from = cut;
      }
      add(from, to);
    }
    flush();
    const last = made.at(-1);
    if (last) {
      if (!/[.!?:;…"')\]]$/.test(last.text)) last.text += '.';
      last.gap = 0.22;
    }
    return made;
  }

  function locate(block, offset, atEnd) {
    const hit = block.nodes.find((n) => (atEnd ? offset > n.start && offset <= n.end : offset >= n.start && offset < n.end));
    const entry = hit || block.nodes.at(-1);
    return [entry.node, Math.min(Math.max(offset - entry.start, 0), entry.node.data.length)];
  }

  function rangeOf(chunk) {
    return rangeFor(chunk.block, chunk.start, chunk.end);
  }

  function rangeFor(blockIndex, start, end) {
    const block = blocks[blockIndex];
    while (start < end && block.raw[start] === ' ') start++;
    while (end > start && block.raw[end - 1] === ' ') end--;
    try {
      const range = new Range();
      range.setStart(...locate(block, start, false));
      range.setEnd(...locate(block, end, true));
      return range;
    } catch {
      return null;
    }
  }

  function highlight() {
    const range = chunks[index] && rangeOf(chunks[index]);
    if (!range || !range.startContainer.isConnected) {
      CSS.highlights.delete('kokoro-reader');
      return;
    }
    CSS.highlights.set('kokoro-reader', new Highlight(range));
    if (Date.now() - lastUserScroll < 3000) return;
    const box = range.getBoundingClientRect();
    if (box.top < 80 || box.bottom > innerHeight - 140) {
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      range.startContainer.parentElement.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    }
  }

  function highlightWordAt(chunkIndex, charIndex) {
    const chunk = chunks[chunkIndex];
    if (!chunk) return;
    let hit = null;
    for (const word of chunk.words) {
      if (word.n && word.at <= charIndex) hit = word;
    }
    if (!hit) return;
    const range = rangeFor(chunk.block, hit.start, hit.end);
    if (range) {
      const mark = new Highlight(range);
      mark.priority = 1;
      CSS.highlights.set('kokoro-reader-word', mark);
    }
  }

  function trackWords(event) {
    stopWords();
    if (!event.times) return;
    const chunk = chunks[event.index];
    const list = [];
    let spoken = 0;
    for (const word of chunk.words) {
      if (word.n) list.push({ at: event.times[spoken] * 1000, start: word.start, end: word.end });
      spoken += word.n;
    }
    words = { list, block: chunk.block, base: performance.now() + event.delay * 1000, timer: 0, pausedAt: 0 };
    tickWords();
  }

  function tickWords() {
    if (!words) return;
    const now = performance.now() - words.base;
    let current = -1;
    while (current + 1 < words.list.length && words.list[current + 1].at <= now) current++;
    if (current >= 0) {
      const range = rangeFor(words.block, words.list[current].start, words.list[current].end);
      if (range) {
        const mark = new Highlight(range);
        mark.priority = 1;
        CSS.highlights.set('kokoro-reader-word', mark);
      }
    }
    const next = words.list[current + 1];
    if (next) words.timer = setTimeout(tickWords, Math.max(8, next.at - now));
  }

  function stopWords() {
    if (words) clearTimeout(words.timer);
    words = null;
    CSS.highlights.delete('kokoro-reader-word');
  }

  function pauseWords() {
    if (!words) return;
    clearTimeout(words.timer);
    words.pausedAt = performance.now();
  }

  function resumeWords() {
    if (!words?.pausedAt) return;
    words.base += performance.now() - words.pausedAt;
    words.pausedAt = 0;
    tickWords();
  }

  function make(tag, props, ...children) {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...children);
    return el;
  }

  function icon(name) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', name);
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', ICONS[name]);
    svg.append(path);
    return svg;
  }

  function buildWidget() {
    const host = make('div', { id: 'kokoro-reader-widget' });
    const shadow = host.attachShadow({ mode: 'open' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(WIDGET_CSS);
    shadow.adoptedStyleSheets = [sheet];

    const button = (label, onclick, ...icons) => make('button', { type: 'button', title: label, ariaLabel: label, onclick }, ...icons);
    const main = button('Play or pause', toggleMain, icon('play'), icon('pause'));
    main.className = 'main';
    const status = make('div', { className: 'status' });
    const speedSelect = make(
      'select',
      { title: 'Speed', ariaLabel: 'Speed', onchange: () => changeSetting('speed', Number(speedSelect.value)) },
      ...SPEEDS.map((value) => make('option', { value, textContent: `${value}×` })),
    );
    const voiceSelect = make('select', {
      className: 'voice',
      title: 'Voice',
      ariaLabel: 'Voice',
      onchange: () => changeSetting('voice', voiceSelect.value),
    });
    populateVoices(voiceSelect);
    speedSelect.value = speed;
    const progress = make('div', { className: 'progress' });
    const bar = make(
      'div',
      { className: 'bar' },
      button('Previous paragraph', () => step(-1), icon('prev')),
      main,
      button('Next paragraph', () => step(1), icon('next')),
      status,
      speedSelect,
      voiceSelect,
      button('Close reader', close, icon('close')),
      progress,
    );
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Narrate');
    shadow.append(bar);
    document.documentElement.append(host);
    return { host, bar, status, progress, voiceSelect };
  }

  function populateVoices(select) {
    if (!select) return;
    const groups = [];
    if (systemVoices.length) {
      groups.push(
        make(
          'optgroup',
          { label: 'Instant · Calm & Relaxing' },
          ...INSTANT_PRESETS.map((p) => make('option', { value: p.id, textContent: p.name })),
        ),
        make(
          'optgroup',
          { label: 'System & Browser Voices' },
          ...systemVoices.map((v) => make('option', { value: v.name, textContent: shortVoiceName(v.name) })),
        ),
      );
    }
    for (const [label, list] of VOICES) {
      groups.push(
        make(
          'optgroup',
          { label: `Kokoro AI · ${label}` },
          ...list.map(([value, name]) => make('option', { value, textContent: name })),
        ),
      );
    }
    select.replaceChildren(...groups);
    select.value = voice;
  }

  function onVoicesChanged() {
    if (!ui) return;
    systemVoices = pickInstantVoice(speechSynthesis.getVoices().map((v) => ({ name: v.name, lang: v.lang || '', local: v.localService, ref: v })));
    populateVoices(ui.voiceSelect);
  }

  function remaining() {
    let chars = 0;
    for (let i = index; i < chunks.length; i++) chars += chunks[i].text.length;
    const minutes = Math.round(chars / (CHARS_PER_SECOND * speed) / 60);
    return { chars, label: minutes < 1 ? 'under a minute left' : `${minutes} min left` };
  }

  function render(message) {
    if (!ui) return;
    ui.bar.dataset.state = state;
    const left = remaining();
    ui.progress.style.transform = `scaleX(${totalChars ? 1 - left.chars / totalChars : 0})`;
    if (message) ui.status.textContent = message;
    else if (state === 'playing') ui.status.textContent = `Reading · ${left.label}`;
    else if (state === 'paused') ui.status.textContent = `Paused · ${left.label}`;
    else if (state === 'loading') ui.status.textContent = 'Preparing voice…';
    else ui.status.textContent = `Ready · ${left.label}`;
  }

  function setState(next, message) {
    state = next;
    render(message);
  }

  const send = async (message) => {
    try {
      if (!chrome.runtime?.id) return null;
      return await chrome.runtime.sendMessage({ target: 'bg', ...message }).catch(() => null);
    } catch {
      return null;
    }
  };

  async function play(from) {
    index = Math.min(Math.max(from, 0), chunks.length - 1);
    sid++;
    stopWords();
    stopInstant();
    highlight();
    if (!KOKORO_IDS.has(voice)) {
      send({ type: 'stop' });
      setState('playing');
      speechQueue = { sid, cur: index, next: index, paused: false };
      pumpInstant(speechQueue);
      return;
    }
    setState('loading', 'Preparing voice…');
    const reply = await send({
      type: 'start',
      sid,
      index,
      voice,
      speed,
      chunks: chunks.map(({ text, gap }) => ({ text, gap })),
    });
    if (!reply?.ok) setState('error', 'Narrate was reloaded. Refresh this page and try again.');
  }

  async function toggleMain() {
    if (state === 'playing' || state === 'loading') {
      pauseWords();
      if (speechQueue) {
        speechQueue.paused = true;
        speechSynthesis.pause();
      } else {
        await send({ type: 'pause', sid });
      }
      setState('paused');
    } else if (state === 'paused') {
      if (speechQueue) {
        const q = speechQueue;
        q.paused = false;
        speechSynthesis.resume();
        setTimeout(() => {
          if (q === speechQueue && !q.paused && !speechSynthesis.speaking) {
            q.next = q.cur;
            speechSynthesis.cancel();
            pumpInstant(q);
          }
        }, 180);
        setState('playing');
        return;
      }
      const reply = await send({ type: 'resume', sid });
      if (!reply?.ok) return play(index);
      resumeWords();
      setState(reply.buffering ? 'loading' : 'playing');
    } else if (chunks.length) {
      play(index);
    }
  }

  function step(direction) {
    if (!chunks.length) return;
    const current = chunks[index].block;
    let target = chunks.findIndex((c) => c.block === current);
    if (direction > 0) {
      target = chunks.findIndex((c) => c.block > current);
      if (target < 0) return;
    } else if (target === index && target > 0) {
      const previous = chunks[target - 1].block;
      target = chunks.findIndex((c) => c.block === previous);
    }
    jump(target);
  }

  function jump(target) {
    if (state === 'playing' || state === 'loading') {
      play(target);
      return;
    }
    stopInstant();
    send({ type: 'stop' });
    stopWords();
    index = target;
    highlight();
    setState('idle');
  }

  function changeSetting(key, value) {
    if (key === 'speed') speed = value;
    else voice = value;
    const mode = KOKORO_IDS.has(voice) ? 'kokoro' : 'instant';
    try {
      if (chrome.runtime?.id) chrome.storage.local.set({ [key]: value, mode }).catch(() => {});
    } catch {}
    if (state === 'playing' || state === 'loading') play(index);
    else if (state === 'paused') {
      stopInstant();
      send({ type: 'stop' });
      stopWords();
      setState('idle');
    } else render();
  }

  function indexFromSelection() {
    const selection = getSelection();
    if (!selection || !selection.rangeCount || selection.isCollapsed || !selection.toString().trim()) return 0;
    const selected = selection.getRangeAt(0);
    const found = chunks.findIndex((chunk) => {
      const range = rangeOf(chunk);
      try {
        return range && range.compareBoundaryPoints(Range.START_TO_END, selected) > 0;
      } catch {
        return false;
      }
    });
    return Math.max(found, 0);
  }

  function onAltClick(event) {
    if (!event.altKey || !ui || ui.host.contains(event.target)) return;
    const caret = document.caretRangeFromPoint(event.clientX, event.clientY);
    if (!caret) return;
    let target = -1;
    blocks.some((block, blockIndex) => {
      const entry = block.nodes.find((n) => n.node === caret.startContainer);
      if (!entry) return false;
      const offset = entry.start + caret.startOffset;
      target = chunks.findIndex((chunk) => chunk.block === blockIndex && offset < chunk.end);
      if (target < 0) target = chunks.findIndex((chunk) => chunk.block === blockIndex);
      return true;
    });
    if (target < 0) return;
    event.preventDefault();
    event.stopPropagation();
    play(target);
  }

  const onUserScroll = () => (lastUserScroll = Date.now());

  async function open() {
    if (opening || ui) return;
    opening = true;
    try {
      let saved = { voice: '', speed: 1, mode: 'instant' };
      try {
        if (chrome.runtime?.id) saved = await chrome.storage.local.get(saved);
      } catch {}
      systemVoices = await loadSystemVoices();
      if (!opening) return;
      const validPreset = PRESET_MAP.has(saved.voice) && systemVoices.length > 0;
      const validSystem = systemVoices.some((v) => v.name === saved.voice);
      const validKokoro = saved.mode === 'kokoro' && KOKORO_IDS.has(saved.voice);
      voice = validPreset || validSystem || validKokoro ? saved.voice : (systemVoices.length ? INSTANT_PRESETS[0].id : 'af_heart');
      speed = saved.speed;
      const googleDoc = location.hostname === 'docs.google.com' && location.pathname.match(GOOGLE_DOC);
      blocks = googleDoc ? await googleDocBlocks(googleDoc[1]) : collectBlocks();
      if (!opening) return;
      chunks = blocks.flatMap(chunkBlock);
      totalChars = chunks.reduce((sum, chunk) => sum + chunk.text.length, 0);
      index = 0;
      ui = buildWidget();
      speechSynthesis.addEventListener('voiceschanged', onVoicesChanged);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, pageSheet];
      document.addEventListener('click', onAltClick, true);
      for (const type of ['wheel', 'touchmove', 'keydown']) addEventListener(type, onUserScroll, { passive: true });
      if (!chunks.length) {
        setState('error', 'No readable article text found on this page.');
        return;
      }
      play(indexFromSelection());
    } finally {
      opening = false;
    }
  }

  function close() {
    opening = false;
    speechSynthesis.removeEventListener('voiceschanged', onVoicesChanged);
    stopInstant();
    send({ type: 'stop' });
    sid++;
    state = 'idle';
    ui?.host.remove();
    ui = null;
    stopWords();
    CSS.highlights.delete('kokoro-reader');
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== pageSheet);
    document.removeEventListener('click', onAltClick, true);
    for (const type of ['wheel', 'touchmove', 'keydown']) removeEventListener(type, onUserScroll);
  }

  function onEvent(event) {
    if (!ui || event.sid !== sid) return;
    if (event.name === 'chunk') {
      index = event.index;
      setState('playing');
      highlight();
      trackWords(event);
    } else if (event.name === 'word') {
      if (state === 'playing') highlightWordAt(event.index, event.charIndex);
    } else if (event.name === 'buffering') {
      if (state === 'playing' || state === 'loading') {
        setState('loading', event.ready ? 'Preparing audio…' : 'Preparing voice (1-time setup)…');
      }
    } else if (event.name === 'progress') {
      if (state === 'loading') render(`Downloading voice model ${event.percent}% (first time only)`);
    } else if (event.name === 'ended') {
      index = 0;
      stopWords();
      CSS.highlights.delete('kokoro-reader');
      setState('idle', 'Finished');
    } else if (event.name === 'stopped') {
      stopWords();
      setState('idle');
    } else if (event.name === 'error') {
      stopWords();
      const offline = /fetch|network|load/i.test(event.message);
      setState('error', offline ? 'Could not download the voice model. Check your connection, then press play.' : `Voice engine error: ${event.message}`);
    }
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'toggle') ui || opening ? close() : open();
    else if (message.type === 'toggle-pause') ui ? toggleMain() : open();
    else if (message.type === 'event') onEvent(message);
  });

  addEventListener('pagehide', () => {
    stopInstant();
    if (ui) send({ type: 'stop' });
  });
})();
