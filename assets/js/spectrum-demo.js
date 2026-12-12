// Two weak Gaussian absorption components separated by 40 km/s. Convolving
// with a Gaussian instrumental profile broadens each line but preserves area.
// This illustration uses no simulation data and runs only on input.
(() => {
  const slider = document.getElementById("resolving-power");
  if (!slider) return;
  const figure = slider.closest("figure");
  const curve = figure.querySelector("[data-spectrum]");
  const value = figure.querySelector("output");
  const format = new Intl.NumberFormat(document.documentElement.lang);
  function update() {
    const R = slider.valueAsNumber;
    const sigma = Math.hypot(8, 299792.458 / R / 2.355);
    const line = v => Math.exp(-0.5 * (v / sigma) ** 2) * 8 / sigma;
    const points = [];
    for (let x = 0; x <= 500; x += 2) {
      const v = (x - 250) / 2;
      points.push(x + " " + (15 + 95 * line(v + 20) + 76 * line(v - 20)).toFixed(2));
    }
    curve.setAttribute("d", "M" + points.join("L"));
    value.value = format.format(R);
  }
  update();
  slider.closest("div").hidden = false;
  slider.addEventListener("input", update);
})();
