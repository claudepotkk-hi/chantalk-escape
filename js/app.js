/* 단톡방 방탈출 — 게임 엔진
 * 화면 흐름: 시작 → 약관(숨은 함정) → 채팅 목록 → 채팅방 1~4 → 결과/엔딩
 * 내용(대사·문제·해설)은 js/scenario.js 에 있다.
 */
(function () {
  "use strict";

  const D = window.SCENARIO;
  const app = document.getElementById("app");
  const overlayRoot = document.getElementById("overlay-root");
  const bgm = document.getElementById("bgm");

  const state = {
    hearts: 3,
    maxHearts: 3,
    terms: {},          // 약관 항목별 동의 여부
    allAgree: false,    // 전체 동의를 눌렀는지
    trap: false,        // 후원 약정(함정)에 동의했는지
    cleared: {},        // 방별 탈출 여부
    wrong: {},          // 방별 오답 수
    hints: {},          // 방별 힌트 사용 수
    muted: false,
    bgmStarted: false
  };
  let roomToken = 0;    // 방을 나가면 진행 중인 메시지 연출을 멈추기 위한 토큰

  /* ---------- 작은 도우미 ---------- */
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v === false || v == null) continue;
        if (k === "class") e.className = v;
        else if (k === "style") e.setAttribute("style", v);
        else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v === true ? "" : v);
      }
    }
    for (const k of kids.flat()) {
      if (k == null || k === false) continue;
      e.append(k.nodeType ? k : document.createTextNode(String(k)));
    }
    return e;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const show = (node) => { app.innerHTML = ""; app.append(node); };
  // 보안 게이지: 하트 대신 방패 아이콘 (채워진 방패 = 남은 기회)
  const SHIELD = (on) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 2.5l7.5 2.8v5.9c0 4.6-3.1 8.7-7.5 10.3-4.4-1.6-7.5-5.7-7.5-10.3V5.3z" fill="${on ? "#12B5A0" : "none"}" stroke="${on ? "#12B5A0" : "#C5CCD6"}" stroke-width="2" stroke-linejoin="round"/></svg>`;
  const heartsHTML = () => Array.from({ length: state.maxHearts }, (_, i) => SHIELD(i < state.hearts)).join("");
  const ICON = {
    check:  `<svg viewBox="0 0 24 24" width="28" height="28"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    x:      `<svg viewBox="0 0 24 24" width="28" height="28"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>`,
    unlock: `<svg viewBox="0 0 24 24" width="28" height="28"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M8.5 10.5V7.8a3.5 3.5 0 016.8-1.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`
  };
  function iconEl(name) { const s = document.createElement("span"); s.innerHTML = ICON[name]; return s.firstChild; }
  const scrollBottom = (el) => { el.scrollTop = el.scrollHeight; };
  // 하단 시트가 올라온 뒤 마지막 메시지가 가려지지 않게 다시 맨 아래로
  const settleScroll = (mount) => { const m = mount.querySelector(".messages"); if (m) requestAnimationFrame(() => scrollBottom(m)); };
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /* ---------- 소리: 효과음은 Web Audio로 직접 합성(파일 불필요), BGM은 파일 ---------- */
  let actx = null;
  function tone(freqs, dur = 0.12, type = "sine", vol = 0.15) {
    if (state.muted) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const t = actx.currentTime;
      freqs.forEach((f, i) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(vol, t + i * dur);
        g.gain.exponentialRampToValueAtTime(0.001, t + (i + 1) * dur);
        o.connect(g).connect(actx.destination);
        o.start(t + i * dur); o.stop(t + (i + 1) * dur + 0.02);
      });
    } catch (e) { /* 소리가 안 나도 게임은 계속 */ }
  }
  const sfx = {
    msg:   () => tone([880, 1175], 0.07),
    good:  () => tone([660, 880, 1320], 0.11, "triangle"),
    bad:   () => tone([311, 220], 0.2, "sawtooth", 0.07),
    found: () => tone([1046], 0.07, "square", 0.05),
    push:  () => tone([1046, 1318, 1568], 0.09),
    alarm: () => tone([220, 196, 175], 0.25, "sawtooth", 0.08)
  };
  function startBgm() {
    if (state.bgmStarted) return;
    state.bgmStarted = true;
    bgm.volume = 0.3;
    bgm.muted = state.muted;
    bgm.play().catch(() => { /* BGM 파일이 없거나 재생이 막혀도 무시 */ });
  }
  function toggleMute(btn) {
    state.muted = !state.muted;
    bgm.muted = state.muted;
    document.querySelectorAll(".mute-btn").forEach((b) => (b.textContent = state.muted ? "🔇" : "🔊"));
  }

  /* ---------- 공통 UI ---------- */
  function avatar(pid, small) {
    const p = D.people[pid];
    const a = h("div", { class: "avatar" + (small ? " sm" : ""), style: `background:${p.color}` }, p.initial);
    if (p.img) {
      const img = new Image();
      img.alt = p.name;
      img.onload = () => { a.textContent = ""; a.append(img); };
      img.src = p.img; // AI 생성 이미지가 아직 없으면 이니셜이 그대로 보인다
    }
    return a;
  }

  function topbar(title, opts = {}) {
    return h("div", { class: "topbar" },
      opts.back ? h("button", { class: "back", "aria-label": "뒤로", onclick: opts.back }, "‹") : null,
      h("div", { class: "title" }, title),
      opts.hearts ? (() => { const d = h("div", { class: "hearts" + (state.hearts === 0 ? " crisis" : ""), id: "hearts", "aria-label": `남은 기회 ${state.hearts}개` }); d.innerHTML = heartsHTML(); return d; })() : null,
      h("button", { class: "icon-btn mute-btn", "aria-label": "소리", onclick: toggleMute }, state.muted ? "🔇" : "🔊")
    );
  }
  function refreshHearts() {
    const el = document.getElementById("hearts");
    if (el) { el.innerHTML = heartsHTML(); el.classList.remove("hit"); void el.offsetWidth; el.classList.add("hit"); }
  }

  let toastTimer = null;
  function toast(text, ms = 3400) {
    overlayRoot.querySelectorAll(".toast").forEach((t) => t.remove());
    const t = h("div", { class: "toast" }, text);
    overlayRoot.append(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.remove(), ms);
  }

  function modal({ icon, title, text, button, tone: mood }) {
    const name = (mood || "").includes("bad") ? "x" : icon === "🔓" ? "unlock" : "check";
    return new Promise((resolve) => {
      const bg = h("div", { class: "modal-bg" },
        h("div", { class: "modal " + (mood || ""), role: "dialog", "aria-modal": "true" },
          h("div", { class: "m-icon" }, iconEl(name)),
          h("h3", null, title),
          text ? h("p", null, text) : null,
          h("button", { class: "btn-primary", onclick: () => { bg.remove(); resolve(); } }, button || "확인")
        )
      );
      overlayRoot.append(bg);
      bg.querySelector(".btn-primary").focus({ preventScroll: true });
    });
  }

  function loseHeart(roomId) {
    state.wrong[roomId] = (state.wrong[roomId] || 0) + 1;
    if (state.hearts > 0) {
      state.hearts -= 1;
      if (state.hearts === 0) state.pendingCrisis = true; // 마지막 방패가 깨진 순간
    }
    refreshHearts();
    sfx.bad();
  }

  /* 보안 위기: 방패를 모두 잃은 순간 한 번만 경고. 수업용이라 게임은 끝내지 않고 끝까지 진행 */
  async function showCrisis() {
    if (!state.pendingCrisis) return;
    state.pendingCrisis = false;
    sfx.alarm();
    const el = document.getElementById("hearts");
    if (el) el.classList.add("crisis");
    await modal({ tone: "bad crisis", title: "보안 위기", text: "방패를 모두 잃었어요. 실제였다면 이미 피해를 입었을 수도 있어요.\n그래도 남은 채팅방을 끝까지 탈출해 보세요. 결과에 그대로 반영돼요.", button: "계속 탈출하기" });
  }

  /* 힌트 버튼: 누르면 힌트를 보여 주고 사용 횟수를 기록 (하트는 줄지 않음, 대신 S등급 불가) */
  function hintButton(text, roomId) {
    if (!text) return null;
    const box = h("div", { class: "hint-box hidden" }, text);
    const btn = h("button", { class: "hint-btn" }, "힌트 보기");
    btn.addEventListener("click", () => {
      if (!box.classList.contains("hidden")) return;
      box.classList.remove("hidden");
      btn.classList.add("hidden");
      state.hints[roomId] = (state.hints[roomId] || 0) + 1;
      sfx.found();
    });
    return h("div", { class: "hint-wrap" }, btn, box);
  }

  /* ======================================================
   * 1. 시작 화면
   * ====================================================== */
  function renderStart() {
    const notis = h("div", { class: "notis", "aria-live": "polite" });
    const items = [
      { who: "unknown", text: "[Web발신] 축하합니다! 올리브영 기프티콘 3만원권에 당첨되셨습니다", t: "방금" },
      { who: "minjun", text: "ㅋㅋㅋㅋㅋ 니 이거 봄?", t: "1분 전" },
      { who: "chanyoung", text: "음성 메시지를 보냈습니다.", t: "3분 전" },
      { who: "security", text: "[찬톡 보안팀] 비정상 로그인이 감지되었습니다", t: "5분 전" }
    ];
    show(h("div", { class: "screen lock" },
      h("div", { class: "lock-top" },
        h("div", { class: "lock-time" }, "3:12"),
        h("div", { class: "lock-date" }, "11월 29일 일요일")),
      notis,
      h("div", { class: "lock-bottom" },
        h("h1", null, D.app.title),
        h("p", null, "오늘 찬톡에 메시지 4개가 왔습니다.", h("br"), "이 중 믿어도 되는 메시지는 하나도 없습니다."),
        h("button", { class: "btn-primary", onclick: () => { tone([0.001], 0.01); renderTerms(); } }, "찬톡 열기"),
        )
    ));
    const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    items.forEach((it, i) => setTimeout(() => {
      if (!notis.isConnected) return;
      const p = D.people[it.who];
      notis.prepend(h("div", { class: "noti" },
        h("div", { class: "n-app" }, "찬"),
        h("div", { class: "n-body" },
          h("div", { class: "n-head" }, h("b", null, p.name.replace(" ✔", "")), h("span", null, it.t)),
          h("div", { class: "n-text" }, it.text))));
    }, reduce ? 0 : 500 + i * 650));
  }

  /* ======================================================
   * 2. 약관 동의 — 게임처럼 보이지 않게 평범한 앱 절차로 위장
   *    (여기서는 아무 피드백도 주지 않는다. 결과는 엔딩에서 공개)
   * ====================================================== */
  function renderTerms() {
    const checks = {};
    D.terms.forEach((t) => (checks[t.id] = false));

    const allBtn = h("button", { class: "check-all" }, h("span", { class: "check" }, "✓"), "네, 모두 동의합니다");
    const startBtn = h("button", { class: "btn-primary", disabled: true }, "동의하고 시작하기");
    const rows = [];

    function sync() {
      const all = D.terms.every((t) => checks[t.id]);
      allBtn.classList.toggle("checked", all);
      rows.forEach(({ t, box }) => box.classList.toggle("on", checks[t.id]));
      startBtn.disabled = !D.terms.filter((t) => t.required).every((t) => checks[t.id]);
    }

    allBtn.addEventListener("click", () => {
      const next = !D.terms.every((t) => checks[t.id]);
      D.terms.forEach((t) => (checks[t.id] = next));
      if (next) state.allAgree = true;
      sync();
    });

    const list = h("div", { class: "term-list" });
    D.terms.forEach((t) => {
      const box = h("span", { class: "check" }, "✓");
      const detail = h("div", { class: "term-detail" }, t.detail);
      const row = h("div", { class: "term-row" },
        h("button", { class: "check-wrap", "aria-label": t.label, onclick: () => { checks[t.id] = !checks[t.id]; sync(); } }, box),
        h("button", { class: "label", onclick: () => { checks[t.id] = !checks[t.id]; sync(); } }, t.label),
        h("button", { class: "more", onclick: () => detail.classList.toggle("open") }, "보기 ›")
      );
      rows.push({ t, box });
      list.append(row, detail);
    });

    startBtn.addEventListener("click", () => {
      state.terms = { ...checks };
      state.allAgree = D.terms.every((t) => checks[t.id]);
      state.trap = D.terms.some((t) => t.trap && checks[t.id]);
      startBgm();
      renderList();
    });

    show(h("div", { class: "screen terms" },
      h("div", { class: "t-logo" }, "찬톡"),
      h("h2", null, "찬톡 이용을 위해", h("br"), "약관에 동의해 주세요"),
      h("div", { class: "sub" }, "서비스 이용에 필요한 최소한의 동의입니다."),
      allBtn,
      list,
      startBtn
    ));
  }

  /* ======================================================
   * 3. 채팅 목록
   * ====================================================== */
  function isUnlocked(i) { return i === 0 || !!state.cleared[D.rooms[i - 1].id]; }

  function renderList() {
    roomToken++;
    const rooms = h("div", { class: "rooms" });
    D.rooms.forEach((room, i) => {
      const p = D.people[room.who];
      const unlocked = isUnlocked(i);
      const cleared = state.cleared[room.id];
      rooms.append(h("button", {
        class: "room-row" + (unlocked ? "" : " locked"),
        onclick: () => unlocked ? renderRoom(i) : toast("이전 채팅방을 먼저 탈출해야 열려요.")
      },
        avatar(room.who),
        h("div", { class: "info" },
          h("div", { class: "name" }, unlocked ? p.name : "잠긴 채팅방"),
          h("div", { class: "preview" }, unlocked ? room.preview : "이전 방을 탈출하면 열려요")
        ),
        h("div", { class: "side" },
          unlocked ? room.time : "",
          h("br"),
          cleared ? h("span", { class: "clear-tag" }, "탈출") : (unlocked ? h("span", { class: "badge" }, String(room.messages.length)) : null)
        )
      ));
    });

    const doneCount = D.rooms.filter((r) => state.cleared[r.id]).length;
    show(h("div", { class: "screen list" },
      topbar("채팅", { hearts: true }),
      h("div", { class: "mission" },
        `채팅방 ${D.rooms.length}개 중 ${doneCount}개 탈출. 잘못 대응하면 방패가 하나씩 깨져요.`),
      rooms
    ));
  }

  /* ======================================================
   * 4. 채팅방
   * ====================================================== */
  function renderMsg(m, room) {
    const p = D.people[m.from];
    const isFirstRoom = room && room.steps[0] && room.steps[0].headerSpot;
    const who = h("div", { class: "who" }, p.name);
    if (isFirstRoom && m.from === room.who) {
      who.className = "who"; // 발신자 이름도 '수상한 부분' 후보
      who.innerHTML = "";
      who.append(h("span", { class: "spot", "data-spot": room.steps[0].headerSpot.id }, p.name + " (모르는 번호)"));
    }

    let bubble;
    if (m.kind === "sms") {
      bubble = h("div", { class: "bubble sms", style: "white-space:pre-line" },
        h("div", { class: "sms-head" }, m.head || "문자 메시지"),
        m.segments.map((s) => s.spot
          ? h("span", { class: "spot", "data-spot": s.spot }, s.t)
          : h("span", { class: "spot-free" }, s.t))
      );
    } else if (m.kind === "link") {
      bubble = h("div", null,
        h("button", { class: "link-card", "data-link": "1" },
          h("div", { class: "thumb" }, m.thumb || "🔗"),
          h("div", { class: "lc-body" },
            h("div", { class: "lc-title" }, m.title),
            h("div", { class: "lc-url" }, m.url))
        )
      );
    } else if (m.kind === "voice") {
      bubble = h("div", { class: "bubble" }, voiceWidget(m));
    } else {
      bubble = h("div", { class: "bubble", style: "white-space:pre-line" }, m.text);
    }

    return h("div", { class: "msg" },
      avatar(m.from, true),
      h("div", { class: "body" }, who, bubble)
    );
  }

  /* 음성 메시지: AI로 만든 음성 파일을 재생. 파일이 없으면 재생 흉내 + 자막 */
  function voiceWidget(m) {
    const bars = Array.from({ length: 22 }, (_, i) =>
      h("i", { style: `height:${30 + Math.round(Math.abs(Math.sin(i * 1.7)) * 70)}%;animation-delay:${(i % 5) * 0.08}s` }));
    const transcript = h("div", { class: "transcript hidden" }, "💬 " + m.transcript);
    const playBtn = h("button", { class: "play", "aria-label": "음성 재생" }, "▶");
    const box = h("div", { class: "voice" }, playBtn, h("div", { class: "wave" }, bars), h("span", { class: "dur" }, m.dur));
    const audio = new Audio();
    let ready = false, played = false;
    audio.addEventListener("canplaythrough", () => (ready = true), { once: true });
    audio.addEventListener("error", () => (ready = false));
    audio.src = m.src;

    function done() {
      box.classList.remove("playing");
      playBtn.textContent = "▶";
      transcript.classList.remove("hidden");
      if (!played) { played = true; document.dispatchEvent(new CustomEvent("voice-done")); }
    }
    playBtn.addEventListener("click", async () => {
      if (box.classList.contains("playing")) return;
      box.classList.add("playing");
      playBtn.textContent = "❚❚";
      if (ready && !state.muted) {
        audio.currentTime = 0;
        audio.onended = done;
        try { await audio.play(); return; } catch (e) { /* 아래 흉내로 */ }
      }
      await sleep(2600); // 파일이 없을 때: 재생하는 척하고 자막을 보여준다
      done();
    });
    return h("div", null, box, transcript);
  }

  async function typing(container, from, token) {
    const t = h("div", { class: "msg" }, avatar(from, true),
      h("div", { class: "body" }, h("div", { class: "bubble typing" }, h("span"), h("span"), h("span"))));
    container.append(t);
    scrollBottom(container);
    await sleep(650 + Math.random() * 450);
    t.remove();
    return token === roomToken;
  }

  async function renderRoom(i) {
    const token = ++roomToken;
    const room = D.rooms[i];
    const p = D.people[room.who];
    const msgs = h("div", { class: "messages" });
    const scr = h("div", { class: "screen chat" }, topbar(p.name, { back: renderList, hearts: true }), msgs);
    show(scr);

    if (state.cleared[room.id]) {
      room.messages.forEach((m) => msgs.append(renderMsg(m)));
      msgs.append(h("div", { class: "msg system" }, h("div", { class: "bubble" }, "이미 탈출한 채팅방이에요")));
      return;
    }

    for (const m of room.messages) {
      if (!(await typing(msgs, m.from, token))) return;
      msgs.append(renderMsg(m, room));
      sfx.msg();
      scrollBottom(msgs);
      await sleep(420);
      if (token !== roomToken) return;
    }
    await runSteps(room, scr, msgs, token);
  }

  async function runSteps(room, scr, msgs, token) {
    for (const step of room.steps) {
      if (token !== roomToken) return;
      if (step.type === "spot") await stepSpot(step, room, scr, msgs);
      else if (step.type === "choice") await stepChoice(step, room, scr, msgs);
      else if (step.type === "browser") await stepBrowser(step, room, scr, msgs);
      if (token !== roomToken) return;
    }
    await clearRoom(room, msgs);
  }

  /* --- 단계: 수상한 부분 찾기 --- */
  function spotHunt({ area, spots, need, question, headerSpot, freeTip, mount, hint, roomId }) {
    return new Promise((resolve) => {
      const found = new Set();
      const dots = h("div", { class: "progress-dots" }, Array.from({ length: need }, () => h("i")));
      const panel = h("div", { class: "panel" },
        h("div", { class: "q" }, question),
        dots,
        hintButton(hint, roomId)
      );
      mount.append(panel);
      settleScroll(mount);
      area.classList.add("spot-mode");

      const tips = { ...spots };
      if (headerSpot) tips[headerSpot.id] = headerSpot.tip;

      function onClick(e) {
        const s = e.target.closest(".spot");
        if (s && area.contains(s)) {
          const id = s.dataset.spot;
          if (found.has(id)) return;
          found.add(id);
          area.querySelectorAll(`[data-spot="${id}"]`).forEach((x) => x.classList.add("found"));
          sfx.found();
          toast(tips[id], 4200);
          [...dots.children].forEach((d, i) => d.classList.toggle("on", i < found.size));
          if (found.size >= need) {
            area.removeEventListener("click", onClick);
            area.classList.remove("spot-mode");
            setTimeout(() => { panel.remove(); resolve(); }, 1200);
          }
          return;
        }
        if (e.target.closest(".spot-free, .bubble, .field, .urlbox")) toast(freeTip || "여기는 괜찮아 보여요. 다른 곳을 찾아보세요.", 2000);
      }
      area.addEventListener("click", onClick);
    });
  }

  function stepSpot(step, room, scr, msgs) {
    return spotHunt({ area: msgs, spots: step.spots, need: step.need, question: step.question,
      headerSpot: step.headerSpot, freeTip: step.freeTip, mount: scr, hint: step.hint, roomId: room.id });
  }

  /* --- 단계: 선택지 --- */
  function choicePanel({ question, options, roomId, mount, waitFor, hint }) {
    return new Promise((resolve) => {
      const panel = h("div", { class: "panel" }, h("div", { class: "q" }, question));
      const btnBox = h("div");
      shuffle(options).forEach((opt) => {
        const b = h("button", { class: "choice" }, opt.text);
        b.addEventListener("click", async () => {
          if (b.disabled) return;
          if (opt.correct) {
            sfx.good();
            await modal({ icon: "✅", title: "안전하게 대응했어요", text: opt.feedback, button: "다음", tone: "good" });
            panel.remove();
            resolve();
          } else {
            loseHeart(roomId);
            b.disabled = true;
            b.style.opacity = ".45";
            b.style.textDecoration = "line-through";
            await modal({ icon: "💔", title: state.hearts === 0 && state.pendingCrisis ? "위험해요. 마지막 방패가 깨졌어요" : "위험해요. 방패 하나가 깨졌어요", text: opt.feedback, button: "다시 생각해 보기", tone: "bad" });
            await showCrisis();
          }
        });
        btnBox.append(b);
      });

      const hb = hintButton(hint, roomId);
      if (hb) btnBox.append(hb);
      if (waitFor) {
        const hint = h("div", { class: "hint" }, "먼저 음성 메시지를 들어 보세요");
        btnBox.classList.add("hidden");
        panel.append(hint, btnBox);
        document.addEventListener(waitFor, () => { hint.remove(); btnBox.classList.remove("hidden"); }, { once: true });
      } else {
        panel.append(btnBox);
      }
      mount.append(panel);
      settleScroll(mount);
    });
  }

  function stepChoice(step, room, scr, msgs) {
    scrollBottom(msgs);
    return choicePanel({ question: step.question, options: step.options, roomId: room.id, mount: scr,
      waitFor: step.requireVoice ? "voice-done" : null, hint: step.hint });
  }

  /* --- 단계: 링크 → 설문 → 가짜 로그인 (방 2) --- */
  function stepBrowser(step, room, scr, msgs) {
    return new Promise((resolve) => {
      const card = msgs.querySelector("[data-link]");
      const openBtn = h("button", { class: "btn-primary" }, "링크 열기");
      const panel = h("div", { class: "panel" }, h("div", { class: "q" }, step.question), openBtn);
      scr.append(panel);
      if (card) card.classList.add("pulse");

      let opened = false;
      const open = () => {
        if (opened) return;
        opened = true;
        if (card) card.classList.remove("pulse");
        panel.remove();
        runBrowser(step, room).then(resolve);
      };
      openBtn.addEventListener("click", open);
      if (card) card.addEventListener("click", open);
    });
  }

  async function runBrowser(step, room) {
    const urlBox = h("div", { class: "urlbox" }, "🔓 " + step.survey.url);
    const page = h("div", { class: "page survey" });
    const browser = h("div", { class: "browser" },
      h("div", { class: "urlbar" }, h("span", { class: "x" }, "✕"), urlBox),
      page);
    overlayRoot.append(browser);

    // 설문 (몰입시키기)
    const sv = step.survey;
    for (let qi = 0; qi < sv.questions.length; qi++) {
      const q = sv.questions[qi];
      await new Promise((next) => {
        page.innerHTML = "";
        page.append(
          h("h2", null, sv.title),
          h("div", { class: "qnum" }, `Q${qi + 1} / ${sv.questions.length}`),
          h("div", { class: "qtext" }, q.q),
          ...q.opts.map((o) => h("button", { class: "opt", onclick: () => { sfx.found(); next(); } }, o))
        );
      });
    }
    page.innerHTML = "";
    page.append(h("div", { style: "text-align:center;margin-top:120px" },
      h("div", { style: "font-size:46px" }, "🔮"),
      h("div", { class: "qtext" }, "결과 분석 중…")));
    await sleep(1400);

    // 가짜 로그인 화면
    const lg = step.login;
    page.className = "page fake-login";
    page.innerHTML = "";
    urlBox.innerHTML = "";
    urlBox.append(h("span", { class: "spot", "data-spot": "url" }, "🔓 " + lg.url));
    page.append(
      h("div", { class: "t-logo" }, "찬톡"),
      h("div", { class: "lead" }, lg.lead),
      ...lg.fields.map((f, i) => i === lg.fields.length - 1
        ? h("div", { class: "field spot", "data-spot": "pay" }, f)
        : h("div", { class: "field" }, f)),
      h("div", { class: "fake-btn" }, "로그인하고 결과 보기")
    );
    await spotHunt({ area: browser, spots: lg.spots, need: lg.need, question: lg.question, mount: browser, hint: lg.hint, roomId: room.id });
    await choicePanel({ question: lg.choice.question, options: lg.choice.options, roomId: room.id, mount: browser, hint: lg.choice.hint });
    browser.remove();
  }

  /* --- 방 탈출 --- */
  async function clearRoom(room, msgs) {
    state.cleared[room.id] = true;
    msgs.append(h("div", { class: "msg system" }, h("div", { class: "bubble" }, "채팅방을 탈출했어요")));
    scrollBottom(msgs);
    sfx.good();
    const allDone = D.rooms.every((r) => state.cleared[r.id]);
    await modal({ icon: "🔓", title: "채팅방 탈출", text: room.clearText, button: allDone ? "결과 보기" : "채팅 목록으로", tone: "good" });
    allDone ? renderResult() : renderList();
  }

  /* ======================================================
   * 5. 결과 / 엔딩
   *   - 반전 엔딩(약관 함정) > 배드 엔딩(하트 0) > 진엔딩(실수 0) > 일반 엔딩
   * ====================================================== */
  function computeGrade() {
    const w = Object.values(state.wrong).reduce((a, b) => a + b, 0);
    const hintUsed = Object.values(state.hints).reduce((a, b) => a + b, 0) > 0;
    if (w === 0) return hintUsed ? "A" : "S";   // 힌트를 쓰면 최고 등급은 A
    return w === 1 ? "A" : w <= 3 ? "B" : "C";
  }

  function statsCard() {
    return h("section", { class: "rsec" }, h("h4", null, "채팅방별 결과"),
      D.rooms.map((r, i) => {
        const w = state.wrong[r.id] || 0;
        const hn = state.hints[r.id] || 0;
        const tag = (w === 0 ? "한 번에 성공" : `${w}번 실수`) + (hn ? `, 힌트 ${hn}` : "");
        return h("div", { class: "row" }, h("span", null, `방 ${i + 1} · ${D.people[r.who].name}`), h("span", null, tag));
      }));
  }
  function rulesCard() {
    return h("section", { class: "rsec" }, h("h4", null, "오늘의 보안 수칙"), h("ul", null, D.rules.map((r) => h("li", null, r))));
  }
  function termsCard() {
    return h("section", { class: "rsec" }, h("h4", null, "내가 동의한 약관"),
      D.terms.map((t) => h("div", { class: "row" + (t.trap && state.terms[t.id] ? " danger" : "") },
        h("span", null, t.label),
        h("span", null, state.terms[t.id] ? "동의함" : "안 함"))),
      h("p", { style: "font-size:12px;opacity:.8;margin-top:10px;line-height:1.6" },
        "‘" + D.terms.find((t) => t.trap).label.replace("(선택) ", "") + "’을 펼치면 중간에 이런 조항이 숨어 있었어요:\n“" + (D.terms.find((t) => t.trap).reveal || D.terms.find((t) => t.trap).detail) + "”"));
  }
  function againBtn() {
    return h("button", { class: "btn-primary", onclick: () => location.reload() }, "처음부터 다시 하기");
  }

  async function renderResult() {
    roomToken++;
    const grade = computeGrade();
    const inner = h("div", { class: "result-inner" });
    show(h("div", { class: "screen result" }, inner));

    if (state.trap) return twistEnding(inner, grade);

    let title, desc;
    if (state.hearts === 0) {
      title = "방패를 모두 잃었어요";
      desc = "그래도 끝까지 탈출했어요! 아래 수칙을 다시 확인하고 한 번 더 도전해 보세요.";
    } else if (grade === "S") {
      title = "완벽하게 탈출했어요";
      desc = "약관도, 링크도, 가짜 목소리도 모두 피했어요. 친구들에게 오늘 배운 걸 알려 주세요.";
    } else {
      title = "탈출 성공, 하지만 아슬아슬했어요";
      desc = "실수한 방의 해설을 다시 떠올려 보세요.";
    }
    sfx.good();
    inner.append(
      h("div", { class: "grade " + (state.hearts === 0 ? "C" : grade) }, state.hearts === 0 ? "C" : grade),
      h("div", { class: "grade-label" }, "보안 등급"),
      h("h2", null, title),
      h("div", { class: "desc" }, desc),
      statsCard(), rulesCard(), againBtn()
    );
  }

  async function twistEnding(inner, grade) {
    // 1) 일반 결과인 척: 실수·힌트·방패에 따라 계산된 원래 등급을 먼저 보여 준다
    const shown = state.hearts === 0 ? "C" : grade;
    const gradeEl = h("div", { class: "grade " + shown }, shown);
    const titleEl = h("h2", null, "모든 채팅방을 탈출했어요");
    const descEl = h("div", { class: "desc" }, shown === "S"
      ? "링크도, 가짜 로그인도, 가짜 목소리도 다 피했어요. 정말 대단해요!"
      : "아슬아슬했지만 모든 채팅방을 빠져나왔어요.");
    inner.append(gradeEl, h("div", { class: "grade-label" }, "보안 등급"), titleEl, descEl);
    sfx.good();
    await sleep(2600);

    // 2) 찬톡 알림 도착
    const push = h("div", { class: "push" },
      h("div", { class: "p-icon" }, "찬"),
      h("div", null,
        h("div", { class: "p-app" }, "찬톡 · 지금"),
        h("div", { class: "p-text" }, "후원 약정에 따라 10만 원이 개발자 찬영에게 기부되었습니다. 매월 자동으로 기부됩니다.")));
    overlayRoot.append(push);
    sfx.push();
    await sleep(3200);

    // 3) 등급 추락
    sfx.alarm();
    gradeEl.className = "grade F shake";
    gradeEl.textContent = "F";
    titleEl.textContent = "매달 10만 원 기부가 확정됐어요";
    descEl.textContent = "";
    descEl.append(h("div", { class: "twist" }, "사실 첫 번째 함정은 게임 시작 전에 있었습니다."),
      "앱을 시작할 때 ‘네, 모두 동의합니다’를 누르셨죠? 그 안에 후원 약정이 숨어 있었어요.");
    await sleep(1800);
    push.remove();

    // 4) 해설
    inner.append(
      h("section", { class: "rsec" }, h("h4", null, "무엇을 놓쳤을까"),
        h("ul", null,
          h("li", null, "• ‘전체 동의’ 한 번에 선택 항목까지 모두 동의돼요."),
          h("li", null, "• 선택 항목(제3자 제공·마케팅 등)은 거부해도 서비스를 쓸 수 있어요."),
          h("li", null, "• 실제로도 약관 속 개인정보 제3자 제공·유료 서비스 동의로 피해를 보는 경우가 있어요."),
          h("li", null, "• 동의하기 전에 선택 항목은 꼭 ‘보기’를 눌러 펼쳐 보세요."))),
      termsCard(),
      h("section", { class: "rsec" }, h("h4", null, "함정을 빼면"),
        h("div", { class: "row" }, h("span", null, "채팅방 대응 등급"), h("span", null, shown))),
      statsCard(), rulesCard(),
      h("p", { style: "font-size:12px;opacity:.6;margin:4px 0 14px" }, "게임 속 연출일 뿐, 실제로 결제되거나 기부되는 돈은 없어요."),
      againBtn()
    );
  }

  renderStart();
})();
