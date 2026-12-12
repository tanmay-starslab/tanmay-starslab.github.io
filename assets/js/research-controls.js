/* Independent of the animation CDN. The index links still work in the
   unpinned layout, and the original image/source URLs work without JS. */
(function () {
  "use strict";

  const nav = document.querySelector("#research .rail-nav");
  if (nav) {
    const index = document.createElement("div");
    index.className = "rail-index";
    document.querySelectorAll("#research .research-card[id]").forEach((card, i) => {
      const title = card.querySelector("h3").textContent.trim();
      const link = document.createElement("a");
      link.href = "#" + card.id;
      link.title = title;
      link.setAttribute("aria-label", (i + 1) + ". " + title);
      link.textContent = i + 1;
      const label = document.createElement("span");
      label.textContent = title;
      link.append(label);
      index.append(link);
      card.tabIndex = -1;
    });
    if (index.childElementCount) nav.querySelector(".rail-nav-meter").after(index);
  }

  const links = document.querySelectorAll("figure a.figure-media");
  if (!links.length || !window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal) return;

  const tr = (key, fallback) => (window.I18N && window.I18N[key]) || fallback;
  const zoomIn = tr("js.zoom_in", "Zoom in");
  const zoomOut = tr("js.zoom_out", "Zoom out");
  const close = tr("js.close", "Close");
  const viewer = document.createElement("dialog");
  viewer.className = "figure-viewer";
  viewer.setAttribute("aria-labelledby", "figure-title");
  viewer.innerHTML =
    '<div class="figure-toolbar"><strong id="figure-title"></strong>' +
      '<button type="button">−</button><button type="button">+</button>' +
      '<button type="button" autofocus>×</button></div>' +
    '<div class="figure-window" tabindex="0" role="region" aria-labelledby="figure-title"><img alt=""></div>' +
    '<a target="_blank" rel="noopener"></a>';
  document.body.append(viewer);
  const title = viewer.querySelector("strong");
  const [less, more, done] = viewer.querySelectorAll("button");
  const frame = viewer.querySelector(".figure-window");
  const image = viewer.querySelector("img");
  const source = viewer.querySelector("a");

  for (const [button, label] of [[less, zoomOut], [more, zoomIn], [done, close]]) {
    button.title = label;
    button.setAttribute("aria-label", label);
  }

  // Keep the same point in view when zooming. Panning uses native scrolling,
  // available via keyboard on the focusable viewport as well as by touch.
  let zoom = 1;
  function scale(factor) {
    if (!viewer.open || !image.naturalWidth) return;
    const x = (frame.scrollLeft + frame.clientWidth / 2) / frame.scrollWidth;
    const y = (frame.scrollTop + frame.clientHeight / 2) / frame.scrollHeight;
    zoom = Math.min(8, Math.max(1, zoom * factor));
    // Fit the actual pixels, not a viewport-sized box with letterboxing.
    // A tall plot can double in size and still fit the window horizontally.
    const fit = Math.min(frame.clientWidth / image.naturalWidth, frame.clientHeight / image.naturalHeight);
    image.style.width = Math.floor(image.naturalWidth * fit * zoom) + "px";
    frame.scrollLeft = x * frame.scrollWidth - frame.clientWidth / 2;
    frame.scrollTop = y * frame.scrollHeight - frame.clientHeight / 2;
    less.disabled = zoom === 1;
    more.disabled = zoom === 8;
  }
  image.addEventListener("load", () => scale(0));
  if (window.ResizeObserver) new ResizeObserver(() => scale(1)).observe(frame);
  else window.addEventListener("resize", () => scale(1));
  less.addEventListener("click", () => scale(0.5));
  more.addEventListener("click", () => scale(2));
  done.addEventListener("click", () => viewer.close());
  viewer.addEventListener("click", e => {
    if (e.target === viewer) viewer.close();
  });
  viewer.addEventListener("close", () => image.removeAttribute("src"));

  links.forEach(link => {
    const preview = link.querySelector("img");
    if (!preview) return;
    // The plots already link to full-size files. For a photograph, keep
    // the original credit link intact and provide a separate zoom button.
    const plot = /\.(webp|png|jpe?g)$/i.test(link.pathname);
    const trigger = plot ? link : document.createElement("button");
    const label = link.getAttribute("aria-label") || preview.alt;
    const heading = link.closest("article, section")?.querySelector("h3, h2, h1") || document.querySelector("h1");
    if (plot) {
      link.classList.add("figure-expand");
    } else {
      trigger.className = "figure-expand";
      trigger.type = "button";
      link.after(trigger);
    }
    trigger.title = zoomIn;
    trigger.setAttribute("aria-label", zoomIn + " · " + (heading?.textContent.trim() || label));
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.addEventListener("click", e => {
      if (plot && (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button)) return;
      e.preventDefault();
      title.textContent = heading?.textContent.trim() || label;
      source.textContent = label;
      source.href = link.href;
      image.alt = preview.alt;
      less.disabled = more.disabled = true;
      image.style.width = "0";
      image.src = plot ? link.href : (preview.srcset.split(",").pop().trim().split(/\s+/)[0] || preview.src);
      viewer.showModal();
    });
  });
})();
