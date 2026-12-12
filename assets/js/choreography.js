/* CHOREOGRAPHY — the scroll narrative.
   Pure progressive enhancement. If the GSAP CDN is blocked, this returns
   immediately and the page behaves exactly as it does today: every heading
   fully visible, every card in place, scrolling normal. Nothing here is
   load-bearing for content. */
(function () {
  "use strict";

  if (!window.gsap || !window.ScrollTrigger) return;

  var reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  // The page's own motion toggle counts as reduced motion: without this the
  // pinned rail and every scrub timeline keep running for a reader who turned
  // motion off, which is the most visible half of the page's movement.
  if (reduceQuery.matches ||
      document.documentElement.classList.contains("motion-off")) return;

  var g = window.gsap;
  g.registerPlugin(window.ScrollTrigger);
  if (window.SplitText) g.registerPlugin(window.SplitText);

  g.config({ nullTargetWarn: false });
  // limitCallbacks cuts callback churn; ignoreMobileResize avoids the iOS
  // URL-bar refresh storm that otherwise re-measures every trigger on scroll.
  window.ScrollTrigger.config({ limitCallbacks: true, ignoreMobileResize: true });

  // 120Hz ProMotion would double GPU work for no perceptual gain here.
  g.ticker.fps(60);

  // The camera. One plain object that the scroll timelines write and the GL
  // render loop reads — plate-field.js picks it up from window.__cam on every
  // frame, defensively, because this whole file returns early when GSAP is
  // blocked, the viewport is narrow, or motion is switched off.
  //
  // That sentence was previously true only of the first half. Nothing read
  // __cam: the object was tweened every scroll frame and the shader used
  // hardcoded constants, so the velocity trail below animated a number with no
  // consumer. It reads now, and this comment is checkable — grep __cam.
  //
  // ScrollTrigger is NEVER called from inside a rAF.
  var cam = { depth: 0, zoom: 1, spread: 1, warmth: 0.62, exposure: 1, trail: 0 };
  window.__cam = cam;

  // The trail bleeds off on the ticker rather than in the scroll callback,
  // because the moment worth rendering is the one AFTER the reader stops —
  // and that is precisely when no scroll callback runs. 0.90 per frame reaches
  // zero in about a second at 60fps, which is roughly how long a flick reads as
  // still moving.
  function decayTrail() {
    cam.trail *= 0.90;
    if (cam.trail < 0.002) {
      cam.trail = 0;
      g.ticker.remove(decayTrail);
    }
  }

  var mm = g.matchMedia();

  /* ── Beat 1: the vault opens ───────────────────────────────────────────
     NOT pinned. A pin of 1.25 viewports measured out as a full dead screen
     between the hero and #about — the reader scrolls and nothing is there,
     which is the precise failure the brief calls feeling trapped. The same
     camera move reads just as well tied to ordinary scroll, and the page
     keeps its momentum. */
  mm.add("(min-width: 900px) and (prefers-reduced-motion: no-preference)", function () {
    var home = document.querySelector("#home");
    if (!home) return;
    var tl = g.timeline({
      scrollTrigger: {
        trigger: "#home",
        start: "top top",
        end: "bottom top",
        scrub: 0.8,
        invalidateOnRefresh: true
      }
    });
    tl.to(cam, { zoom: 1.28, exposure: 0.62, warmth: 0.9, ease: "none" }, 0)
      .to(".hero-copy", { yPercent: -10, opacity: 0.55, ease: "none" }, 0)
      .to(".hero-portrait", { yPercent: -16, scale: 1.05, ease: "none" }, 0);
    return function () { g.set([".hero-copy", ".hero-portrait"], { clearProps: "all" }); };
  });

  /* ── Beat 3: the page-long flight ─────────────────────────────────────
     getVelocity gives directional cues that scrub alone cannot. Flick down
     hard and the field streaks; stop and it settles. That single behaviour is
     the difference between a page that has animations and one that has mass. */
  g.timeline({
    scrollTrigger: {
      trigger: document.documentElement,
      start: 0,
      end: "max",
      scrub: 1.0,
      invalidateOnRefresh: true,
      onUpdate: function (self) {
        // RAISE, never assign. onUpdate only fires while the scroll position is
        // changing, so an assignment latches: stop scrolling and the last
        // velocity sample is the value forever. Measured before this — trail
        // sat at 1.00 nine hundred milliseconds after the page had stopped
        // moving, so "flick and it streaks, stop and it settles" was half a
        // feature. The decay below is what makes the second half true.
        var v = Math.min(Math.abs(self.getVelocity()) / 2400, 1);
        if (v > cam.trail) {
          if (!cam.trail) g.ticker.add(decayTrail);
          cam.trail = v;
        }
      }
    }
  })
    .to(cam, { depth: 1200, zoom: 1.9, warmth: 1, ease: "none" }, 0)
    .to(cam, { spread: 2.4, ease: "power1.in" }, 0);

  /* ── Beat 4: plate rise ───────────────────────────────────────────────
     gsap.from renders its start state immediately, so a masked line parked at
     yPercent 118 inside overflow:clip IS invisible text. Three guards:
     the CSS never pre-hides a source heading, every split is wrapped in
     try/catch with a clearProps on throw, and a watchdog clears any line still
     parked after 3s. A blocked CDN therefore degrades to plain, fully visible,
     correctly styled headings. */
  function riseHeadings() {
    // Desktop only: on a phone the line rise replayed on every scroll back and read as shaking.
    if (!window.SplitText || !window.matchMedia("(min-width: 900px)").matches) return;
    var targets = document.querySelectorAll("[data-split]");
    if (!targets.length) return;
    targets.forEach(function (el) {
      var split = null;
      try {
        split = new window.SplitText(el, {
          type: "lines",
          linesClass: "split-line",
          aria: "auto"
        });
        g.from(split.lines, {
          // A straight rise, no twist: rotating each line while the page
          // scrolls read as the heading tilting under the reader.
          yPercent: 118,
          duration: 0.9,
          stagger: 0.075,
          ease: "power3.out",
          scrollTrigger: {
            trigger: el,
            start: "top 82%",
            toggleActions: "play none none reverse"
          }
        });
      } catch (e) {
        if (split && split.lines) g.set(split.lines, { clearProps: "transform" });
      }
    });
    // Watchdog, mirroring the reveal failsafe already in the page.
    window.setTimeout(function () {
      document.querySelectorAll(".split-line").forEach(function (l) {
        var t = window.getComputedStyle(l).transform;
        if (t && t !== "none") {
          var m = t.match(/matrix.*\((.+)\)/);
          if (m) {
            var v = m[1].split(", ").map(Number);
            var ty = v.length === 6 ? v[5] : v[13];
            if (Math.abs(ty) > 2) g.set(l, { clearProps: "transform" });
          }
        }
      });
    }, 3000);
  }

  /* ── Beat 5: the card catalogue ───────────────────────────────────────
     #research travels sideways while the page scrolls down. matchMedia gates it
     at 900px and on reduced-motion, and the revert function puts every inline
     style back — so the narrow, printed and reduced-motion pages are the
     original vertical stack and not a stack wearing a dead transform.

     Native fragment jumps cannot account for the transformed row. Use a
     shared set of measured stops for links, keyboard focus and the arrows. */
  mm.add("(min-width: 901px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)", function () {
    var rail = document.querySelector("#research .research-grid");
    var section = document.querySelector("#research");
    if (!rail || !section) return;
    var panels = g.utils.toArray("#research .research-card");
    if (panels.length < 2) return;

    // Leave all cards in a readable stack if the animation CDN is blocked.
    document.documentElement.classList.add("rail-ready");

    // Align both ends of the row with the reading column. On ultrawide
    // displays this keeps the last two stops distinct.
    var container = rail.parentElement;
    var travel = function () {
      var style = getComputedStyle(container);
      return Math.max(0, rail.scrollWidth - container.clientWidth +
        parseFloat(style.paddingLeft) + parseFloat(style.paddingRight));
    };
    function fitCards() {
      var top = rail.getBoundingClientRect().top - section.getBoundingClientRect().top;
      rail.style.setProperty("--available-card-height", Math.max(240, window.innerHeight - top - 16) + "px");
    }
    fitCards();

    // One transform on the rail, not four on the cards: a single promoted
    // layer, and it leaves the cards' own transform property free for the
    // hover tilt.
    var railTween = g.to(rail, {
      x: function () { return -travel(); },
      ease: "none",
      scrollTrigger: {
        trigger: section,
        pin: true,
        // Switching to fixed positioning at the pin boundaries shifts the
        // whole section. Keep it in flow and pin with a transform instead.
        pinType: "transform",
        scrub: 1,
        // end is a FUNCTION so invalidateOnRefresh can re-measure after a
        // resize or a late font load; a number captured at setup time pins for
        // the wrong distance the moment anything reflows.
        end: function () { return "+=" + travel(); },
        invalidateOnRefresh: true
      }
    });

    var nav = section.querySelector(".rail-nav");
    var navOff = function () {};
    if (nav) {
      var curEl = nav.querySelector("[data-rail-current]");
      var barEl = nav.querySelector(".rail-nav-bar");
      var prevBtn = nav.querySelector('[data-rail="prev"]');
      var nextBtn = nav.querySelector('[data-rail="next"]');
      var stops = [];
      var shown = -1;
      // An arrow pressed again while the smooth scroll from the last press is
      // still running counts on from that press, not from where the page has
      // got to so far.
      var pending = -1, pendingAt = 0;
      nav.querySelector("[data-rail-total]").textContent = panels.length;

      var jumps = nav.querySelectorAll(".rail-index a");
      var measureStops = function () {
        var t = travel();
        var width = rail.scrollWidth - t;
        stops = panels.map(function (panel, i) {
          if (!i || !t) return 0;
          if (i === panels.length - 1) return 1;
          var center = panel.offsetLeft - panels[0].offsetLeft + panel.offsetWidth / 2;
          return Math.min(1, Math.max(0, (center - width / 2) / t));
        });
      };
      var indexAt = function (p) {
        var k = 0;
        while (k + 1 < stops.length && p >= (stops[k] + stops[k + 1]) / 2) k++;
        return k;
      };
      function jumpTo(k) {
        var st = railTween.scrollTrigger;
        if (!st || k < 0) return;
        pending = -1;
        window.scrollTo({ top: Math.round(st.start + stops[k] * (st.end - st.start)), behavior: "instant" });
        // A keyboard focus ring must be visible right away, even if a smooth
        // arrow command was still playing. Leave wheel scrolling scrubbed.
        window.ScrollTrigger.update();
        var scrub = st.getTween();
        if (scrub) scrub.progress(1);
      }
      function focusRecovery(e) {
        // Moving the rail under the pointer between down and up eats clicks.
        if (!e.target.matches(":focus-visible")) return;
        jumpTo(panels.indexOf(e.target.closest(".research-card")));
      }
      function followHash() {
        if (!location.hash) return;
        var card = document.getElementById(location.hash.slice(1));
        if (card) jumpTo(panels.indexOf(card));
      }
      function onLoad() {
        // Run once after the font and image refresh has measured pin spacing.
        requestAnimationFrame(followHash);
      }
      var paint = function () {
        var p = railTween.progress();
        var k = indexAt(p);
        barEl.style.transform = "scaleX(" + p.toFixed(4) + ")";
        if (k === shown) return;
        if (jumps[shown]) jumps[shown].removeAttribute("aria-current");
        if (jumps[k]) jumps[k].setAttribute("aria-current", "location");
        shown = k;
        curEl.textContent = k + 1;
        prevBtn.setAttribute("aria-disabled", k === 0 ? "true" : "false");
        nextBtn.setAttribute("aria-disabled", k === stops.length - 1 ? "true" : "false");
      };
      var go = function (dir) {
        var st = railTween.scrollTrigger;
        if (!st) return;
        var k = (pending >= 0 && Date.now() - pendingAt < 1200) ? pending : indexAt(st.progress);
        var to = Math.min(stops.length - 1, Math.max(0, k + dir));
        if (to === k) return;
        pending = to; pendingAt = Date.now();
        var calm = reduceQuery.matches ||
          document.documentElement.classList.contains("motion-off");
        window.scrollTo({
          top: Math.round(st.start + stops[to] * (st.end - st.start)),
          behavior: calm ? "auto" : "smooth"
        });
      };
      var onClick = function (e) {
        var btn = e.target.closest("[data-rail]");
        if (btn) go(btn.getAttribute("data-rail") === "next" ? 1 : -1);
      };
      var onRefresh = function () { fitCards(); measureStops(); paint(); };
      function onJump(e) {
        var link = e.target.closest("a[href^='#']");
        if (!link || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button) return;
        var panel = document.getElementById(link.hash.slice(1));
        var k = panels.indexOf(panel);
        if (k < 0) return;
        e.preventDefault();
        // Same-hash clicks must work too. Use native history for back/forward
        // and let the language picker receive the new fragment.
        if (location.hash !== link.hash) history.pushState(null, "", link.hash);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
        panel.focus({ preventScroll: true });
      }
      document.addEventListener("click", onJump);
      rail.addEventListener("focusin", focusRecovery);
      window.addEventListener("hashchange", followHash);
      window.addEventListener("load", onLoad);

      nav.addEventListener("click", onClick);
      railTween.eventCallback("onUpdate", paint);
      window.ScrollTrigger.addEventListener("refresh", onRefresh);
      measureStops();
      paint();

      navOff = function () {
        document.removeEventListener("click", onJump);
        rail.removeEventListener("focusin", focusRecovery);
        window.removeEventListener("hashchange", followHash);
        window.removeEventListener("load", onLoad);
        if (jumps[shown]) jumps[shown].removeAttribute("aria-current");
        nav.removeEventListener("click", onClick);
        railTween.eventCallback("onUpdate", null);
        window.ScrollTrigger.removeEventListener("refresh", onRefresh);
        barEl.style.transform = "";
      };
    }

    return function () {
      document.documentElement.classList.remove("rail-ready");
      navOff();
      rail.style.removeProperty("--available-card-height");
      g.set(rail, { clearProps: "all" });
      g.set(panels, { clearProps: "all" });
    };
  });

  /* ── Research cards arrive off a 3D floor ─────────────────────────────── */
  mm.add("(min-width: 900px) and (prefers-reduced-motion: no-preference)", function () {
    // #research is excluded here: above 900px those cards belong to the rail,
    // and two tweens writing `transform` on one element is how a card ends up
    // parked at rotateX(-18deg) forever.
    var cards = g.utils.toArray("#past-projects .project-card");
    if (!cards.length) return;
    g.from(cards, {
      // A plain rise and fade. The old 3D swing (rotateX -18deg about a point
      // behind the card) felt like the cards tipping, and cost a 3D layer
      // per card while it ran.
      y: 32,
      opacity: 0,
      duration: 0.9,
      stagger: 0.08,
      ease: "power3.out",
      scrollTrigger: { trigger: cards[0], start: "top 86%", once: true }
    });
    return function () { g.set(cards, { clearProps: "all" }); };
  });

  // Every start/end would otherwise be computed against unloaded fonts and
  // images, so both of these matter.
  window.addEventListener("load", function () { window.ScrollTrigger.refresh(); });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      // Splitting the heading above Research changes the pin's start offset.
      riseHeadings();
      window.ScrollTrigger.refresh();
    });
  } else {
    riseHeadings();
  }

  // Reduced motion can be switched on mid-session: tear everything down and
  // restore the static page.
  var onRM = function (e) {
    if (!e.matches) return;
    window.ScrollTrigger.getAll().forEach(function (t) { t.kill(); });
    g.globalTimeline.clear();
    g.set("[data-split] .split-line, .hero-copy, .hero-portrait, .research-card, .project-card",
      { clearProps: "all" });
  };
  if (typeof reduceQuery.addEventListener === "function") reduceQuery.addEventListener("change", onRM);
  else if (typeof reduceQuery.addListener === "function") reduceQuery.addListener(onRM);
})();
