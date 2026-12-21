const signalType = document.getElementById("signal-type");
const homeColumn = document.querySelector(".content-column");
const homeIntro = document.querySelector(".home-intro");
const viewToggle = document.querySelector(".view-toggle");
const signalLab = document.querySelector(".signal-lab");
const signalGrid = document.querySelector(".signal-grid");
const signalControl = document.querySelector(".signal-control");
const harmonicControls = document.querySelector(".signal-harmonics");
const chipSequence = document.getElementById("chip-sequence");
const harmonicInput = document.getElementById("harmonic-count");
const harmonicStepButtons = document.querySelectorAll("[data-harmonic-step]");
const timeDomainCaption = document.getElementById("time-domain-caption");
const timeDomainPlot = document.getElementById("time-domain-plot");
const frequencyDomainPlot = document.getElementById("frequency-domain-plot");

const BRAILLE_BITS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
];
const BRAILLE_BLANK = String.fromCharCode(0x2800);
const TAU = 2 * Math.PI;
const WAVE_SCROLL_SECONDS = 10;
const TARGET_FRAME_INTERVAL = 1000 / 30;
const minHarmonicValue = 1;
const maxHarmonicValue = 99;
const visibleHarmonics = 20;
const maxPlotColumns = 82;
const amplitudeLimit = 1.3;
const timeRows = 10;
const frequencyRows = 9;

const waveforms = {
  sine: { step: 0, coefficient: () => 1 },
  square: { step: 2, coefficient: (n) => 4 / (Math.PI * n) },
  triangle: {
    step: 2,
    coefficient: (n) => (8 * (-1) ** ((n - 1) / 2)) / (Math.PI * n) ** 2,
  },
  sawtooth: {
    step: 1,
    coefficient: (n) => (2 * (-1) ** (n + 1)) / (Math.PI * n),
  },
  pulse: {
    // Alternating positive and negative pulses, each one sixth of a period wide.
    step: 2,
    coefficient: (n) => (4 * Math.cos((n * Math.PI) / 3)) / (Math.PI * n),
  },
  trapezoid: {
    // Each ramp and each flat section lasts a quarter period.
    step: 2,
    coefficient: (n) => (16 * Math.sin((n * Math.PI) / 4)) / (Math.PI * n) ** 2,
  },
  barker: {
    step: 0,
    chips: [1, 1, 1, 1, 1, -1, -1, 1, 1, -1, 1, -1, 1],
  },
};

let plotColumns = maxPlotColumns;
let plotCellRatio = 1;

function mapRange(value, inMin, inMax, outMin, outMax) {
  return outMin + ((value - inMin) * (outMax - outMin)) / (inMax - inMin);
}

function createPixelCanvas(width, height) {
  return Array.from({ length: height }, () => new Uint8Array(width));
}

function plotPixelWidth() {
  return plotColumns * 2 - 1;
}

function plotPixelHeight(rows) {
  return rows * 4 - 1;
}

function writeText(line, col, text) {
  for (let i = 0; i < text.length; i += 1) {
    const targetCol = col + i;

    if (targetCol >= 0 && targetCol < line.length) {
      line[targetCol] = text[i];
    }
  }
}

function setPixel(canvas, x, y) {
  if (y < 0 || y >= canvas.length) {
    return;
  }

  if (x < 0 || x >= canvas[y].length) {
    return;
  }

  canvas[y][x] = 1;
}

function drawHorizontalLine(canvas, y, xStart, xEnd) {
  for (let x = Math.min(xStart, xEnd); x <= Math.max(xStart, xEnd); x += 1) {
    setPixel(canvas, x, y);
  }
}

function drawVerticalLine(canvas, x, yStart, yEnd) {
  for (let y = Math.min(yStart, yEnd); y <= Math.max(yStart, yEnd); y += 1) {
    setPixel(canvas, x, y);
  }
}

function drawLine(canvas, startX, startY, endX, endY) {
  let x0 = startX;
  let y0 = startY;
  const x1 = endX;
  const y1 = endY;
  const deltaX = Math.abs(x1 - x0);
  const stepX = x0 < x1 ? 1 : -1;
  const deltaY = -Math.abs(y1 - y0);
  const stepY = y0 < y1 ? 1 : -1;
  let error = deltaX + deltaY;

  while (true) {
    setPixel(canvas, x0, y0);

    if (x0 === x1 && y0 === y1) {
      break;
    }

    const twiceError = 2 * error;

    if (twiceError >= deltaY) {
      error += deltaY;
      x0 += stepX;
    }

    if (twiceError <= deltaX) {
      error += deltaX;
      y0 += stepY;
    }
  }
}

function pixelCanvasToBrailleRows(canvas) {
  const rows = [];
  const pixelHeight = canvas.length;
  const pixelWidth = canvas[0].length;
  const charRows = Math.ceil(pixelHeight / 4);
  const charCols = Math.ceil(pixelWidth / 2);

  for (let charRow = 0; charRow < charRows; charRow += 1) {
    let line = "";

    for (let charCol = 0; charCol < charCols; charCol += 1) {
      let mask = 0;

      for (let dy = 0; dy < 4; dy += 1) {
        for (let dx = 0; dx < 2; dx += 1) {
          const x = charCol * 2 + dx;
          const y = charRow * 4 + dy;

          if (y < pixelHeight && x < pixelWidth && canvas[y][x]) {
            mask |= BRAILLE_BITS[dy][dx];
          }
        }
      }

      line += mask === 0 ? BRAILLE_BLANK : String.fromCharCode(0x2800 + mask);
    }

    rows.push(line);
  }

  return rows;
}

function renderPlot(plot, canvas, axisY, axisLabel, labels, footerEntries) {
  drawHorizontalLine(canvas, axisY, 0, canvas[0].length - 1);
  const rows = pixelCanvasToBrailleRows(canvas);
  const labelWidth = 4;
  const prefixWidth = labelWidth + 1;

  // Keep the labels in place while the Braille trace animates.
  if (!plot.childElementCount) {
    const labelLookup = new Map(labels);
    const axisRow = Math.floor(axisY / 4);
    rows.forEach((_, index) => {
      const trace = document.createElement("span");
      trace.className = "plot-trace";
      const label = labelLookup.get(index) ?? "";
      const suffix = index === axisRow ? ` ${axisLabel}` : "";
      plot.append(`${label.padStart(labelWidth)} `, trace, `${suffix}\n`);
    });
    plot.append(document.createTextNode(""));
  }
  rows.forEach((row, index) => {
    plot.children[index].textContent = `|${row}`;
  });

  // Braille glyphs can come from a fallback font with a different advance.
  const footerWidth = Math.round(plotColumns * plotCellRatio);
  const footer = Array(prefixWidth + 1 + footerWidth).fill(" ");

  for (const [column, text] of footerEntries) {
    const center = column * plotCellRatio;
    const start = Math.round(center - (text.length - 1) / 2);
    const clamped = Math.max(0, Math.min(footerWidth - text.length, start));
    writeText(footer, prefixWidth + 1 + clamped, text);
  }

  plot.lastChild.textContent = footer.join("").trimEnd();
}

function chipSpectrum(chips) {
  const count = chips.length;
  const mean = chips.reduce((sum, chip) => sum + chip, 0) / count;
  const harmonics = [{ order: 0, amplitude: Math.abs(mean) }];

  // Each chip is held for 1/count of a period. Its rectangular pulse
  // contributes a sinc envelope to the one-sided Fourier magnitudes.
  for (let order = 1; order <= visibleHarmonics; order++) {
    if (order % count === 0) continue;
    const angle = TAU * order / count;
    let real = 0;
    let imag = 0;
    chips.forEach((chip, index) => {
      real += chip * Math.cos(angle * index);
      imag -= chip * Math.sin(angle * index);
    });
    const envelope = Math.abs(Math.sin(angle / 2) / (angle / 2));
    const amplitude = (2 * Math.hypot(real, imag) * envelope) / count;
    harmonics.push({ order, amplitude });
  }
  return harmonics;
}

function createSignal(waveform, harmonicLimit) {
  if (waveform.chips) {
    return { chips: waveform.chips, harmonics: chipSpectrum(waveform.chips) };
  }

  const harmonics = [];

  for (let order = 1; order <= harmonicLimit; order += waveform.step || 1) {
    harmonics.push({ order, amplitude: waveform.coefficient(order) });
  }

  return { harmonicLimit, harmonics };
}

function signalValue(time, signal) {
  if (signal.chips) {
    const count = signal.chips.length;
    return signal.chips[Math.floor((time / TAU) * count) % count];
  }

  let value = 0;

  for (const { order, amplitude } of signal.harmonics) {
    value += amplitude * Math.sin(order * time);
  }

  return value;
}

function renderTimeDomain(signal, phase = 0) {
  const pixelWidth = plotPixelWidth();
  const pixelHeight = plotPixelHeight(timeRows);
  const canvas = createPixelCanvas(pixelWidth, pixelHeight);
  const sampleCount = signal.chips
    ? pixelWidth - 1
    : Math.max(pixelWidth - 1, 3 * signal.harmonicLimit);
  let previousPoint = null;

  for (let sample = 0; sample <= sampleCount; sample += 1) {
    const x = Math.round((sample / sampleCount) * (pixelWidth - 1));
    const time = (TAU * sample) / sampleCount + phase;
    const value = signalValue(time, signal);
    const y = Math.round(
      mapRange(value, -amplitudeLimit, amplitudeLimit, pixelHeight - 1, 0),
    );

    if (previousPoint && signal.chips) {
      drawVerticalLine(canvas, x, previousPoint.y, y);
    } else if (previousPoint) {
      drawLine(canvas, previousPoint.x, previousPoint.y, x, y);
    }

    previousPoint = { x, y };
  }

  const axisY = Math.round((pixelHeight - 1) / 2);
  const labels = [
    [0, String(amplitudeLimit)],
    [Math.floor(axisY / 4), "0"],
    [timeRows - 1, String(-amplitudeLimit)],
  ];
  const footer = [
    [(plotColumns - 1) / 2, "π"],
    [plotColumns - 1, "2π"],
  ];

  timeDomainCaption.textContent = `x(t + ${(phase / Math.PI).toFixed(2)}π)`;
  renderPlot(timeDomainPlot, canvas, axisY, "t", labels, footer);
}

function renderFrequencyDomain(signal) {
  const firstOrder = signal.chips ? 0 : 1;
  function frequencyStemColumn(order) {
    return Math.round(mapRange(order, firstOrder, visibleHarmonics, 0, plotColumns - 1));
  }

  const pixelHeight = plotPixelHeight(frequencyRows);
  const canvas = createPixelCanvas(plotPixelWidth(), pixelHeight);
  const baseline = pixelHeight - 1;

  for (const { order, amplitude } of signal.harmonics) {
    if (order > visibleHarmonics) {
      break;
    }

    const x = frequencyStemColumn(order) * 2;
    const height = Math.max(
      1,
      Math.round((Math.abs(amplitude) / amplitudeLimit) * baseline),
    );
    drawVerticalLine(canvas, x, baseline - height, baseline);
  }

  const labels = [
    [0, String(amplitudeLimit)],
    [frequencyRows - 1, "0"],
  ];
  const footer = [firstOrder, 5, 10, 15, visibleHarmonics].map((order) => [
    frequencyStemColumn(order),
    String(order),
  ]);

  renderPlot(frequencyDomainPlot, canvas, baseline, "f", labels, footer);
}

let activeSignal;
let requestedHarmonic = Number(harmonicInput.value);
let animationPhase = 0;
let previousAnimationTime = null;
let lastFrameTime = 0;
let animationFrameId = null;
let plotsInView = false;

function clampHarmonicValue(value, step) {
  if (step === 0) {
    return minHarmonicValue;
  }

  const clamped = Math.max(minHarmonicValue, Math.min(maxHarmonicValue, value));
  return clamped - ((clamped - minHarmonicValue) % step);
}

function renderSignal(commitInput = true) {
  const waveform = waveforms[signalType.value];
  const harmonicLimit = clampHarmonicValue(requestedHarmonic, waveform.step);
  activeSignal = createSignal(waveform, harmonicLimit);
  harmonicControls.hidden = Boolean(waveform.chips);
  chipSequence.hidden = !waveform.chips;
  if (waveform.chips) {
    chipSequence.textContent = waveform.chips.map((chip) => chip > 0 ? "+" : "−").join("");
  }

  if (commitInput) {
    harmonicInput.value = String(harmonicLimit);
  }

  harmonicInput.setAttribute("aria-valuenow", String(harmonicLimit));
  harmonicInput.disabled = waveform.step === 0;
  harmonicStepButtons.forEach((button) => {
    const increment = Number(button.dataset.harmonicStep) * waveform.step;
    const next = harmonicLimit + increment;
    button.disabled =
      harmonicInput.disabled || next < minHarmonicValue || next > maxHarmonicValue;
  });

  timeDomainPlot.setAttribute(
    "aria-label",
    waveform.chips
      ? "Time-domain plot of the repeating 13-chip Barker code"
      : `Time-domain plot of the ${signalType.value} wave through harmonic ${harmonicLimit}`,
  );
  frequencyDomainPlot.setAttribute(
    "aria-label",
    waveform.chips
      ? "One-sided Barker-13 amplitude spectrum from DC through harmonic 20"
      : "One-sided amplitude spectrum of the first 20 harmonics",
  );
  renderTimeDomain(activeSignal, animationPhase);
  renderFrequencyDomain(activeSignal);
}

function updateHarmonicInput(event) {
  if (harmonicInput.disabled) {
    return;
  }

  const text = harmonicInput.value.trim();
  const value = /^[+-]?\d+$/.test(text) ? Number(text) : NaN;

  if (event.type === "input" && !Number.isFinite(value)) {
    return;
  }

  requestedHarmonic = Number.isFinite(value) ? value : activeSignal.harmonicLimit;
  renderSignal(event.type !== "input");
}

function stepHarmonicInput(direction) {
  const waveform = waveforms[signalType.value];
  requestedHarmonic = activeSignal.harmonicLimit + direction * waveform.step;
  renderSignal();
}

const fontMeasure = document.createElement("canvas").getContext("2d");

function fitPlots() {
  const font = getComputedStyle(timeDomainPlot);
  fontMeasure.font = `${font.fontSize} ${font.fontFamily}`;
  const characterWidth = fontMeasure.measureText("0").width;
  const cellWidth = Math.max(
    characterWidth,
    fontMeasure.measureText(BRAILLE_BLANK).width,
    fontMeasure.measureText("⣿").width,
  );
  // Leave room for the y-axis and the trailing axis label.
  const availableColumns = Math.floor(
    (signalLab.clientWidth - 3 * characterWidth) / cellWidth,
  );
  const columns = Math.max(
    visibleHarmonics + 2,
    Math.min(maxPlotColumns, availableColumns),
  );

  const cellRatio = cellWidth / characterWidth;
  if (columns !== plotColumns || cellRatio !== plotCellRatio) {
    plotColumns = columns;
    plotCellRatio = cellRatio;
    renderTimeDomain(activeSignal, animationPhase);
    renderFrequencyDomain(activeSignal);
  }
}

function animateTimeDomain(timestamp) {
  if (previousAnimationTime === null) {
    previousAnimationTime = timestamp;
  }

  const elapsed = Math.min(timestamp - previousAnimationTime, 100);
  previousAnimationTime = timestamp;
  animationPhase =
    (animationPhase + (elapsed / 1000) * (TAU / WAVE_SCROLL_SECONDS)) % TAU;

  if (timestamp - lastFrameTime >= TARGET_FRAME_INTERVAL) {
    renderTimeDomain(activeSignal, animationPhase);
    lastFrameTime = timestamp;
  }

  animationFrameId = requestAnimationFrame(animateTimeDomain);
}

function updateAnimation() {
  if (document.hidden || signalLab.inert || !plotsInView) {
    if (animationFrameId !== null) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }
    return;
  }

  if (animationFrameId === null) {
    previousAnimationTime = null;
    lastFrameTime = 0;
    animationFrameId = requestAnimationFrame(animateTimeDomain);
  }
}

function updateHomeView() {
  const split = document.body.classList.contains("is-split");
  const travel = document.documentElement.scrollHeight - window.innerHeight;
  const showPlots = split && window.scrollY >= travel / 2;
  homeIntro.inert = showPlots;
  signalLab.inert = split && !showPlots;
  const next = showPlots ? "links" : "graphs";
  if (viewToggle.textContent !== `[${next}]`) {
    viewToggle.textContent = `[${next}]`;
  }
  updateAnimation();
}

function fitHomeView() {
  // Exclude the extra space around the centered plots in the split view.
  const gap = parseFloat(getComputedStyle(homeColumn).rowGap);
  const signalHeight =
    signalControl.getBoundingClientRect().bottom -
    signalGrid.getBoundingClientRect().top;
  const required = homeIntro.offsetHeight + gap + signalHeight;
  document.body.classList.toggle("is-split", required > homeColumn.clientHeight);
  updateHomeView();
}

viewToggle.addEventListener("click", () => {
  window.scrollTo(0, homeIntro.inert ? 0 : document.documentElement.scrollHeight);
});
signalType.addEventListener("change", () => renderSignal());
harmonicInput.addEventListener("input", updateHarmonicInput);
harmonicInput.addEventListener("blur", updateHarmonicInput);
harmonicInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    harmonicInput.blur();
  } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    event.preventDefault();
    stepHarmonicInput(event.key === "ArrowUp" ? 1 : -1);
  }
});
harmonicStepButtons.forEach((button) => {
  button.addEventListener("click", () => {
    stepHarmonicInput(Number(button.dataset.harmonicStep));
  });
});
renderSignal();
fitPlots();
fitHomeView();
const homeObserver = new ResizeObserver(fitHomeView);
[homeColumn, homeIntro, signalGrid, signalControl].forEach((panel) => {
  homeObserver.observe(panel);
});
window.addEventListener("scroll", updateHomeView, { passive: true });
new ResizeObserver(fitPlots).observe(signalLab);
document.fonts.ready.then(fitPlots);
document.addEventListener("visibilitychange", updateAnimation);
new IntersectionObserver(([entry]) => {
  plotsInView = entry.isIntersecting;
  updateAnimation();
}).observe(signalGrid);
