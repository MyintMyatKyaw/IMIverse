/* game.js */
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

// UI hooks
const hudSub = document.getElementById("hudSub");
const hudChip = document.getElementById("hudChip");
const prefersReducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

function setHudSub(text) {
    if (!hudSub) return;
    hudSub.textContent = text;
}

function setHudChip(textOrNull) {
    if (!hudChip) return;
    if (!textOrNull) {
        hudChip.hidden = true;
        return;
    }
    hudChip.hidden = false;
    hudChip.textContent = textOrNull;
}

/* game.js (ADD THIS FUNCTION near the top, after ctx, and use it in drawWorld) */

function getMobileZoomToFill() {
    // We want "full screen" with correct proportions:
    // Choose a zoom that fills the SHORTER dimension without stretching.
    // Use the canvas internal aspect and the actual on-screen aspect.
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;

    // your internal canvas resolution (do NOT change these)
    const baseW = canvas.width;   // 1300
    const baseH = canvas.height;  // 700

    // Scale needed to fill screen in each dimension
    const scaleX = cssW / baseW;
    const scaleY = cssH / baseH;

    // Use the larger scale so it fills the screen (cropping happens via camera)
    return Math.max(scaleX, scaleY);
}

// Fit the canvas to the viewport *without distorting the aspect ratio*.
// We resize the CSS size only (the internal resolution stays 1300x700).
function applyMobileCanvasFit() {
    const isTouchDevice = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
    const isMobile = matchMedia("(max-width: 900px)").matches || isTouchDevice;

    // Reset to default (desktop): let CSS handle normal sizing.
    if (!isMobile) {
        canvas.style.removeProperty("width");
        canvas.style.removeProperty("height");
        return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const baseW = canvas.width;   // 1300
    const baseH = canvas.height;  // 700
    const aspect = baseW / baseH;

    // "Contain" behavior: maximize size while keeping aspect (no stretching).
    let cssW = vw;
    let cssH = cssW / aspect;
    if (cssH > vh) {
        cssH = vh;
        cssW = cssH * aspect;
    }

    canvas.style.width = `${Math.floor(cssW)}px`;
    canvas.style.height = `${Math.floor(cssH)}px`;
}

applyMobileCanvasFit();
window.addEventListener("resize", applyMobileCanvasFit);

/** =========================
 *  INPUT (Desktop only)
 * ========================= */
const Keys = new Set();
window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    Keys.add(k);
    if (["w", "a", "s", "d"].includes(k)) e.preventDefault();
});
window.addEventListener("keyup", (e) => Keys.delete(e.key.toLowerCase()));

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function drawRoundedRect(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
}

function drawLabelPill(text, cx, cy) {
    ctx.save();
    ctx.font = "800 14px system-ui, Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const padX = 10;
    const w = ctx.measureText(text).width + padX * 2;
    const h = 24;

    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.strokeStyle = "rgba(0,0,0,0.20)";
    ctx.lineWidth = 1;

    drawRoundedRect(cx - w / 2, cy - h / 2, w, h, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#111";
    ctx.fillText(text, cx, cy);
    ctx.restore();
}

/** =========================
 *  WORLD DATA (grid like your sketch)
 * ========================= */
const STREET = 70;
const BLOCK_W = 260;
const BLOCK_H = 200;
const PAD = 25;

const GRID_LEFT = 450;
const GRID_TOP = 80;

const COLS = 4;
const ROWS = 3;

const GRID_W = COLS * BLOCK_W + (COLS - 1) * STREET;
const GRID_H = ROWS * BLOCK_H + (ROWS - 1) * STREET;

const GRID_RIGHT = GRID_LEFT + GRID_W;
const GRID_BOTTOM = GRID_TOP + GRID_H;

const hY1 = GRID_TOP + BLOCK_H;
const hY2 = GRID_TOP + BLOCK_H + STREET + BLOCK_H;

const vX1 = GRID_LEFT + BLOCK_W;
const vX2 = GRID_LEFT + BLOCK_W + STREET + BLOCK_W;
const vX3 = GRID_LEFT + BLOCK_W + STREET + BLOCK_W + STREET + BLOCK_W;

function makeBuilding(id, name, col, row) {
    const cellX = GRID_LEFT + col * BLOCK_W + (col > 0 ? col * STREET : 0);
    const cellY = GRID_TOP + row * BLOCK_H + (row > 0 ? row * STREET : 0);

    const w = BLOCK_W - PAD * 2;
    const h = BLOCK_H - PAD * 2;

    const x = cellX + PAD;
    const y = cellY + PAD;

    const doorW = 46;
    const doorH = 18;
    const doorX = x + w / 2 - doorW / 2;

    let doorY;
    if (row === 0) doorY = y + h;  // bottom edge
    else doorY = y - doorH;        // top edge

    return { id, name, x, y, w, h, door: { x: doorX, y: doorY, w: doorW, h: doorH } };
}

const world = {
    bounds: { w: GRID_RIGHT + 120, h: GRID_BOTTOM + 80 },
    streets: [
        { x: 160, y: hY1, w: (GRID_RIGHT - 160) + 120, h: STREET },
        { x: GRID_LEFT, y: hY2, w: GRID_W, h: STREET },
        { x: vX1, y: GRID_TOP, w: STREET, h: GRID_H },
        { x: vX2, y: GRID_TOP, w: STREET, h: GRID_H },
        { x: vX3, y: GRID_TOP, w: STREET, h: GRID_H },
    ],
    buildings: [
        makeBuilding("A", "Building A", 0, 0),
        makeBuilding("B", "Building B", 1, 0),
        makeBuilding("C", "Building C", 2, 0),
        makeBuilding("D", "Building D", 3, 0),
        makeBuilding("E", "Building E", 0, 1),
        makeBuilding("F", "Building F", 1, 1),
        makeBuilding("G", "Building G", 2, 1),
        makeBuilding("H", "Building H", 3, 1),
        makeBuilding("I", "Building I", 0, 2),
        makeBuilding("J", "Building J", 1, 2),
        makeBuilding("K", "Building K", 2, 2),
        makeBuilding("L", "Building L", 3, 2),
    ]
};

const player = {
    x: 250,
    y: hY1 + STREET / 2,
    r: 18,
    speed: 220,
    label: "YOU"
};

// Camera uses smoothing for a nicer feel
const camera = { x: 0, y: 0, tx: 0, ty: 0 };

/** =========================
 *  MOBILE DETECT + JOYSTICK STATE
 *  Mobile: joystick ONLY (no keyboard movement)
 * ========================= */
const isTouchDevice = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
const isMobileView = () => matchMedia("(max-width: 900px)").matches || isTouchDevice;

const touchMove = { x: 0, y: 0, active: false };
let cameraZoom = 1;

/** =========================
 *  INTERIORS
 * ========================= */
const interiors = {
    A: {
        title: "Building A - Gallery",
        blocks: [
            { type: "img", label: "Poster 1", x: 170, y: 140, w: 160, h: 110, src: "./media/sample1.jpg" },
            { type: "vid", label: "Intro Video", x: 370, y: 140, w: 260, h: 145, src: "./media/sample.mp4" },
            { type: "img", label: "Poster 2", x: 680, y: 140, w: 160, h: 110, src: "./media/sample2.jpg" },
        ]
    },
    B: {
        title: "Building B - Info",
        blocks: [
            { type: "img", label: "Map Image", x: 240, y: 190, w: 240, h: 150, src: "./media/sample1.jpg" },
            { type: "img", label: "Event", x: 520, y: 190, w: 240, h: 150, src: "./media/sample2.jpg" },
        ]
    },
    C: { title: "Building C", blocks: [] },
    D: { title: "Building D", blocks: [] },
    E: { title: "Building E", blocks: [] },
    F: { title: "Building F", blocks: [] },
    G: { title: "Building G", blocks: [] },
    H: { title: "Building H", blocks: [] },
    I: { title: "Building I", blocks: [] },
    J: { title: "Building J", blocks: [] },
    K: { title: "Building K", blocks: [] },
    L: { title: "Building L", blocks: [] },
};

let scene = "WORLD";
let currentBuildingId = null;

// Scene transition (quick fade) for a more polished feel
let fade = 0; // 0 = clear, 1 = full black
let fadePhase = 0; // 0 idle, 1 fade-out, 2 fade-in
let pendingScene = null;

function startSceneTransition(nextScene, nextBuildingId = null) {
    if (fadePhase !== 0) return;
    pendingScene = { scene: nextScene, id: nextBuildingId };
    fadePhase = prefersReducedMotion ? 2 : 1;
    fade = 0;
    if (prefersReducedMotion) {
        // Jump immediately when reduced motion
        scene = pendingScene.scene;
        currentBuildingId = pendingScene.id;
        pendingScene = null;
        fade = 0;
        fadePhase = 0;
        syncMobileButtons();
    }
}

function updateTransition(dt) {
    if (fadePhase === 0) return;
    const speed = 5.0; // ~200ms each way

    if (fadePhase === 1) {
        fade = Math.min(1, fade + dt * speed);
        if (fade >= 1 && pendingScene) {
            scene = pendingScene.scene;
            currentBuildingId = pendingScene.id;
            pendingScene = null;
            syncMobileButtons();
            fadePhase = 2;
        }
    } else if (fadePhase === 2) {
        fade = Math.max(0, fade - dt * speed);
        if (fade <= 0) {
            fade = 0;
            fadePhase = 0;
        }
    }
}

function drawFadeOverlay() {
    if (fade <= 0) return;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
}

/** =========================
 *  ONE-PRESS KEY (desktop "I")
 * ========================= */
const justPressed = new Set();
window.addEventListener("keydown", (e) => justPressed.add(e.key.toLowerCase()));
window.addEventListener("keyup", (e) => justPressed.delete(e.key.toLowerCase()));
function pressedOnce(k) {
    if (!justPressed.has(k)) return false;
    justPressed.delete(k);
    return true;
}

/** =========================
 *  MODAL (for image/video)
 * ========================= */
const modal = document.createElement("div");
modal.className = "modal";

const modalInner = document.createElement("div");
modalInner.className = "modal-inner";

modal.appendChild(modalInner);
document.body.appendChild(modal);

function openMedia({ type, src, label }) {
    modal.classList.add("show");
    modalInner.innerHTML = `
    <div class="modal-header">
      <div class="modal-title">${label}</div>
      <button class="modal-close" id="closeBtn">Close</button>
    </div>
    <div class="modal-content" id="content"></div>
    <div style="opacity:.7;margin-top:10px;font-size:12px;">Tip: press Esc to close</div>
  `;

    const content = modalInner.querySelector("#content");

    if (type === "img") {
        const img = document.createElement("img");
        img.src = src;
        content.appendChild(img);
    } else {
        const vid = document.createElement("video");
        vid.src = src;
        vid.controls = true;
        vid.autoplay = true;
        content.appendChild(vid);
    }

    modalInner.querySelector("#closeBtn").onclick = closeMedia;
}

function closeMedia() {
    modal.classList.remove("show");
    modalInner.innerHTML = "";
}

/** ESC closes media OR exits building (desktop) */
window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        if (modal.classList.contains("show")) closeMedia();
        else if (scene === "BUILDING") exitBuilding();
    }
});

/** =========================
 *  WORLD INTERACTION
 * ========================= */
function findInteractableBuilding() {
    const zone = { x: player.x - 26, y: player.y - 26, w: 52, h: 52 };
    for (const b of world.buildings) {
        if (rectsOverlap(zone, b.door)) return b;
    }
    return null;
}

function tryMove(dx, dy) {
    const next = { x: player.x + dx, y: player.y + dy };

    next.x = clamp(next.x, player.r, world.bounds.w - player.r);
    next.y = clamp(next.y, player.r, world.bounds.h - player.r);

    const pRect = { x: next.x - player.r, y: next.y - player.r, w: player.r * 2, h: player.r * 2 };

    for (const b of world.buildings) {
        const bRect = { x: b.x, y: b.y, w: b.w, h: b.h };
        if (rectsOverlap(pRect, bRect)) return;
    }

    player.x = next.x;
    player.y = next.y;
}

function enterBuilding(id) {
    startSceneTransition("BUILDING", id);
}

function exitBuilding() {
    startSceneTransition("WORLD", null);
}

/** =========================
 *  BUILDING INTERACTION
 * ========================= */
function buildingBlockAt(mx, my) {
    const interior = interiors[currentBuildingId];
    if (!interior) return null;
    for (const block of interior.blocks) {
        const r = { x: block.x, y: block.y, w: block.w, h: block.h };
        if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) return block;
    }
    return null;
}

canvas.addEventListener("click", (e) => {
    if (scene !== "BUILDING") return;

    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const my = (e.clientY - rect.top) * (canvas.height / rect.height);

    const block = buildingBlockAt(mx, my);
    if (block) openMedia(block);
});

/** =========================
 *  MOBILE UI: Joystick + OPEN + QUIT (as you requested)
 * ========================= */
const joyBase = document.getElementById("joyBase");
const joyStick = document.getElementById("joyStick");
const btnOpen = document.getElementById("btnOpen");
const btnQuit = document.getElementById("btnQuit");

let joyCenter = { x: 0, y: 0 };
const JOY_RADIUS = 48; // knob travel distance

function updateJoyCenter() {
    const r = joyBase.getBoundingClientRect();
    joyCenter.x = r.left + r.width / 2;
    joyCenter.y = r.top + r.height / 2;
}

function setJoystick(dx, dy) {
    const len = Math.hypot(dx, dy);
    const scale = len > JOY_RADIUS ? (JOY_RADIUS / len) : 1;

    const cx = dx * scale;
    const cy = dy * scale;

    joyStick.style.transform = `translate(${cx}px, ${cy}px)`;

    touchMove.x = cx / JOY_RADIUS;
    touchMove.y = cy / JOY_RADIUS;
    touchMove.active = true;
}

function resetJoystick() {
    joyStick.style.transform = "translate(0px, 0px)";
    joyBase?.classList.remove("dragging");
    touchMove.x = 0;
    touchMove.y = 0;
    touchMove.active = false;
}

function hapticTick() {
    // Tiny vibration for supported mobile devices (safe no-op elsewhere)
    if (prefersReducedMotion) return;
    try { navigator.vibrate?.(10); } catch { }
}

function popButton(btn) {
    if (!btn) return;
    btn.classList.remove("pop");
    // restart animation
    void btn.offsetWidth;
    btn.classList.add("pop");
}

function syncMobileButtons() {
    if (!btnOpen || !btnQuit) return;

    // Disable UI during transitions
    if (fadePhase !== 0) {
        btnOpen.disabled = true;
        btnQuit.style.display = "none";
        return;
    }

    if (scene === "WORLD") {
        const b = findInteractableBuilding();
        // OPEN should appear only when near door
        btnOpen.disabled = !b;
        // QUIT hidden in world
        btnQuit.style.display = "none";
    } else {
        // inside building: QUIT visible, OPEN hidden
        btnOpen.disabled = true;
        btnQuit.style.display = "block";
    }
}

// Make joystick work reliably on iOS Safari + Android
if (joyBase && joyStick) {
    // Pointer events
    joyBase.addEventListener("pointerdown", (e) => {
        if (!isMobileView()) return;
        joyBase.setPointerCapture(e.pointerId);
        joyBase.classList.add("dragging");
        updateJoyCenter();
        setJoystick(e.clientX - joyCenter.x, e.clientY - joyCenter.y);
    });
    joyBase.addEventListener("pointermove", (e) => {
        if (!touchMove.active) return;
        setJoystick(e.clientX - joyCenter.x, e.clientY - joyCenter.y);
    });
    joyBase.addEventListener("pointerup", resetJoystick);
    joyBase.addEventListener("pointercancel", resetJoystick);

    // Touch fallback
    joyBase.addEventListener("touchstart", (e) => {
        if (!isMobileView()) return;
        joyBase.classList.add("dragging");
        updateJoyCenter();
        const t = e.touches[0];
        setJoystick(t.clientX - joyCenter.x, t.clientY - joyCenter.y);
    }, { passive: false });

    joyBase.addEventListener("touchmove", (e) => {
        if (!touchMove.active) return;
        const t = e.touches[0];
        setJoystick(t.clientX - joyCenter.x, t.clientY - joyCenter.y);
    }, { passive: false });

    joyBase.addEventListener("touchend", resetJoystick);
    joyBase.addEventListener("touchcancel", resetJoystick);
}

if (btnOpen) {
    btnOpen.addEventListener("click", () => {
        if (!isMobileView()) return;          // only mobile uses OPEN button
        if (scene !== "WORLD") return;
        popButton(btnOpen);
        hapticTick();
        const b = findInteractableBuilding();
        if (b) enterBuilding(b.id);
    });
}

if (btnQuit) {
    btnQuit.addEventListener("click", () => {
        if (!isMobileView()) return;
        popButton(btnQuit);
        hapticTick();
        if (scene === "BUILDING") exitBuilding();
    });
}

window.addEventListener("resize", () => {
    if (isMobileView()) {
        syncMobileButtons();
        resetJoystick();
    }
});

/** =========================
 *  RENDER
 * ========================= */
function drawWorld(timeSec, dt) {
    // Zoom only on mobile (internal canvas stays the same).
    // Keep it readable without being overly zoomed.
    const mobile = isMobileView();
    const fillScale = getMobileZoomToFill();
    cameraZoom = mobile ? clamp(fillScale * 1.35, 1.1, 2.2) : 1.0;

    const viewW = canvas.width / cameraZoom;
    const viewH = canvas.height / cameraZoom;

    // Target camera position
    const tx = clamp(player.x - viewW / 2, 0, world.bounds.w - viewW);
    const ty = clamp(player.y - viewH / 2, 0, world.bounds.h - viewH);

    // Smooth camera (frame-rate independent)
    const smooth = mobile ? 0.12 : 0.18;
    const k = prefersReducedMotion ? 1 : (1 - Math.pow(1 - smooth, dt * 60));
    camera.x += (tx - camera.x) * k;
    camera.y += (ty - camera.y) * k;

    ctx.save();
    ctx.scale(cameraZoom, cameraZoom);
    ctx.translate(-camera.x, -camera.y);

    // background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, world.bounds.w, world.bounds.h);

    // streets
    ctx.fillStyle = "#d81f26";
    for (const s of world.streets) {
        drawRoundedRect(s.x, s.y, s.w, s.h, 24);
        ctx.fill();
    }

    const target = findInteractableBuilding();

    // buildings + names + doors
    for (const b of world.buildings) {
        // soft shadow
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.18)";
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 6;
        ctx.fillStyle = "#f2c94c";
        drawRoundedRect(b.x, b.y, b.w, b.h, 22);
        ctx.fill();
        ctx.restore();

        drawLabelPill(b.name, b.x + b.w / 2, b.y + 26);

        // Door
        if (target && target.id === b.id && !prefersReducedMotion) {
            ctx.save();
            ctx.shadowColor = "rgba(109,92,255,0.55)";
            ctx.shadowBlur = 22;
            ctx.fillStyle = "rgba(17,17,17,0.95)";
            drawRoundedRect(b.door.x, b.door.y, b.door.w, b.door.h, 8);
            ctx.fill();
            ctx.restore();

            // Animated OPEN pill
            const pulse = 4 + Math.sin(timeSec * 6) * 2;
            drawLabelPill("OPEN", b.door.x + b.door.w / 2, b.door.y - pulse);
        } else {
            ctx.fillStyle = "#111";
            drawRoundedRect(b.door.x, b.door.y, b.door.w, b.door.h, 8);
            ctx.fill();
        }
    }

    // player shadow + bob
    const bob = prefersReducedMotion ? 0 : Math.sin(timeSec * 6.0) * 2.0;
    ctx.save();
    ctx.globalAlpha = 0.20;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + player.r + 6, player.r * 0.9, player.r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // player body (slight gradient)
    const g = ctx.createRadialGradient(player.x - 6, player.y - 8, 4, player.x, player.y, player.r + 10);
    g.addColorStop(0, "#6d86ff");
    g.addColorStop(1, "#2f52ff");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(player.x, player.y + bob * 0.25, player.r, 0, Math.PI * 2);
    ctx.fill();

    // label YOU
    ctx.fillStyle = "#111";
    ctx.font = "900 16px system-ui, Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(player.label, player.x, (player.y + bob * 0.25) - player.r - 8);

    // IMPORTANT: no "Press I" text on mobile
    if (!mobile) {
        if (target) {
            ctx.fillStyle = "rgba(0,0,0,0.7)";
            ctx.font = "700 14px system-ui, Arial";
            ctx.textBaseline = "top";
            ctx.fillText(`Press I to enter ${target.name}`, player.x, player.y + player.r + 8);
        }
    }

    ctx.restore();
}

function drawBuilding(timeSec) {
    ctx.fillStyle = "#0f0f12";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const interior = interiors[currentBuildingId] || { title: "Building", blocks: [] };

    ctx.fillStyle = "#fff";
    ctx.font = "900 24px system-ui, Arial";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(interior.title, 24, 18);

    ctx.font = "600 14px system-ui, Arial";
    ctx.fillStyle = "rgba(255,255,255,.85)";
    ctx.fillText(isMobileView() ? "Tap QUIT to go back." : "Click a block to open image/video. Press Esc to go back.", 24, 52);

    let idx = 0;
    for (const b of interior.blocks) {
        const wobble = prefersReducedMotion ? 0 : Math.sin(timeSec * 2.2 + idx) * 1.2;
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.45)";
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 8;
        ctx.fillStyle = "#f2c94c";
        drawRoundedRect(b.x, b.y + wobble, b.w, b.h, 16);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = "#111";
        ctx.font = "900 14px system-ui, Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const icon = b.type === "vid" ? "▶" : "🖼";
        ctx.fillText(`${icon} ${b.label}`, b.x + b.w / 2, b.y + wobble + b.h / 2);
        idx++;
    }

    if (interior.blocks.length === 0) {
        ctx.fillStyle = "rgba(255,255,255,.7)";
        ctx.font = "700 16px system-ui, Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("No items here yet.", canvas.width / 2, canvas.height / 2);
    }
}

/** =========================
 *  LOOP
 * ========================= */
let last = performance.now();
function loop(now) {
    const dt = (now - last) / 1000;
    last = now;

    const timeSec = now / 1000;
    updateTransition(dt);

    // Update HUD text
    if (scene === "WORLD") {
        setHudSub(isMobileView()
            ? "Move with joystick • Walk to a door to unlock OPEN"
            : "Move with WASD • Press I at a door to enter");
        const t = findInteractableBuilding();
        if (t) {
            setHudChip(isMobileView() ? `Tap OPEN: ${t.name}` : `Press I: ${t.name}`);
        } else {
            setHudChip(null);
        }
    } else {
        const interior = interiors[currentBuildingId];
        setHudSub(interior ? `Inside: ${interior.title}` : "Inside building");
        setHudChip(isMobileView() ? "Tap QUIT to go back" : "Press Esc to go back");
    }

    const transitioning = fadePhase !== 0;

    if (scene === "WORLD") {
        let vx = 0, vy = 0;

        if (transitioning) {
            vx = 0; vy = 0;
        } else if (isMobileView()) {
            // MOBILE: joystick ONLY
            vx = touchMove.x;
            vy = touchMove.y;
        } else {
            // DESKTOP: keyboard
            if (Keys.has("w")) vy -= 1;
            if (Keys.has("s")) vy += 1;
            if (Keys.has("a")) vx -= 1;
            if (Keys.has("d")) vx += 1;

            const len = Math.hypot(vx, vy);
            if (len > 0) { vx /= len; vy /= len; }
        }

        tryMove(vx * player.speed * dt, vy * player.speed * dt);

        // Desktop "I" to enter building
        if (!transitioning && !isMobileView() && pressedOnce("i")) {
            const b = findInteractableBuilding();
            if (b) enterBuilding(b.id);
        }

        drawWorld(timeSec, dt);
        if (isMobileView()) syncMobileButtons();
    } else {
        drawBuilding(timeSec);
        if (isMobileView()) syncMobileButtons();
    }

    // Fade overlay (scene transitions)
    drawFadeOverlay();

    requestAnimationFrame(loop);
}

syncMobileButtons();
requestAnimationFrame(loop);