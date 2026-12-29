/* =========================================================================
   OPUS MUN — Shared 60fps Chrome, Spotlight, Audio & Page Transitions
   ========================================================================= */
(() => {
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const isTouchDevice = window.matchMedia("(hover: none)").matches;

  const spotlightOrb = document.getElementById("spotlightOrb");
  const staticGrain = document.getElementById("staticGrain");
  const soundBtn = document.getElementById("soundBtn");
  const menuToggleBtn = document.getElementById("menuToggleBtn");
  const mobileNavDrawer = document.getElementById("mobileNavDrawer");

  // Clear any exit curtain immediately on load & bfcache Back/Forward restore
  window.addEventListener("pageshow", () => {
    document.body.classList.remove("page-leaving");
  });

  // Mark sub-pages ready immediately if they have no 3D preloader
  if (!document.getElementById("preloader")) {
    requestAnimationFrame(() => document.body.classList.add("ready"));
  }

  // ---------- 1. 60fps Pre-Baked Monochrome Static PNG Tile ----------
  if (staticGrain) {
    try {
      const tile = document.createElement("canvas");
      tile.width = 128;
      tile.height = 128;
      const tctx = tile.getContext("2d");
      if (tctx) {
        const img = tctx.createImageData(128, 128);
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const v = (Math.random() * 255) | 0;
          d[i] = v;
          d[i + 1] = v;
          d[i + 2] = v;
          d[i + 3] = 255;
        }
        tctx.putImageData(img, 0, 0);
        staticGrain.style.backgroundImage = `url(${tile.toDataURL("image/png")})`;
      }
    } catch {
      // Canvas unavailable: the grain layer simply stays empty
    }
  }

  // ---------- 2. 60fps GPU-Composited Spotlight Tracking ----------
  let viewportW = Math.max(1, window.innerWidth);
  let viewportH = Math.max(1, window.innerHeight);
  let lightX = viewportW * 0.55;
  let lightY = viewportH * 0.48;
  let lightQueued = false;

  const pointerState = { normX: 0, normY: 0 };

  window.addEventListener("resize", () => {
    viewportW = Math.max(1, window.innerWidth);
    viewportH = Math.max(1, window.innerHeight);
  });

  function queueSpotlight(x, y) {
    lightX = x;
    lightY = y;
    pointerState.normX = (x / viewportW) * 2 - 1;
    pointerState.normY = (y / viewportH) * 2 - 1;
    if (!spotlightOrb || lightQueued) return;
    lightQueued = true;
    requestAnimationFrame(() => {
      spotlightOrb.style.transform = `translate3d(${lightX.toFixed(1)}px, ${lightY.toFixed(1)}px, 0)`;
      lightQueued = false;
    });
  }

  window.addEventListener(
    "mousemove",
    (e) => queueSpotlight(e.clientX, e.clientY),
    { passive: true },
  );

  document.addEventListener("focusin", (e) => {
    if (!e.target || typeof e.target.getBoundingClientRect !== "function")
      return;
    const r = e.target.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      queueSpotlight(r.left + r.width * 0.5, r.top + r.height * 0.5);
    }
  });

  // ---------- 3. Mobile Navigation Drawer ----------
  const mainContent = document.getElementById("mainContent");

  function setMobileMenu(open) {
    if (!menuToggleBtn || !mobileNavDrawer) return;
    const wasOpen = mobileNavDrawer.classList.contains("open");
    mobileNavDrawer.classList.toggle("open", open);
    menuToggleBtn.setAttribute("aria-expanded", String(open));
    menuToggleBtn.textContent = open ? "CLOSE ×" : "MENU";
    // Keep Tab inside the header + drawer while the menu covers the page
    if (mainContent) mainContent.inert = open;
    if (open && !wasOpen) {
      const firstLink = mobileNavDrawer.querySelector("a");
      if (firstLink) firstLink.focus();
    }
  }

  if (menuToggleBtn && mobileNavDrawer) {
    menuToggleBtn.addEventListener("click", () => {
      playUiTick();
      const isOpen = mobileNavDrawer.classList.contains("open");
      setMobileMenu(!isOpen);
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && mobileNavDrawer.classList.contains("open")) {
        setMobileMenu(false);
        menuToggleBtn.focus();
      }
    });

    document.addEventListener("pointerdown", (e) => {
      if (
        mobileNavDrawer.classList.contains("open") &&
        !mobileNavDrawer.contains(e.target) &&
        !menuToggleBtn.contains(e.target)
      ) {
        setMobileMenu(false);
      }
    });

    window.addEventListener("resize", () => {
      if (
        window.innerWidth > 860 &&
        mobileNavDrawer.classList.contains("open")
      ) {
        setMobileMenu(false);
      }
    });
  }

  // ---------- 4. Web Audio Engine (Persisted Mute Choice Across Pages) ----------
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let audioCtx = null;
  let masterGain = null;
  let soundEnabled = false;

  if (!AudioCtx && soundBtn) {
    soundBtn.hidden = true;
  }

  function ensureAudio() {
    if (!AudioCtx) return;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
      masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(0, audioCtx.currentTime);
      masterGain.connect(audioCtx.destination);

      const sr = audioCtx.sampleRate;
      const len = sr * 2;
      const buf = audioCtx.createBuffer(1, len, sr);
      const ch = buf.getChannelData(0);
      let b0 = 0,
        b1 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.995 * b0 + w * 0.03;
        b1 = 0.96 * b1 + w * 0.04;
        ch[i] = (b0 + b1 + w * 0.18) * 0.6;
      }
      const noise = audioCtx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;

      const bp = audioCtx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1400;
      bp.Q.value = 0.7;

      const ng = audioCtx.createGain();
      ng.gain.value = 0.022;

      noise.connect(bp);
      bp.connect(ng);
      ng.connect(masterGain);
      noise.start();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function syncSoundButtonUI() {
    if (!soundBtn) return;
    const label = soundEnabled ? "Mute chamber audio" : "Enable chamber audio";
    soundBtn.setAttribute("aria-pressed", String(soundEnabled));
    soundBtn.setAttribute("aria-label", label);
    soundBtn.title = label;
  }

  function setAudio(on) {
    ensureAudio();
    soundEnabled = on;
    try {
      sessionStorage.setItem("opus_sound", on ? "1" : "0");
    } catch {
      // Storage blocked: the choice just won't carry to the next page
    }
    syncSoundButtonUI();
    if (audioCtx && masterGain) {
      const now = audioCtx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);
      masterGain.gain.linearRampToValueAtTime(on ? 1 : 0, now + 0.18);
    }
  }

  // If user enabled audio on a previous page, resume cleanly on their first interaction
  try {
    if (sessionStorage.getItem("opus_sound") === "1") {
      soundEnabled = true;
      syncSoundButtonUI();
      const unlockOnce = () => {
        if (soundEnabled) setAudio(true);
        window.removeEventListener("pointerdown", unlockOnce);
        window.removeEventListener("keydown", unlockOnce);
      };
      window.addEventListener("pointerdown", unlockOnce, { once: true });
      window.addEventListener("keydown", unlockOnce, { once: true });
    }
  } catch {
    // Storage blocked: audio stays off until the visitor turns it on
  }

  if (soundBtn) {
    soundBtn.addEventListener("click", () => setAudio(!soundEnabled));
  }

  document.addEventListener("visibilitychange", () => {
    if (!audioCtx) return;
    if (document.hidden) audioCtx.suspend();
    else if (soundEnabled) audioCtx.resume();
  });

  function playUiTick() {
    if (!soundEnabled || !audioCtx || audioCtx.state !== "running") return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1650, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.018);
    g.gain.setValueAtTime(0.035, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.02);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.022);
  }

  function playGavelStrikeSound() {
    if (!soundEnabled || !audioCtx || audioCtx.state !== "running") return;
    const now = audioCtx.currentTime;

    const bodyOsc = audioCtx.createOscillator();
    const bodyGain = audioCtx.createGain();
    bodyOsc.type = "sine";
    bodyOsc.frequency.setValueAtTime(215, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(68, now + 0.14);
    bodyGain.gain.setValueAtTime(0.34, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(masterGain);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.17);

    const sr = audioCtx.sampleRate;
    const burstLen = Math.floor(sr * 0.045);
    const burstBuf = audioCtx.createBuffer(1, burstLen, sr);
    const d = burstBuf.getChannelData(0);
    for (let i = 0; i < burstLen; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / burstLen, 3.2);
    }
    const burst = audioCtx.createBufferSource();
    burst.buffer = burstBuf;

    const crackFilter = audioCtx.createBiquadFilter();
    crackFilter.type = "bandpass";
    crackFilter.frequency.value = 1280;
    crackFilter.Q.value = 1.8;

    const crackGain = audioCtx.createGain();
    crackGain.gain.setValueAtTime(0.28, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    burst.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(masterGain);
    burst.start(now);
  }

  document
    .querySelectorAll(
      "button, .nav-btn, .btn-primary, .btn-secondary, .sec-card",
    )
    .forEach((el) => {
      el.addEventListener("mouseenter", playUiTick);
    });

  // ---------- 5. Fast Monochrome Page Transition Curtain ----------
  document.querySelectorAll("a[href]").forEach((link) => {
    link.addEventListener("click", (e) => {
      const href = link.getAttribute("href") || "";
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        link.target === "_blank" ||
        link.hasAttribute("download") ||
        href.startsWith("#") ||
        href.startsWith("mailto:") ||
        href.startsWith("http")
      ) {
        return;
      }

      // Avoid redundant reload/preloader flash when clicking the current page's own link
      let isSamePage = link.getAttribute("aria-current") === "page";
      if (!isSamePage) {
        try {
          const targetUrl = new URL(href, window.location.href);
          isSamePage =
            targetUrl.pathname === window.location.pathname &&
            targetUrl.search === window.location.search;
        } catch {
          // Unparseable href: treat it as a normal navigation
        }
      }

      if (isSamePage) {
        e.preventDefault();
        playUiTick();
        setMobileMenu(false);
        window.scrollTo({
          top: 0,
          behavior: prefersReducedMotion ? "auto" : "smooth",
        });
        return;
      }

      if (prefersReducedMotion) {
        setMobileMenu(false);
        return;
      }

      e.preventDefault();
      playUiTick();
      setMobileMenu(false);
      document.body.classList.add("page-leaving");
      setTimeout(() => {
        window.location.href = href;
      }, 155);
    });
  });

  // ---------- 6. Reveal Observer ----------
  if ("IntersectionObserver" in window) {
    const revealObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in-view");
            revealObs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 },
    );
    document
      .querySelectorAll(".scroll-reveal")
      .forEach((el) => revealObs.observe(el));
  } else {
    document
      .querySelectorAll(".scroll-reveal")
      .forEach((el) => el.classList.add("in-view"));
  }

  // ---------- 7. Copy-Email Buttons ----------
  // <button data-copy-email="address" data-copy-status="statusElementId">
  document.querySelectorAll("[data-copy-email]").forEach((btn) => {
    const address = btn.dataset.copyEmail;
    const status = document.getElementById(btn.dataset.copyStatus || "");
    const idleLabel = btn.textContent;
    let resetTimer = 0;

    btn.addEventListener("click", async () => {
      playUiTick();
      clearTimeout(resetTimer);
      try {
        await navigator.clipboard.writeText(address);
        btn.textContent = "COPIED";
        if (status) status.textContent = `Copied ${address} to the clipboard.`;
        resetTimer = setTimeout(() => {
          btn.textContent = idleLabel;
          if (status) status.textContent = "";
        }, 4000);
      } catch {
        // Leave the address on screen so it can be selected by hand
        if (status)
          status.textContent = `Copy failed. The address is ${address}`;
      }
    });
  });

  // Expose shared helpers for page-specific scripts
  window.OPUS = {
    prefersReducedMotion,
    isTouchDevice,
    pointerState,
    playUiTick,
    playGavelStrikeSound,
  };
})();
