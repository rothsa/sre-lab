// Player for narrated chapter films. Scenes are plain HTML/CSS; a scene's animations run while it has the
// class "on". One audio clip per scene; the next scene starts when the clip ends.
(() => {
  const data = JSON.parse(document.getElementById("film-data").textContent);
  const stage = document.getElementById("stage"), viewport = document.getElementById("viewport");
  const scenes = [...stage.querySelectorAll(".scene")], bar = document.getElementById("bar");
  const poster = document.getElementById("poster"), caption = document.getElementById("caption");
  const btnPlay = document.getElementById("f-play"), count = document.getElementById("f-count");
  const N = scenes.length, LEAD = 600, TAIL = 1300;
  const audio = data.narration.map((_, i) => { const a = new Audio(); a.preload = i ? "none" : "auto"; a.src = `s${i}.mp3`; return a; });
  let i = 0, playing = false, phase = "idle", timer = 0, done = false;

  const fit = () => { stage.style.transform = `scale(${viewport.clientWidth / 1920})`; };
  new ResizeObserver(fit).observe(viewport); fit();

  const ANIMALS = {
frog:'<svg viewBox="0 0 120 120"><ellipse cx="60" cy="76" rx="40" ry="30" fill="#4caf50"/><ellipse cx="60" cy="84" rx="26" ry="17" fill="#c9eeb0"/><circle cx="40" cy="44" r="15" fill="#4caf50"/><circle cx="80" cy="44" r="15" fill="#4caf50"/><circle cx="40" cy="42" r="9" fill="#fff"/><circle cx="80" cy="42" r="9" fill="#fff"/><circle cx="43" cy="43" r="4.5" fill="#14261a"/><circle cx="83" cy="43" r="4.5" fill="#14261a"/><path d="M42 70 Q60 84 78 70" fill="none" stroke="#14261a" stroke-width="3" stroke-linecap="round"/><ellipse cx="22" cy="100" rx="16" ry="7" fill="#3f9a4f"/><ellipse cx="98" cy="100" rx="16" ry="7" fill="#3f9a4f"/><circle cx="34" cy="66" r="4" fill="#f7a8a0" opacity=".7"/><circle cx="86" cy="66" r="4" fill="#f7a8a0" opacity=".7"/></svg>',
toucan:'<svg viewBox="0 0 120 120"><ellipse cx="50" cy="70" rx="28" ry="34" fill="#1d2a22"/><ellipse cx="56" cy="62" rx="17" ry="20" fill="#fff8e6"/><path d="M68 44 Q112 36 114 58 Q98 70 68 62 Z" fill="#f59b23"/><path d="M68 53 Q100 50 113 57 Q98 70 68 62 Z" fill="#e2572b"/><circle cx="60" cy="46" r="7" fill="#fff"/><circle cx="62" cy="46" r="3.5" fill="#14261a"/><path d="M26 86 L6 108 L30 100 Z" fill="#1d2a22"/><path d="M44 102 v12 M56 102 v12" stroke="#f59b23" stroke-width="5" stroke-linecap="round"/></svg>',
monkey:'<svg viewBox="0 0 120 120"><path d="M88 92 Q116 92 110 66 Q106 54 96 60" fill="none" stroke="#8a5a3c" stroke-width="7" stroke-linecap="round"/><ellipse cx="60" cy="88" rx="24" ry="22" fill="#8a5a3c"/><ellipse cx="60" cy="92" rx="14" ry="14" fill="#e9c9a3"/><circle cx="30" cy="42" r="12" fill="#8a5a3c"/><circle cx="90" cy="42" r="12" fill="#8a5a3c"/><circle cx="30" cy="42" r="6" fill="#e9c9a3"/><circle cx="90" cy="42" r="6" fill="#e9c9a3"/><circle cx="60" cy="44" r="28" fill="#8a5a3c"/><ellipse cx="60" cy="50" rx="20" ry="18" fill="#e9c9a3"/><circle cx="52" cy="44" r="4" fill="#14261a"/><circle cx="68" cy="44" r="4" fill="#14261a"/><path d="M50 56 Q60 66 70 56" fill="none" stroke="#14261a" stroke-width="3" stroke-linecap="round"/></svg>',
jaguar:'<svg viewBox="0 0 120 120"><path d="M18 90 Q0 84 6 64" fill="none" stroke="#e8a93a" stroke-width="8" stroke-linecap="round"/><ellipse cx="56" cy="86" rx="34" ry="22" fill="#e8a93a"/><path d="M34 26 L42 44 L24 42 Z M94 26 L86 44 L104 42 Z" fill="#e8a93a"/><circle cx="64" cy="54" r="28" fill="#e8a93a"/><ellipse cx="64" cy="64" rx="14" ry="10" fill="#fff3d6"/><circle cx="54" cy="50" r="4" fill="#14261a"/><circle cx="74" cy="50" r="4" fill="#14261a"/><path d="M60 60 h8 l-4 5 Z" fill="#c2543a"/><path d="M58 68 Q64 73 70 68" fill="none" stroke="#14261a" stroke-width="2.5" stroke-linecap="round"/><g fill="#6b4416"><circle cx="34" cy="80" r="4"/><circle cx="48" cy="94" r="4"/><circle cx="62" cy="88" r="3.5"/><circle cx="76" cy="96" r="4"/><circle cx="44" cy="76" r="3"/><circle cx="64" cy="32" r="3"/><circle cx="52" cy="36" r="2.5"/><circle cx="76" cy="36" r="2.5"/></g><ellipse cx="36" cy="106" rx="9" ry="5" fill="#d2952c"/><ellipse cx="76" cy="106" rx="9" ry="5" fill="#d2952c"/></svg>'};
  const names = Object.keys(ANIMALS);
  const critter = document.getElementById("critter");
  const pickAnimal = () => { if (critter) critter.innerHTML = ANIMALS[names[Math.floor(Math.random() * names.length)]]; };

  // The narration is spelled for the voice ("A P I", "P stack"). Captions show it the way it is written.
  const FIXES = [[/\b(?:[A-Z] )+[A-Z]s?\b/g, (m) => m.replace(/ /g, "")], [/\bAB tests\b/g, "A/B tests"], [/\bOpen AI\b/g, "OpenAI"],
    [/\bCo-sign/g, "Cosign"], [/\bS-BOM/g, "SBOM"], [/\bP stack\b/g, "pstack"], [/\bkube control\b/g, "kubectl"],
    [/\b[Cc]laude dot MD\b/g, "CLAUDE.md"], [/\b[Aa]gents dot MD\b/g, "AGENTS.md"], [/ dot MD\b/g, ".md"], [/\bIncident dot IO\b/g, "incident.io"],
    [/\bLite LLM\b/g, "LiteLLM"], [/\bCyclone DX\b/g, "CycloneDX"], [/\bmicro VM/g, "microVM"], [/\bIT Bench\b/g, "ITBench"],
    [/\bSWE bench\b/g, "SWE-bench"], [/\bGPT four oh\b/g, "GPT-4o"], [/\bOpen Telemetry\b/g, "OpenTelemetry"],
    [/\bg R P C\b/g, "gRPC"], [/\bW 3 C\b/g, "W3C"], [/\bB 3\b/g, "B3"], [/\bProm Q L\b/g, "PromQL"],
    [/\bOpen S L O\b/g, "OpenSLO"], [/\bl e\b/g, "le"], [/\be B P F\b/g, "eBPF"],
    [/\bLog Q L\b/g, "LogQL"], [/\bGen A I\b/g, "GenAI"], [/\bS W E Ops Bench\b/g, "SWEOps-Bench"],
    [/\bI T Bench\b/g, "ITBench"]];
  const readable = (s) => FIXES.reduce((x, [re, to]) => x.replace(re, to), s);

  function show(n) {
    i = n; done = false;
    scenes.forEach((s) => s.classList.remove("on"));
    void stage.offsetWidth; // restart the scene's animations
    scenes[i].classList.add("on");
    bar.style.width = `${((i + 1) / N) * 100}%`;
    count.textContent = `Step ${i + 1} of ${N}`;
    caption.textContent = readable(data.narration[i]);
    if (i === N - 1) pickAnimal();
  }
  function stopAudio() { audio.forEach((a) => { a.pause(); a.onended = a.onerror = null; }); clearTimeout(timer); }
  function after() { phase = "post"; timer = setTimeout(() => { if (i < N - 1) start(i + 1); else finish(); }, TAIL); }
  function speak() {
    phase = "audio";
    const a = audio[i];
    a.onended = after;
    a.onerror = () => { phase = "post"; timer = setTimeout(after, data.seconds[i] * 1000); }; // no audio: keep the pace
    a.play().catch(() => a.onerror());
    if (audio[i + 1]) audio[i + 1].preload = "auto";
  }
  function start(n) {
    stopAudio(); show(n); playing = true; stage.classList.remove("paused"); poster.hidden = true; label();
    audio[i].currentTime = 0; phase = "pre"; timer = setTimeout(speak, LEAD);
  }
  function finish() {
    playing = false; done = true; phase = "idle"; label();
    const banner = document.getElementById("film-next-banner");
    if (banner) banner.hidden = false;
  }
  function pause() { playing = false; clearTimeout(timer); audio[i].pause(); stage.classList.add("paused"); label(); }
  function resume() {
    if (done || phase === "idle") return start(done ? 0 : i);
    playing = true; stage.classList.remove("paused"); label();
    if (phase === "pre") timer = setTimeout(speak, LEAD);
    else if (phase === "post") after();
    else audio[i].play().catch(() => {});
  }
  function label() { btnPlay.textContent = playing ? "Pause" : done ? "Replay" : "Play"; }
  const toggle = () => (playing ? pause() : resume());

  poster.addEventListener("click", () => start(0));
  btnPlay.addEventListener("click", toggle);
  document.getElementById("f-prev").addEventListener("click", () => start(Math.max(0, i - 1)));
  document.getElementById("f-next").addEventListener("click", () => start(Math.min(N - 1, i + 1)));
  document.getElementById("f-cc").addEventListener("click", (e) => { caption.hidden = !caption.hidden; e.currentTarget.setAttribute("aria-pressed", String(!caption.hidden)); });
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("button, a, input, textarea, select")) return;
    if (e.key === " ") { e.preventDefault(); toggle(); }
    else if (e.key === "ArrowRight") start(Math.min(N - 1, i + 1));
    else if (e.key === "ArrowLeft") start(Math.max(0, i - 1));
  });
  show(0); stage.classList.add("paused"); label();

  const wrap = document.querySelector(".film-wrap");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  if (!window.__sreLabChrome) {
    const sc = document.createElement("script");
    sc.src = "/site-chrome.js";
    document.head.appendChild(sc);
  }
  if (wrap) {
    const slug = location.pathname.replace(/\/index\.html$/, "").replace(/\/$/, "").split("/").pop();
    fetch("../playlist.json").then((r) => (r.ok ? r.json() : null)).then((pl) => {
      const info = pl?.bySlug?.[slug];
      if (!info) return;
      const navEl = document.createElement("nav");
      navEl.className = "film-playlist";
      navEl.setAttribute("aria-label", "Film playlist");
      const prevHtml = info.prev
        ? `<a class="fp-link" href="../${esc(info.prev.slug)}/">← ${esc(info.prev.title)}</a>`
        : `<span class="fp-dim">Start of track</span>`;
      const midHtml = `<a class="fp-mid" href="../#${esc(info.trackId)}">${esc(info.trackTitle)} · ${esc(info.index)} / ${esc(info.total)}</a>`;
      const nextHtml = info.next
        ? `<a class="fp-link fp-next" href="../${esc(info.next.slug)}/">Next: ${esc(info.next.title)} →</a>`
        : `<a class="fp-link" href="../">All films →</a>`;
      navEl.innerHTML = `${prevHtml}${midHtml}${nextHtml}`;
      const noteEl = wrap.querySelector(".film-note");
      if (noteEl) wrap.insertBefore(navEl, noteEl);
      else wrap.appendChild(navEl);
      if (info.next) {
        const upNext = document.createElement("div");
        upNext.id = "film-next-banner";
        upNext.className = "film-upnext";
        upNext.hidden = true;
        upNext.innerHTML = `<span>Up next in ${esc(info.trackTitle)}:</span> <a href="../${esc(info.next.slug)}/">▶ ${esc(info.next.title)} →</a>`;
        wrap.insertBefore(upNext, navEl);
      }
    }).catch(() => {});
    const loadedAt = Date.now();
    const title = (document.querySelector(".film-wrap h1.page")?.textContent || document.title || "SRE Lab film").trim();
    const page = location.pathname;
    const issueHref = `https://github.com/rothsa/sre-lab/issues/new?title=${encodeURIComponent(`Feedback (film): ${title}`)}&body=${encodeURIComponent(`Page: https://lab.sallyroth.dev${page}\n\n`)}`;
    const box = document.createElement("details");
    box.className = "fb-box";
    box.innerHTML = `<summary>Feedback on this film</summary>
      <form class="fb-form">
        <div class="fb-tags" role="radiogroup" aria-label="Feedback type">
          <label><input type="radio" name="kind" value="helpful"><span>Helpful</span></label>
          <label><input type="radio" name="kind" value="issue"><span>Error or gap</span></label>
          <label><input type="radio" name="kind" value="suggestion"><span>Suggestion</span></label>
        </div>
        <textarea name="message" rows="3" maxlength="1000" required placeholder="What helped, what was unclear, or what looks wrong?"></textarea>
        <div class="fb-row">
          <input type="text" name="contact" maxlength="160" placeholder="Email or handle (optional, if you want a reply)">
          <button type="submit">Send</button>
        </div>
        <input type="text" name="website" class="fb-hp" tabindex="-1" autocomplete="off" aria-hidden="true">
        <div class="fb-foot">
          <span class="fb-status" aria-live="polite"></span>
          <a href="${esc(issueHref)}" target="_blank" rel="noopener">or open a GitHub issue</a>
        </div>
      </form>`;
    wrap.appendChild(box);
    const form = box.querySelector(".fb-form");
    const status = box.querySelector(".fb-status");
    const btn = box.querySelector("button[type=submit]");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const message = String(f.get("message") || "").trim();
      if (message.length < 3) {
        status.className = "fb-status err";
        status.textContent = "Please write a short note first.";
        return;
      }
      btn.disabled = true;
      status.className = "fb-status";
      status.textContent = "Sending...";
      try {
        const res = await fetch("https://resume.sallyroth.dev/api/feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            page,
            title: `${title} (film)`,
            kind: String(f.get("kind") || "note"),
            message,
            contact: String(f.get("contact") || "").trim() || undefined,
            website: String(f.get("website") || ""),
            loadedAt,
          }),
        });
        const resData = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(resData.error || "Could not send feedback.");
        status.className = "fb-status ok";
        status.textContent = "Sent. Thank you for the note.";
        form.reset();
      } catch (err) {
        status.className = "fb-status err";
        status.textContent = err.message || "Could not send feedback.";
      } finally {
        btn.disabled = false;
      }
    });
  }
})();
