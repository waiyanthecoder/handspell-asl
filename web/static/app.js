const alphabet = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
const staticLetters = alphabet.filter(letter => !["J", "Z"].includes(letter));
const starterLetters = ["B", "L"];
const roundsPerGame = 8;
const holdMs = 550;
const minSamples = 3;
const frameInterval = 200;

const $ = id => document.getElementById(id);
const video = $("video");
const frameCanvas = document.createElement("canvas");
const frameContext = frameCanvas.getContext("2d", { alpha: false });
const state = {
  view: null, practiceLetter: "B", rounds: [], round: 0, score: 0,
  hint: false, complete: false, advancing: false, camera: "off",
  stream: null, cameraId: 0, roundId: 0, request: null, frameTimer: null,
  advanceTimer: null, matchSince: null, matches: 0,
};

const artwork = (letter, outline = false) => '/static/signs/' + letter + (outline ? '-outline' : '') + '.png';
const isChallenge = () => state.view === "challenge";
const target = () => isChallenge() ? state.rounds[state.round] : state.practiceLetter;

function setFeedback(message, tone = "") {
  const feedback = $("feedback");
  if (feedback.textContent !== message) feedback.textContent = message;
  feedback.dataset.tone = tone;
}

function resetHold() {
  state.matchSince = null;
  state.matches = 0;
  $("hold-progress").value = 0;
}

function clearRound() {
  state.roundId += 1;
  clearTimeout(state.advanceTimer);
  state.advancing = false;
  resetHold();
  drawDetection(null);
}

function makeRounds(choices) {
  const sequence = [];
  while (sequence.length < roundsPerGame) {
    const deck = [...choices];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    if (deck[0] === sequence.at(-1)) [deck[0], deck[1]] = [deck[1], deck[0]];
    sequence.push(...deck);
  }
  return sequence.slice(0, roundsPerGame);
}

function newGame() {
  state.rounds = makeRounds($("round-set").value === "all" ? staticLetters : starterLetters);
  state.round = 0;
  state.score = 0;
  state.hint = false;
  state.complete = false;
  renderTarget();
}

function updateGuide() {
  $("guide-image").hidden = !target() || state.complete || isChallenge() || !$("guide-toggle").checked;
}

function renderTarget() {
  clearRound();
  const letter = target();
  $("target-letter").textContent = state.complete ? "Done!" : letter;
  $("scoreboard").hidden = !isChallenge();
  $("round-label").textContent = state.complete ? "Final score" : "Round " + (state.round + 1) + " of " + roundsPerGame;
  $("score").textContent = state.score + " / " + roundsPerGame;
  $("hint").hidden = !isChallenge() || state.hint || state.complete;
  $("skip").hidden = state.complete;
  $("skip").textContent = isChallenge() ? "Skip" : "Next letter";
  $("restart").hidden = !state.complete;
  $("hold-progress").hidden = state.complete;
  document.querySelector(".progress-label").hidden = state.complete;
  $("reference-card").hidden = state.complete;
  $("letter-select").value = state.practiceLetter;

  if (letter) {
    $("target-image").src = artwork(letter);
    $("target-image").alt = "ASL handshape for " + letter;
    $("guide-image").src = artwork(letter, true);
  }
  $("target-image").hidden = isChallenge() && !state.hint;
  $("reference-placeholder").hidden = !isChallenge() || state.hint;
  updateGuide();

  if (state.complete) {
    setFeedback("Challenge complete. You matched " + state.score + " of " + roundsPerGame + " letters.", "success");
  } else {
    setFeedback(state.camera === "on" ? "Show the sign for " + letter + "." : "Start your camera when you’re ready.");
  }
}

function nextLetter() {
  if (isChallenge()) {
    state.round += 1;
    state.hint = false;
    state.complete = state.round >= roundsPerGame;
  } else {
    const next = (staticLetters.indexOf(state.practiceLetter) + 1) % staticLetters.length;
    state.practiceLetter = staticLetters[next];
  }
  renderTarget();
}

function setView() {
  const [name, requested] = location.hash.slice(1).split("/");
  const view = ["practice", "challenge"].includes(name) ? name : "chart";
  if (view === "practice" && staticLetters.includes(requested)) state.practiceLetter = requested;
  if (view !== state.view) {
    stopCamera();
    state.view = view;
    state.complete = false;
    if (view === "challenge") newGame();
  }
  $("chart-view").hidden = view !== "chart";
  $("training-view").hidden = view === "chart";
  for (const link of document.querySelectorAll("[data-view]")) {
    if (link.dataset.view === view) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (view === "chart") return;
  $("mode-title").textContent = isChallenge() ? "Fingerspelling challenge" : "Guided practice";
  $("mode-description").textContent = isChallenge()
    ? "Match the target letter on camera over eight rounds."
    : "Follow the handshape and hold your sign until the app detects the letter.";
  $("practice-options").hidden = isChallenge();
  $("challenge-options").hidden = !isChallenge();
  $("guide-toggle").closest("label").hidden = isChallenge();
  $("guide-disclaimer").hidden = isChallenge();
  renderTarget();
}

function openLetter(letter) {
  const supported = staticLetters.includes(letter);
  $("letter-title").textContent = "Letter " + letter;
  $("letter-art").src = artwork(letter);
  $("letter-art").alt = "ASL handshape for " + letter;
  $("letter-detail").textContent = supported
    ? "Try this handshape in guided practice."
    : "This letter uses motion. The camera exercises cover static handshapes.";
  $("practice-letter").hidden = !supported;
  $("practice-letter").dataset.letter = letter;
  $("letter-dialog").showModal();
}

for (const letter of alphabet) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "letter-card";
  card.setAttribute("aria-label", "View ASL letter " + letter);
  const text = document.createElement("strong");
  text.textContent = letter;
  const image = document.createElement("img");
  image.src = artwork(letter);
  image.alt = "";
  image.loading = "lazy";
  card.append(text, image);
  if (!staticLetters.includes(letter)) {
    const badge = document.createElement("span");
    badge.className = "motion-label";
    badge.textContent = "Motion";
    card.append(badge);
  }
  card.addEventListener("click", () => openLetter(letter));
  $("alphabet-grid").append(card);
}
for (const letter of staticLetters) $("letter-select").add(new Option(letter, letter));

function updateCamera(message = "") {
  const on = state.camera === "on";
  $("camera-toggle").textContent = on ? "Stop camera" : state.camera === "starting" ? "Cancel" : "Start camera";
  $("camera-label").textContent = on ? "Camera on" : state.camera === "starting" ? "Opening camera…" : "Camera off";
  $("camera-label").classList.toggle("camera-active", on);
  $("camera-placeholder").hidden = on;
  $("camera-overlay").hidden = !on;
  $("camera-error").hidden = !message;
  $("camera-error").textContent = message;
}

function stopCamera(message = "") {
  state.cameraId += 1;
  clearTimeout(state.frameTimer);
  state.request?.abort();
  state.request = null;
  state.stream?.getTracks().forEach(track => track.stop());
  state.stream = null;
  video.srcObject = null;
  state.camera = "off";
  if (!state.advancing) resetHold();
  drawDetection(null);
  updateCamera(message);
  if (!state.complete && !state.advancing) setFeedback("Start your camera when you’re ready.");
}

function cameraMessage(error) {
  if (error.name === "NotAllowedError") return "Camera access was denied. Allow it in your browser and try again.";
  if (error.name === "NotFoundError") return "No webcam was found. Connect a camera and try again.";
  if (error.name === "NotReadableError") return "The webcam could not start. Close other camera apps and try again.";
  return "The webcam could not start. Check your browser’s camera settings.";
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    updateCamera("Open this page on localhost or HTTPS to use the webcam.");
    return;
  }
  const cameraId = ++state.cameraId;
  state.camera = "starting";
  updateCamera();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
    });
    if (cameraId !== state.cameraId) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    state.stream = stream;
    video.srcObject = stream;
    await video.play();
    if (cameraId !== state.cameraId) return;
    const track = stream.getVideoTracks()[0];
    track?.addEventListener("ended", () => {
      if (cameraId === state.cameraId) stopCamera("The camera disconnected. Start it again to continue.");
    });
    state.camera = "on";
    $("camera-stage").style.aspectRatio = video.videoWidth + " / " + video.videoHeight;
    updateCamera();
    if (!state.complete && !state.advancing) setFeedback("Show the sign for " + target() + ".");
    captureLoop(cameraId);
  } catch (error) {
    if (cameraId === state.cameraId) stopCamera(cameraMessage(error));
  }
}

function drawDetection(prediction) {
  const box = $("detection-box");
  box.hidden = !prediction;
  if (!prediction) return;
  const [x1, y1, x2, y2] = prediction.box;
  const left = $("mirror-toggle").checked ? 1 - x2 : x1;
  Object.assign(box.style, {
    left: left * 100 + "%", top: y1 * 100 + "%",
    width: (x2 - x1) * 100 + "%", height: (y2 - y1) * 100 + "%",
  });
  $("detection-label").textContent = prediction.letter + " " + Math.round(prediction.confidence * 100) + "%";
}

function acceptPrediction(prediction) {
  drawDetection(prediction);
  if (state.complete || state.advancing) return;
  if (prediction?.letter !== target()) {
    resetHold();
    setFeedback(prediction ? "Detected " + prediction.letter + ". Try " + target() + "." : "Show your whole hand in the frame.");
    return;
  }
  const now = performance.now();
  state.matchSince ??= now;
  state.matches += 1;
  const fraction = Math.min(1, (now - state.matchSince) / holdMs, state.matches / minSamples);
  $("hold-progress").value = fraction;
  if (fraction < 1) {
    setFeedback(target() + " detected. Hold it steady.");
    return;
  }
  state.advancing = true;
  if (isChallenge()) state.score += 1;
  $("score").textContent = state.score + " / " + roundsPerGame;
  setFeedback(target() + " matched!", "success");
  const roundId = state.roundId;
  state.advanceTimer = setTimeout(() => {
    if (roundId === state.roundId) nextLetter();
  }, 850);
}

function encodeFrame() {
  const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
  frameCanvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  frameCanvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  frameContext.drawImage(video, 0, 0, frameCanvas.width, frameCanvas.height);
  return new Promise(resolve => frameCanvas.toBlob(resolve, "image/jpeg", 0.73));
}

async function captureLoop(cameraId) {
  if (cameraId !== state.cameraId) return;
  let request;
  let timeout;
  try {
    if (video.readyState >= 2 && !state.complete && !state.advancing) {
      const roundId = state.roundId;
      const frame = await encodeFrame();
      if (cameraId !== state.cameraId) return;
      if (!frame) throw new Error("The camera frame could not be captured.");
      if (roundId === state.roundId) {
        request = new AbortController();
        state.request = request;
        timeout = setTimeout(() => request.abort(), 9000);
        const response = await fetch("/api/predict", {
          method: "POST", headers: { "Content-Type": "image/jpeg" },
          body: frame, signal: request.signal,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "The detector is unavailable.");
        if (cameraId === state.cameraId && roundId === state.roundId) acceptPrediction(result.prediction);
      }
    }
  } catch (error) {
    if (cameraId === state.cameraId) {
      const message = error.name === "AbortError" ? "The detector took too long to respond. Try again." : error.message;
      stopCamera(message);
    }
  } finally {
    clearTimeout(timeout);
    if (state.request === request) state.request = null;
    if (cameraId === state.cameraId) {
      state.frameTimer = setTimeout(() => captureLoop(cameraId), frameInterval);
    }
  }
}

$("close-letter").addEventListener("click", () => $("letter-dialog").close());
$("practice-letter").addEventListener("click", event => {
  $("letter-dialog").close();
  location.hash = "practice/" + event.currentTarget.dataset.letter;
});
$("letter-select").addEventListener("change", event => {
  state.practiceLetter = event.target.value;
  history.replaceState(null, "", "#practice/" + state.practiceLetter);
  renderTarget();
});
$("round-set").addEventListener("change", newGame);
$("restart").addEventListener("click", newGame);
$("hint").addEventListener("click", () => {
  state.hint = true;
  $("hint").hidden = true;
  $("target-image").hidden = false;
  $("reference-placeholder").hidden = true;
});
$("skip").addEventListener("click", nextLetter);
$("camera-toggle").addEventListener("click", () => state.camera === "off" ? startCamera() : stopCamera());
$("guide-toggle").addEventListener("change", updateGuide);
$("mirror-toggle").addEventListener("change", () => {
  $("camera-stage").classList.toggle("mirrored", $("mirror-toggle").checked);
  drawDetection(null);
});
$("camera-stage").classList.toggle("mirrored", $("mirror-toggle").checked);
window.addEventListener("hashchange", setView);
window.addEventListener("pagehide", () => stopCamera());
setView();
