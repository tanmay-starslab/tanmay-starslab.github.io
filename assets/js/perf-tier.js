/*
  PERFORMANCE TIER — decided once, before any animation loop starts.

  Why this exists, measured rather than guessed. On a software rasteriser
  (no usable GPU: SwiftShader, llvmpipe, Mesa offscreen, Microsoft Basic
  Render Driver) the volumetric raymarch in plate-field.js renders at
  0.4fps even with an UNTHROTTLED cpu. It is not CPU-bound, so no amount of
  cores saves it: the shader is simply too expensive without hardware.
  plate-field's own frame-time governor does eventually notice and switch
  off, but it reacts in proportion to how slow the machine is — on a 1.2fps
  client it needs well over a minute — so the reader sits through the jank
  the governor exists to prevent. The fix is to not start at all where we
  can know in advance that it cannot work.

  The second loop, the canvas-2D starfield in snapfolio-astro.js, is
  CPU-bound and does scale: ~420 stars, ~10,000 neighbour-distance checks
  and ~500 arc fills per frame, plus a full-viewport radial gradient
  reallocated every frame. That one is tiered down rather than switched off.

  Measured on the same 6x-throttled, 2-core, 2GB profile:
    both loops, as shipped ............  1.2fps   TBT 21.5s
    starfield only (no raymarch) ......  8.6fps   TBT  5.6s
    neither loop ...................... 59.9fps   TBT  0.8s

  That last row was first read as "the styling is innocent". It is not: the
  run that produced it was a prefers-reduced-motion run, which silences the
  seven infinite CSS animations as WELL as both loops, so the loops were
  credited with the whole difference. Re-measured one variable at a time,
  with both loops already tiered down:
    CSS animations on ................  8.6fps
    CSS animations off ............... 59.9fps
    backdrop-filter off, anims on ....  8.6fps   (so the glass is innocent)
  The animations are a rasterisation cost, cumulative across all seven
  rather than owned by any one of them, and they are handled in CSS — see
  the data-gpu="software" block in snapfolio-astro.css. Nothing about the
  static styling is touched: the glass, grain and gradients all stay.

  A capable client is left EXACTLY as it was. This only ever subtracts work
  from machines that have been shown to be unable to do it.
*/
(function () {
  "use strict";

  var reasons = [];

  function num(v) { return typeof v === "number" && isFinite(v) ? v : 0; }

  // --- what GPU, if any? ------------------------------------------------
  // WEBGL_debug_renderer_info is the only honest way to find out, and it is
  // not universally available: Firefox hides it under
  // privacy.resistFingerprinting and some privacy builds strip it. Absence
  // is therefore NOT treated as "software" — that would needlessly strip the
  // field from capable Firefox readers. Absence falls through to the
  // frame-time governor, which still runs and is now quick to react.
  var softwareGL = false;
  var glKnown = false;
  var rendererName = "";
  try {
    var probe = document.createElement("canvas");
    probe.width = probe.height = 1;
    var pgl = probe.getContext("webgl2") || probe.getContext("webgl");
    if (!pgl) {
      // No WebGL at all. plate-field already handles this by removing its
      // canvas, but recording it keeps the starfield's tiering honest: it
      // becomes the only background layer and must stay affordable.
      softwareGL = true;
      glKnown = true;
      reasons.push("no-webgl");
    } else {
      var dbg = pgl.getExtension("WEBGL_debug_renderer_info");
      if (dbg) {
        rendererName = String(pgl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "");
        glKnown = true;
        // Chrome reports software ANGLE as e.g.
        //   "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)) ...)"
        // so substring matching is the right shape here, not equality.
        if (/swiftshader|llvmpipe|softpipe|basic render|basic display|mesa offscreen|software rasterizer|\bsoftware\b/i.test(rendererName)) {
          softwareGL = true;
          reasons.push("software-renderer");
        }
      }
      var lose = pgl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext();
    }
  } catch (e) {
    // A throwing probe tells us nothing about the GPU; leave it to the governor.
  }

  // --- how much machine? ------------------------------------------------
  var cores = num(navigator.hardwareConcurrency);
  // deviceMemory is the spec name; Chrome ships it as deviceMemory too, but
  // some builds only expose the older nonstandard spelling. Read both.
  var mem = num(navigator.deviceMemory) || num(navigator.deviceMemoryGB);
  var saveData = !!(navigator.connection && navigator.connection.saveData);

  if (cores && cores <= 2) reasons.push("cores<=2");
  else if (cores && cores <= 4) reasons.push("cores<=4");
  if (mem && mem <= 2) reasons.push("mem<=2gb");
  else if (mem && mem <= 4) reasons.push("mem<=4gb");
  if (saveData) reasons.push("save-data");

  var veryWeak = (cores && cores <= 2) || (mem && mem <= 2) || saveData;
  var weak = veryWeak || (cores && cores <= 4) || (mem && mem <= 4);

  // --- the decision -----------------------------------------------------
  // `gl` gates the raymarch only. It is allowed unless we positively know
  // the renderer is software: a weak CPU with a real GPU runs the shader
  // fine, because the shader does not run on the CPU.
  var name = softwareGL || veryWeak ? "minimal" : (weak ? "reduced" : "full");

  // Touch phones and small tablets (owner 2026-11-20): no WebGL field, a still merger frame,
  // and the CSS in snapfolio-astro.css keyed off html.touch-lite drops the heavy blur layers.
  var touchLite = false;
  try { touchLite = window.matchMedia("(pointer: coarse) and (max-width: 899px)").matches; } catch (e) {}
  if (touchLite) reasons.push("touch-lite");

  var tier = {
    name: name,
    // May the volumetric raymarch run at all?
    gl: !softwareGL && !touchLite,
    lite: touchLite,
    // Canvas-2D starfield budget.
    stars: name === "minimal" ? 70 : (name === "reduced" ? 160 : null), // null = unchanged
    // The two O(n*k) neighbour-linking passes — the most expensive part of
    // the starfield and the first thing to go.
    links: name === "full",
    // Fewer pixels is the cheapest win available on a weak client.
    maxDpr: name === "full" ? 2 : 1,
    // Should the starfield police its own frame time?
    governStarfield: name !== "full",
    softwareGL: softwareGL,
    glKnown: glKnown,
    renderer: rendererName,
    cores: cores || null,
    memory: mem || null,
    reasons: reasons
  };

  window.__perfTier = tier;

  /* MEASURED FALLBACK, for when the renderer string is not available.

     Detection above is deliberately conservative: a privacy-hardened
     browser (Firefox under resistFingerprinting) hides
     WEBGL_debug_renderer_info, so glKnown stays false and data-gpu is never
     set — correct, because guessing "software" would strip the page from
     capable readers. But a client that IS rendering in software and hides
     the string then got only half the treatment: the frame-time governors
     would remove the WebGL field and settle the sky, while the seven
     infinite CSS animations kept running, which this change measured at
     8.6fps on their own. The reader stayed stuck there indefinitely.

     So the governors call this when they conclude, by measurement, that the
     machine cannot sustain the page. It flips the same attribute the
     renderer check would have set, which is what the CSS keys off — so the
     animations stop and the glass falls back, by evidence rather than by
     prediction. Idempotent, and it never un-sets a hardware verdict. */
  window.__perfDowngrade = function (reason) {
    var t = window.__perfTier;
    if (!t || t.downgraded) return;
    t.downgraded = true;
    t.softwareGL = true;
    t.name = "minimal";
    t.links = false;
    t.reasons.push("measured:" + (reason || "frame-time"));
    try {
      document.documentElement.setAttribute("data-gpu", "software");
      document.documentElement.setAttribute("data-perf-tier", "minimal");
    } catch (e) {}
  };

  // Light hides every sky layer. Wait for the first night theme before
  // allocating canvases, seeding the simulation or compiling its shader.
  // Event listeners run in registration order, so cosmos still seeds the field.
  window.__whenNight = function (init) {
    function checkTheme() {
      if (document.documentElement.getAttribute("data-theme") === "light") return;
      window.removeEventListener("themechange", checkTheme);
      init();
    }
    window.addEventListener("themechange", checkTheme);
    checkTheme();
  };

  /* AFTER FIRST PAINT, WHEN IDLE — the start gate for the heavy layers.

     cosmos.js (the sky raster and the merger's catch-up simulation) and
     plate-field.js (the shader compile) used to do their set-up work in the
     deferred-script slot, as one block of main-thread work right at load,
     competing with the first paint and the first input. None of it is
     content: the photograph and the words are the hero until the sky fades
     in over them. So each layer asks for this instead.

     The gate is the browser's own first-contentful-paint entry, not "the
     next frame": measured on a loaded machine, a rAF-then-timeout gate let
     the whole sky and merger boot run before the first paint was actually
     presented. Without paint timing it falls back to that next-frame gate,
     and a 3 s cap means a page that somehow never reports one still boots.
     requestIdleCallback then waits for a quiet moment; its timeout caps the
     wait on a page that is never idle, and Safari (no rIC) gets a plain task.
     (A page opened in a background tab never paints, so it boots on the cap;
     its loops still wait for the tab to be shown, as they always did.) */
  var painted = false, waiting = [];
  function idle(fn, timeout) {
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(fn, { timeout: timeout || 1500 });
    else window.setTimeout(fn, 1);
  }
  function onPaint() {
    if (painted) return;
    painted = true;
    var q = waiting; waiting = [];
    q.forEach(function (w) { idle(w[0], w[1]); });
  }
  try {
    var types = (window.PerformanceObserver && PerformanceObserver.supportedEntryTypes) || [];
    if (types.indexOf("paint") >= 0) {
      var po = new PerformanceObserver(function (list) {
        list.getEntries().forEach(function (e) {
          if (e.name === "first-contentful-paint") { po.disconnect(); onPaint(); }
        });
      });
      po.observe({ type: "paint", buffered: true });
      window.setTimeout(onPaint, 3000);
    } else {
      window.requestAnimationFrame(function () { window.setTimeout(onPaint, 0); });
    }
  } catch (e) {
    window.requestAnimationFrame(function () { window.setTimeout(onPaint, 0); });
  }
  window.__whenIdle = function (fn, timeout) {
    if (painted) idle(fn, timeout); else waiting.push([fn, timeout]);
  };

  // A hook for the page and for measurement: lets CSS and a probe see the
  // decision without re-deriving it.
  try {
    document.documentElement.setAttribute("data-perf-tier", name);
    if (touchLite) document.documentElement.classList.add("touch-lite");
    // Separate from the tier on purpose. The tier mixes CPU and memory, but
    // the continuous CSS animations are a RASTERISATION cost: a 2-core
    // machine with a real GPU composites them fine, and should keep them.
    // Only a positively-identified software rasteriser loses them, so this
    // attribute is set only when the renderer is actually known.
    if (glKnown) {
      document.documentElement.setAttribute("data-gpu", softwareGL ? "software" : "hardware");
    }
  } catch (e) {}

  // This deferred script follows the local controls and card sizing. Fetch
  // optional effects only when their existing display rules can use them.
  // Resolve against this script so / and every translated page share a cache.
  var base = document.currentScript.src.replace(/[^/]+$/, "");
  var home = !!document.getElementById("home");
  var root = document.documentElement;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  function motionAllowed() {
    return !reduced.matches && !root.classList.contains("motion-off");
  }

  function load(src, ordered) {
    var script = document.createElement("script");
    script.async = !ordered;
    script.src = src;
    document.head.appendChild(script);
  }

  // The tablet bar is hidden on both phones and desktops. Let CSS decide
  // when it appears, including after rotation, zoom and window resizing.
  var nav = document.getElementById("liquid-nav");
  if (nav) {
    var loadNav = function () { load(base + "liquid-nav.js?v=2"); };
    if (nav.offsetWidth || !("ResizeObserver" in window)) {
      loadNav();
    } else {
      var watch = new ResizeObserver(function () {
        if (!nav.offsetWidth) return;
        watch.disconnect();
        loadNav();
      });
      watch.observe(nav);
    }
  }

  // Keep the still sky for reduced motion. The field needs the visit seed
  // from cosmos, but neither should queue behind third-party scripts.
  window.__whenNight(function () {
    var sky = document.createElement("script");
    sky.src = base + "cosmos.js?v=10";
    if (home && tier.gl && !saveData && motionAllowed()) {
      sky.onload = sky.onerror = function () {
        // A deep link below the hero can skip the shader entirely.
        var hero = document.getElementById("home");
        function loadField() {
          window.__whenNight(function () {
            if (motionAllowed() && !tier.downgraded) load(base + "plate-field.js?v=7");
          });
        }
        if (!("IntersectionObserver" in window)) return loadField();
        var near = new IntersectionObserver(function (entries) {
          if (!entries[entries.length - 1].isIntersecting) return;
          near.disconnect();
          loadField();
        }, { rootMargin: "120px" });
        near.observe(hero);
      };
    }
    document.head.appendChild(sky);
    if (home && tier.name !== "minimal" && motionAllowed()) load(base + "warp.js?v=6");
  });

  if (!home || !motionAllowed() || saveData) return;

  // On narrow screens only the WebGL camera consumes the scroll timeline.
  // Listen until first use so resizing or switching to night still works.
  var wide = window.matchMedia("(min-width: 900px)");
  function checkScrollEffects() {
    if (!motionAllowed()) return;
    if (!wide.matches && (!tier.gl || root.getAttribute("data-theme") === "light")) return;
    window.removeEventListener("themechange", checkScrollEffects);
    if (wide.removeEventListener) wide.removeEventListener("change", checkScrollEffects);
    else if (wide.removeListener) wide.removeListener(checkScrollEffects);

    // async=false on inserted classic scripts downloads in parallel and
    // executes in insertion order without holding DOMContentLoaded.
    var cdn = "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.13.0/";
    load(cdn + "gsap.min.js", true);
    load(cdn + "ScrollTrigger.min.js", true);
    load(cdn + "SplitText.min.js", true);
    load(base + "choreography.js?v=13", true);
  }
  window.addEventListener("themechange", checkScrollEffects);
  if (wide.addEventListener) wide.addEventListener("change", checkScrollEffects);
  else if (wide.addListener) wide.addListener(checkScrollEffects);
  checkScrollEffects();
})();
