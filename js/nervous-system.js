(function () {
  const POINT_COUNT = 90;
  const CY = 280;
  const LINE_X1 = 80;
  const LINE_X2 = 920;

  const COLOR_STRESS = { r: 232, g: 85, b: 50 };
  const COLOR_CALM = { r: 107, g: 158, b: 122 };

  const AMP_START = 34;
  const AMP_END = 11;
  const MIN_WAVE_AMP = 5;
  const MOTION_SPEED = 4;
  const CALM_COLOR_THRESHOLD = 0.5;
  const ICON_FLY_START = 0.08;
  const ICON_FLY_STAGGER = 0.048;
  const ICON_FLY_DURATION = 0.11;
  const END_DYNAMIC_BLEND_START = 0.48;
  const END_DYNAMIC_BLEND_END = 0.62;
  const END_DYNAMIC_AMP = 26;
  const END_DYNAMIC_CYCLES = 3.5;
  const END_DYNAMIC_BPM = 48;
  const MOTION_FLOOR = 0.24;
  const DECEL_POWER = 2.35;
  const PROGRESS_SMOOTH = 0.11;
  /** Old scroll point where the story is cut (40% on previous track). */
  const SCROLL_CUTOFF = 0.4;
  /** Previous mapping: animation reached 1.0 at 90% scroll. */
  const LEGACY_ANIMATION_END = 0.9;
  /** Max animation progress on the shortened track (state at old 40% scroll). */
  const ANIMATION_MAX = SCROLL_CUTOFF / LEGACY_ANIMATION_END;

  /** Final act: the calm line morphs into a heart over the last bit of scroll. */
  const MORPH_START = 0.78;
  const MORPH_END = 0.96;
  /** Nodes + connectors fade out just before the heart fully forms. */
  const NODE_FADE_START = 0.72;
  const NODE_FADE_END = 0.86;
  const HEART_CENTER_X = 500;
  const HEART_CENTER_Y = 280;
  const HEART_SIZE = 300;
  const HEART_PULSE_AMP = 0.035;

  const NODES = [
    { x: 200, side: "above", labelY: 88 },
    { x: 400, side: "below", labelY: 472 },
    { x: 600, side: "above", labelY: 88 },
    { x: 800, side: "below", labelY: 472 },
  ];

  let section = null;
  let trackEl = null;
  let pathEl = null;
  let connectorsGroup = null;
  let anchorsGroup = null;
  let hintEl = null;
  let nodeEls = [];
  let connectorEls = [];
  let anchorEls = [];
  let reducedMotion = false;
  let rafId = null;
  let isVisible = false;
  let linePoints = [];
  let heartPoints = [];
  let smoothScrollProgress = 0;
  let progressEl = null;
  const hapticFired = new Set();

  function clamp(v, min, max) {
    return Math.min(Math.max(v, min), max);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeInOut(t) {
    return t * t * (3 - 2 * t);
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function easeOutQuad(t) {
    return 1 - (1 - t) * (1 - t);
  }

  function phaseProgress(progress, start, end) {
    if (progress <= start) return 0;
    if (progress >= end) return 1;
    return (progress - start) / (end - start);
  }

  function lerpColor(c1, c2, t) {
    return `rgb(${Math.round(lerp(c1.r, c2.r, t))}, ${Math.round(lerp(c1.g, c2.g, t))}, ${Math.round(lerp(c1.b, c2.b, t))})`;
  }

  function hecticLevel(progress) {
    return 1 - easeInOut(phaseProgress(progress, 0, 0.18));
  }

  function calmLevel(progress) {
    return easeInOut(phaseProgress(progress, 0.18, 0.52));
  }

  function breathLevel(progress) {
    return easeInOut(phaseProgress(progress, 0.48, 0.68));
  }

  function settleLevel(progress) {
    return Math.max(calmLevel(progress), breathLevel(progress));
  }

  function endDynamicLevel(progress) {
    return easeInOut(phaseProgress(progress, END_DYNAMIC_BLEND_START, END_DYNAMIC_BLEND_END));
  }

  function motionAmp(progress) {
    const hectic = hecticLevel(progress);
    const startScale = hectic > 0 ? lerp(0.9, 1, hectic) : 1;
    return lerp(AMP_START * startScale, AMP_END, settleLevel(progress));
  }

  function restlessness(progress) {
    const endDyn = endDynamicLevel(progress);
    return lerp(1, 0, settleLevel(progress)) * (1 - endDyn * 0.98);
  }

  function buildLinePoints() {
    linePoints = [];
    for (let i = 0; i < POINT_COUNT; i++) {
      const t = i / (POINT_COUNT - 1);
      linePoints.push({ x: lerp(LINE_X1, LINE_X2, t), y: CY });
    }
  }

  /** Parametric heart curve, mapped to POINT_COUNT and centered in the viewBox. */
  function buildHeartPoints() {
    const raw = [];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < POINT_COUNT; i++) {
      const t = (i / (POINT_COUNT - 1)) * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      // Flip y: math is y-up, SVG is y-down.
      const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      raw.push({ x: hx, y: hy });
      minX = Math.min(minX, hx);
      maxX = Math.max(maxX, hx);
      minY = Math.min(minY, hy);
      maxY = Math.max(maxY, hy);
    }

    const rawHeight = maxY - minY || 1;
    const scale = HEART_SIZE / rawHeight;
    const cxRaw = (minX + maxX) / 2;
    const cyRaw = (minY + maxY) / 2;

    heartPoints = raw.map((p) => ({
      x: HEART_CENTER_X + (p.x - cxRaw) * scale,
      y: HEART_CENTER_Y + (p.y - cyRaw) * scale,
    }));
  }

  /** 0 → 1 across the final stretch of scroll, where the line becomes a heart. */
  function morphLevel(scrollProgress) {
    return easeInOut(phaseProgress(scrollProgress, MORPH_START, MORPH_END));
  }

  /** 1 → 0 multiplier so nodes/connectors fade out before the heart forms. */
  function nodeFadeOut(scrollProgress) {
    return 1 - clamp(phaseProgress(scrollProgress, NODE_FADE_START, NODE_FADE_END), 0, 1);
  }

  function lineIndexForX(x) {
    const t = (x - LINE_X1) / (LINE_X2 - LINE_X1);
    return clamp(Math.round(t * (POINT_COUNT - 1)), 0, POINT_COUNT - 1);
  }

  function noise(x, time, amp) {
    return (
      Math.sin(x * 0.05 + time * 0.007) * amp +
      Math.sin(x * 0.11 + time * 0.011) * amp * 0.65 +
      Math.sin(x * 0.23 + time * 0.016) * amp * 0.4 +
      Math.sin(x * 0.41 + time * 0.024) * amp * 0.2
    );
  }

  function spikeNoise(i, time, amp) {
    return Math.sin(i * 2.1 + time * 0.019) * Math.sin(time * 0.031 + i * 0.7) * amp * 0.45;
  }

  function alwaysWaveOffset(i, time, amp) {
    const t = i / (POINT_COUNT - 1);
    if (reducedMotion) {
      return Math.sin(t * Math.PI * 2.5 + time * 0.0004) * amp;
    }
    return (
      Math.sin(t * Math.PI * 2.8 + time * 0.00135) * amp * 0.65 +
      Math.sin(t * Math.PI * 1.4 - time * 0.001) * amp * 0.35
    );
  }

  function dynamicEndWaveOffset(i, time, amp) {
    const xNorm = i / (POINT_COUNT - 1);
    const beatHz = END_DYNAMIC_BPM / 60;
    const travel = xNorm * END_DYNAMIC_CYCLES * Math.PI * 2;
    const pulse = reducedMotion ? 0 : time * 0.001 * beatHz * Math.PI * 2;
    return Math.sin(travel + pulse) * amp;
  }

  function getRawProgress() {
    const el = trackEl || section;
    if (!el) return 0;
    const total = el.offsetHeight - window.innerHeight;
    if (total <= 0) return 0;
    return clamp(-el.getBoundingClientRect().top, 0, total) / total;
  }

  function mapAnimationProgress(scrollProgress) {
    return clamp(scrollProgress * ANIMATION_MAX, 0, ANIMATION_MAX);
  }

  /** Continuous deceleration — no step, never reaches zero. */
  function scrollTimeScale(scrollProgress) {
    const p = clamp(scrollProgress, 0, 1);
    return MOTION_FLOOR + (1 - MOTION_FLOOR) * Math.pow(1 - p, DECEL_POWER);
  }

  function endAmplitudeBoost(scrollProgress) {
    const p = clamp(scrollProgress, 0, 1);
    return lerp(1, 1.1, easeOutQuad(p));
  }

  function smoothScrollProgressStep(raw) {
    if (reducedMotion) return raw;
    return lerp(smoothScrollProgress, raw, PROGRESS_SMOOTH);
  }

  function updateProgressDisplay(scrollProgress) {
    if (!progressEl) return;
    progressEl.textContent = `${Math.round(clamp(scrollProgress, 0, 1) * 100)}%`;
  }

  function triggerHaptic(type = "light") {
    if (!navigator.vibrate || reducedMotion) return;
    const patterns = {
      light: 8,
      medium: [12, 36, 12],
      milestone: [10, 28, 10],
    };
    navigator.vibrate(patterns[type] || patterns.light);
  }

  function checkHaptics(scrollProgress, animationProgress) {
    [0.25, 0.5, 0.75, 1].forEach((milestone) => {
      const key = `milestone-${milestone}`;
      if (scrollProgress >= milestone && !hapticFired.has(key)) {
        hapticFired.add(key);
        triggerHaptic(milestone === 1 ? "milestone" : "light");
      }
    });

    if (animationProgress >= 0.5 && !hapticFired.has("calm")) {
      hapticFired.add("calm");
      triggerHaptic("medium");
    }

    if (animationProgress >= END_DYNAMIC_BLEND_START && !hapticFired.has("end-dynamic")) {
      hapticFired.add("end-dynamic");
      triggerHaptic("light");
    }
  }

  function isCalmState(progress) {
    return calmLevel(progress) >= CALM_COLOR_THRESHOLD;
  }

  function nodeReveal(progress, index) {
    const start = ICON_FLY_START + index * ICON_FLY_STAGGER;
    const motionEnd = start + ICON_FLY_DURATION;
    const fadeEnd = start + ICON_FLY_DURATION * 0.72;
    const motionT = clamp(phaseProgress(progress, start, motionEnd), 0, 1);
    const fadeT = clamp(phaseProgress(progress, start, fadeEnd), 0, 1);
    return {
      motion: easeOutCubic(motionT),
      opacity: easeOutQuad(fadeT),
    };
  }

  function nodeVisibility(progress, index) {
    return nodeReveal(progress, index).motion;
  }

  function computePoints(progress, time, scrollProgress, morph) {
    const amp = motionAmp(progress);
    const restless = restlessness(progress);
    const endDyn = endDynamicLevel(progress);
    const speed = reducedMotion ? 1 : MOTION_SPEED * scrollTimeScale(scrollProgress);
    const scaledTime = time * scrollTimeScale(scrollProgress);
    const ampBoost = endAmplitudeBoost(scrollProgress);
    const minAmp = MIN_WAVE_AMP + amp * 0.15;
    // Damp all residual wave motion as the heart takes over.
    const waveDamp = 1 - morph;
    const earlyWaveAmp = Math.max(minAmp, 4.5) * (1 - endDyn) * waveDamp;
    const endWaveAmp = END_DYNAMIC_AMP * lerp(0.5, 1.15, endDyn) * ampBoost * waveDamp;

    // Gentle heartbeat once the heart is mostly formed.
    let heartScale = 1;
    if (morph > 0.5 && !reducedMotion) {
      const beat = (morph - 0.5) / 0.5;
      heartScale = 1 + Math.sin(time * 0.0016) * HEART_PULSE_AMP * beat;
    }

    const points = [];

    for (let i = 0; i < POINT_COUNT; i++) {
      const lp = linePoints[i];
      let x = lp.x;
      let y = lp.y;

      if (earlyWaveAmp > 0.5) {
        y += alwaysWaveOffset(i, scaledTime, earlyWaveAmp);
      }

      if (endDyn > 0.02 && waveDamp > 0.01) {
        y += dynamicEndWaveOffset(i, scaledTime, endWaveAmp * endDyn);
      }

      if (restless > 0.02 && waveDamp > 0.01) {
        const chaosBlend = 1 - endDyn * 0.95;
        const flicker = reducedMotion ? 1 : 1 + Math.sin(time * 0.022 + i * 0.55) * 0.35 * restless * chaosBlend;
        const mainAmp = amp * flicker * chaosBlend * waveDamp;

        y += noise(i * 14 + x * 0.06, time * speed, mainAmp);

        if (restless > 0.05) {
          y += spikeNoise(i, time * speed, mainAmp * restless);
        }
      }

      if (morph > 0.001) {
        const hp = heartPoints[i];
        const hx = HEART_CENTER_X + (hp.x - HEART_CENTER_X) * heartScale;
        const hy = HEART_CENTER_Y + (hp.y - HEART_CENTER_Y) * heartScale;
        x = lerp(x, hx, morph);
        y = lerp(y, hy, morph);
      }

      points.push({ x, y });
    }

    return points;
  }

  function lineColor(progress, morph) {
    const calmT = Math.max(calmLevel(progress), morph || 0);
    return lerpColor(COLOR_STRESS, COLOR_CALM, calmT);
  }

  function pointsToPath(points) {
    if (!points.length) return "";
    let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 1; i < points.length; i++) {
      d += ` L ${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)}`;
    }
    return d;
  }

  function updateNodes(progress, time, color, scrollProgress, fade) {
    const restless = restlessness(progress);
    const calm = isCalmState(progress);
    const timeScale = scrollTimeScale(scrollProgress);

    nodeEls.forEach((el, i) => {
      const reveal = nodeReveal(progress, i);
      const vis = reveal.motion;
      const node = NODES[i];
      const flyDistance = 36;
      const flyOffset = (1 - vis) * flyDistance * (node.side === "above" ? -1 : 1);
      const scale = lerp(0.78, 1, reveal.motion);
      const opacity = reveal.opacity * fade;

      el.style.opacity = String(opacity);
      el.classList.toggle("is-visible", opacity > 0.08);
      el.classList.toggle("is-calm-state", calm);

      const shakeY =
        restless * vis * (reducedMotion ? 0 : noise(i * 15 + 50, time * MOTION_SPEED * timeScale, 1.5));
      el.style.transform = `translate(-50%, ${flyOffset + shakeY}px) scale(${scale})`;

      const iconEl = el.querySelector(".ns-scroll__node-icon");
      if (iconEl) {
        iconEl.style.setProperty("--ns-node-border", color);
        iconEl.style.boxShadow = calm
          ? "0 4px 16px rgba(107, 158, 122, 0.22)"
          : `0 4px 14px rgba(232, 85, 50, ${0.2 + restless * 0.3})`;
      }
    });
  }

  function updateConnectors(points, progress, color, fade) {
    const calm = isCalmState(progress);

    NODES.forEach((node, i) => {
      const idx = lineIndexForX(node.x);
      const anchor = points[idx];
      const connector = connectorEls[i];
      const anchorEl = anchorEls[i];
      const reveal = nodeReveal(progress, i);

      if (!connector || !anchorEl || !anchor) return;

      const cpY = lerp(anchor.y, node.labelY, 0.45);

      connector.setAttribute(
        "d",
        `M ${anchor.x.toFixed(1)} ${anchor.y.toFixed(1)} Q ${node.x.toFixed(1)} ${cpY.toFixed(1)} ${node.x.toFixed(1)} ${node.labelY.toFixed(1)}`
      );
      connector.style.stroke = color;
      connector.style.opacity = String(reveal.opacity * fade * lerp(0.35, 0.65, calmLevel(progress)));

      anchorEl.setAttribute("cx", String(anchor.x));
      anchorEl.setAttribute("cy", String(anchor.y));
      anchorEl.setAttribute("r", calm ? "5.5" : "4");
      anchorEl.setAttribute("stroke", color);
      anchorEl.style.opacity = String(reveal.opacity * fade);
    });
  }

  function updateHint(progress, scrollProgress) {
    hintEl?.classList.toggle("is-hidden", progress > 0.2 || scrollProgress > NODE_FADE_START);
  }

  function buildSvgElements() {
    connectorsGroup.innerHTML = "";
    anchorsGroup.innerHTML = "";
    connectorEls = [];
    anchorEls = [];

    NODES.forEach(() => {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      connectorsGroup.appendChild(path);
      connectorEls.push(path);

      const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      circle.setAttribute("fill", "var(--color-bg-card)");
      circle.setAttribute("stroke-width", "2");
      anchorsGroup.appendChild(circle);
      anchorEls.push(circle);
    });
  }

  function render(time) {
    if (!pathEl) return;
    if (!isVisible) {
      rafId = null;
      return;
    }

    const rawProgress = getRawProgress();
    smoothScrollProgress = smoothScrollProgressStep(rawProgress);
    const progress = mapAnimationProgress(smoothScrollProgress);
    // Reduced motion: keep the calm line, let the static outro heart carry the message.
    const morph = reducedMotion ? 0 : morphLevel(smoothScrollProgress);
    const fade = reducedMotion ? 1 : nodeFadeOut(smoothScrollProgress);

    updateProgressDisplay(smoothScrollProgress);
    checkHaptics(smoothScrollProgress, progress);

    const calm = calmLevel(progress);
    const points = computePoints(progress, time, smoothScrollProgress, morph);
    const color = lineColor(progress, morph);

    pathEl.setAttribute("d", pointsToPath(points));
    pathEl.style.stroke = color;
    pathEl.setAttribute("stroke-width", String(lerp(3.2, 2.5, calm)));
    section.style.setProperty("--ns-color", color);
    section.classList.toggle("is-heart", morph > 0.5);

    updateConnectors(points, progress, color, fade);
    updateNodes(progress, time, color, smoothScrollProgress, fade);
    updateHint(progress, smoothScrollProgress);

    rafId = requestAnimationFrame(render);
  }

  function init() {
    section = document.getElementById("nervous-system");
    if (!section) return;

    trackEl = section.querySelector(".ns-scroll__track");
    pathEl = section.querySelector(".ns-scroll__path");
    connectorsGroup = section.querySelector(".ns-scroll__connectors");
    anchorsGroup = section.querySelector(".ns-scroll__anchors");
    hintEl = section.querySelector(".ns-scroll__hint");
    progressEl = section.querySelector(".ns-scroll__progress-value");
    nodeEls = [...section.querySelectorAll(".ns-scroll__node")];

    reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    buildLinePoints();
    buildHeartPoints();
    buildSvgElements();

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
        if (isVisible && !rafId) rafId = requestAnimationFrame(render);
      },
      { threshold: 0 }
    );

    observer.observe(section);

    window.addEventListener(
      "scroll",
      () => {
        if (isVisible && !rafId) rafId = requestAnimationFrame(render);
      },
      { passive: true }
    );
  }

  document.addEventListener("components:loaded", init);
})();
