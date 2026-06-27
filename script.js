const memories = [
  { type: "image", src: "ryan.png", label: "RYAN RYAN", title: "RYAN RYAN" },
  { type: "image", src: "mate.png", label: "Mate" },
  { type: "image", src: "Boca_escudo.png", label: "Boca" },
  { type: "image", src: "attackontitan.png", label: "Attack on Titan" },
  { type: "image", src: "teemo.png", label: "Teemo" },
  { type: "video", src: "CANTALO CANTALO CANTALO  [1895530987].mp4", label: "Cantalo" },
  { type: "video", src: "cuando pintaba piña con los de 1-B [1183685787].mp4", label: "Pintaba piña" },
  { type: "video", src: "HIGUAIIIIIIIN [124423684].mp4", label: "Higuaín" },
  { type: "video", src: "Jugo sebastian veron？ [190539993].mp4", label: "Verón" },
  {
    type: "video",
    src: "Nonononono.... [329244662].mp4",
    label: "Nonononono",
    title: "Nunca te escuche gritar tanto un gol en mi vida hijo de puta....",
  },
];

const introScreen = document.querySelector("#introScreen");
const gameScreen = document.querySelector("#gameScreen");
const finalScreen = document.querySelector("#finalScreen");
const startBtn = document.querySelector("#startBtn");
const arena = document.querySelector("#arena");
const soul = document.querySelector("#soul");
const thresh = document.querySelector("#thresh");
const counter = document.querySelector("#counter");
const replayLetterBtn = document.querySelector("#replayLetterBtn");
const hint = document.querySelector("#hint");
const memoryField = document.querySelector("#memoryField");
const canvas = document.querySelector("#hookCanvas");
const ctx = canvas.getContext("2d");
const viewer = document.querySelector("#viewer");
const viewerCard = document.querySelector("#viewerCard");
const viewerClose = document.querySelector("#viewerClose");
const letter = document.querySelector("#letter");
const letterBtn = document.querySelector("#letterBtn");
const letterClose = document.querySelector("#letterClose");

const state = {
  started: false,
  paused: false,
  captures: 0,
  misses: 0,
  finalShown: false,
  soulX: 0,
  soulY: 0,
  soulVX: 4.4,
  soulBaseY: 0,
  soulPhase: 0,
  hook: null,
  audio: null,
  lastTime: 0,
};

function resizeCanvas() {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.floor(window.innerWidth * ratio);
  canvas.height = Math.floor(window.innerHeight * ratio);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function initAudio() {
  if (state.audio) return;
  state.audio = new (window.AudioContext || window.webkitAudioContext)();
}

function playTone(kind) {
  if (!state.audio) return;
  const now = state.audio.currentTime;
  const osc = state.audio.createOscillator();
  const gain = state.audio.createGain();
  const filter = state.audio.createBiquadFilter();
  const settings = {
    chain: [130, 0.08, "sawtooth", 0.035],
    hit: [520, 0.12, "triangle", 0.05],
    unlock: [760, 0.2, "sine", 0.045],
    miss: [95, 0.1, "square", 0.025],
  }[kind];

  osc.type = settings[2];
  osc.frequency.setValueAtTime(settings[0], now);
  if (kind === "chain") osc.frequency.exponentialRampToValueAtTime(270, now + settings[1]);
  if (kind === "unlock") osc.frequency.exponentialRampToValueAtTime(1040, now + settings[1]);
  filter.type = "lowpass";
  filter.frequency.value = kind === "miss" ? 420 : 1400;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(settings[3], now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + settings[1]);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(state.audio.destination);
  osc.start(now);
  osc.stop(now + settings[1] + 0.02);
}

function hookOrigin() {
  const rect = thresh.getBoundingClientRect();
  return {
    x: rect.left + rect.width * 0.63,
    y: rect.top + rect.height * 0.35,
  };
}

function placeSoul() {
  const margin = Math.max(72, window.innerWidth * 0.07);
  state.soulX = margin + Math.random() * (window.innerWidth - margin * 2);
  state.soulBaseY = Math.max(135, window.innerHeight * (0.2 + Math.random() * 0.48));
  state.soulY = state.soulBaseY;
  state.soulPhase = Math.random() * Math.PI * 2;
  state.soulVX = (4.8 + state.captures * 0.45 + Math.random() * 1.2) * (Math.random() > 0.5 ? 1 : -1);
  updateSoulElement();
}

function updateSoulElement() {
  soul.style.left = `${state.soulX}px`;
  soul.style.top = `${state.soulY}px`;
}

function startGame() {
  initAudio();
  introScreen.classList.remove("is-active");
  gameScreen.classList.add("is-active");
  state.started = true;
  resizeCanvas();
  placeSoul();
  requestAnimationFrame(loop);
}

function distancePointToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function fireHook(x, y) {
  if (!state.started || state.paused || state.hook) return;
  const origin = hookOrigin();
  const soulRect = soul.getBoundingClientRect();
  const soulCenter = {
    x: soulRect.left + soulRect.width / 2,
    y: soulRect.top + soulRect.height / 2,
  };
  const hitRadius = Math.max(42, soulRect.width * 0.72);
  const directHit = Math.hypot(x - soulCenter.x, y - soulCenter.y) <= hitRadius;
  const lineHit = distancePointToSegment(soulCenter.x, soulCenter.y, origin.x, origin.y, x, y) <= hitRadius * 0.72;

  state.hook = {
    start: origin,
    end: { x, y },
    progress: 0,
    returning: false,
    hit: directHit || lineHit,
  };

  playTone("chain");
}

function captureSoul() {
  const memory = memories[state.captures];
  state.captures += 1;
  state.misses = 0;
  counter.textContent = `ALMAS ${state.captures}/10`;
  hint.textContent = `${memory.label} desbloqueado`;
  hint.classList.remove("is-warning");
  addMemoryToken(memory, state.captures - 1);
  playTone("hit");
  playTone("unlock");
  openViewer(memory);

  if (state.captures >= memories.length) {
    soul.hidden = true;
    arena.classList.add("is-finished");
    replayLetterBtn.hidden = false;
  } else {
    placeSoul();
  }
}

function missHook() {
  state.misses += 1;
  playTone("miss");
  if (state.misses >= 4) {
    hint.textContent = "ese hook era para ryan rayn";
    hint.classList.add("is-warning");
  } else {
    hint.textContent = "Casi, tiralo de nuevo";
    hint.classList.remove("is-warning");
  }
}

function addMemoryToken(memory, index) {
  const button = document.createElement("button");
  button.className = "memory-token";
  button.type = "button";
  button.dataset.kind = memory.type === "video" ? "PLAY" : "IMG";
  button.setAttribute("aria-label", memory.label);
  button.style.left = `${6 + (index % 5) * 18}%`;
  button.style.top = `${8 + Math.floor(index / 5) * 44 + (index % 2) * 6}%`;

  if (memory.type === "video") {
    const video = document.createElement("video");
    video.src = memory.src;
    video.muted = true;
    video.preload = "metadata";
    video.playsInline = true;
    button.append(video);
  } else {
    const img = document.createElement("img");
    img.src = memory.src;
    img.alt = memory.label;
    button.append(img);
  }

  button.addEventListener("click", (event) => {
    event.stopPropagation();
    openViewer(memory);
  });
  memoryField.append(button);
}

function openViewer(memory) {
  state.paused = true;
  viewerCard.replaceChildren();

  if (memory.title) {
    const title = document.createElement("div");
    title.className = "viewer-title";
    title.textContent = memory.title;
    viewerCard.append(title);
  }

  if (memory.type === "video") {
    const video = document.createElement("video");
    video.src = memory.src;
    video.controls = true;
    video.autoplay = true;
    video.playsInline = true;
    const setHalfVolume = () => {
      video.volume = 0.5;
    };
    setHalfVolume();
    video.addEventListener("loadedmetadata", setHalfVolume, { once: true });
    video.addEventListener("play", setHalfVolume, { once: true });
    viewerCard.append(video);
  } else {
    const img = document.createElement("img");
    img.src = memory.src;
    img.alt = memory.label;
    viewerCard.append(img);
  }

  viewer.classList.add("is-active");
  viewer.setAttribute("aria-hidden", "false");
}

function closeViewer() {
  viewer.classList.remove("is-active");
  viewer.setAttribute("aria-hidden", "true");
  viewerCard.querySelectorAll("video").forEach((video) => video.pause());
  viewerCard.replaceChildren();
  state.paused = false;

  if (state.captures >= memories.length && !state.finalShown) {
    showFinal();
  }
}

function showFinal() {
  state.finalShown = true;
  gameScreen.classList.remove("is-active");
  finalScreen.classList.add("is-active");
  state.started = false;
}

function showLetter() {
  letter.classList.add("is-active");
  letter.setAttribute("aria-hidden", "false");
}

function closeLetter() {
  letter.classList.remove("is-active");
  letter.setAttribute("aria-hidden", "true");
  finalScreen.classList.remove("is-active");
  gameScreen.classList.add("is-active");
  state.started = false;
  state.paused = false;
}

function drawHook() {
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  if (!state.hook) return;

  const hook = state.hook;
  const ease = hook.progress < 0.5 ? 2 * hook.progress * hook.progress : 1 - Math.pow(-2 * hook.progress + 2, 2) / 2;
  const visibleProgress = hook.returning ? 1 - ease : ease;
  const currentX = hook.start.x + (hook.end.x - hook.start.x) * visibleProgress;
  const currentY = hook.start.y + (hook.end.y - hook.start.y) * visibleProgress;

  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(174, 255, 210, 0.88)";
  ctx.lineWidth = 4;
  ctx.shadowBlur = 16;
  ctx.shadowColor = "rgba(93, 255, 172, 0.82)";
  ctx.beginPath();
  ctx.moveTo(hook.start.x, hook.start.y);
  ctx.lineTo(currentX, currentY);
  ctx.stroke();

  ctx.fillStyle = "#dfffe9";
  ctx.beginPath();
  ctx.arc(currentX, currentY, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function updateHook(delta) {
  if (!state.hook) return;

  state.hook.progress += delta * 0.006;
  if (state.hook.progress >= 1 && !state.hook.returning) {
    if (state.hook.hit) {
      state.hook = null;
      captureSoul();
      return;
    }
    state.hook.returning = true;
    state.hook.progress = 0;
    missHook();
  } else if (state.hook.progress >= 1 && state.hook.returning) {
    state.hook = null;
  }
}

function updateSoul(delta) {
  if (state.paused || state.captures >= memories.length) return;
  const speedScale = delta / 16.67;
  state.soulX += state.soulVX * speedScale;
  state.soulPhase += 0.055 * speedScale;
  state.soulY = state.soulBaseY + Math.sin(state.soulPhase) * 34;

  const rect = soul.getBoundingClientRect();
  const minX = rect.width / 2 + 16;
  const maxX = window.innerWidth - rect.width / 2 - 16;
  if (state.soulX < minX || state.soulX > maxX) {
    state.soulVX *= -1;
    state.soulX = Math.max(minX, Math.min(maxX, state.soulX));
  }
  updateSoulElement();
}

function loop(time) {
  if (!state.started) return;
  const delta = state.lastTime ? Math.min(32, time - state.lastTime) : 16;
  state.lastTime = time;

  if (!state.paused) {
    updateSoul(delta);
    updateHook(delta);
  }
  drawHook();
  requestAnimationFrame(loop);
}

startBtn.addEventListener("click", startGame);

arena.addEventListener("pointerdown", (event) => {
  initAudio();
  fireHook(event.clientX, event.clientY);
});

soul.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  event.stopPropagation();
  initAudio();
  const rect = soul.getBoundingClientRect();
  fireHook(rect.left + rect.width / 2, rect.top + rect.height / 2);
});

viewer.addEventListener("click", (event) => {
  if (event.target === viewer) closeViewer();
});

viewerClose.addEventListener("click", closeViewer);
letterBtn.addEventListener("click", showLetter);
replayLetterBtn.addEventListener("click", showLetter);
letter.addEventListener("click", (event) => {
  if (event.target === letter) closeLetter();
});
letterClose.addEventListener("click", closeLetter);

window.addEventListener("resize", () => {
  resizeCanvas();
  if (state.started) placeSoul();
});

resizeCanvas();
