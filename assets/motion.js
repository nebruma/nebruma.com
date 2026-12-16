(() => {
  const root = document.documentElement;
  const toggle = document.getElementById("motion");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.getElementById("stars");
  const ctx = canvas.getContext("2d");
  const vista = document.querySelector(".vista");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");

  function prefersPause() {
    if (reduced.matches) return true;
    try {
      return localStorage.getItem("nebruma-motion") === "paused";
    } catch {
      return false;
    }
  }

  let paused = prefersPause();
  let width, height, stars;
  let frame, lastTime, elapsed = 0;
  let pointerX = 0, pointerY = 0;
  let offsetX = 0, offsetY = 0;
  let meteor, nextMeteor = 2;

  function resize() {
    if (!ctx) return;
    width = window.innerWidth;
    height = window.innerHeight;
    // Keep the fill cost bounded on high-density and large displays.
    const scale = Math.min(window.devicePixelRatio, 2, Math.sqrt(3200000 / (width * height)));
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const count = Math.min(360, Math.ceil(width * height / 4600));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      depth: .25 + Math.random() ** 3,
      phase: Math.random() * Math.PI * 2,
      speed: .6 + Math.random() * 1.4,
    }));
    draw();
  }

  function drawMeteor() {
    if (elapsed < nextMeteor) return;
    if (!meteor) {
      meteor = {
        x: (.24 + Math.random() * .76) * width,
        y: (.05 + Math.random() * .45) * height,
        angle: -.35 - Math.random() * .37,
        distance: Math.min(530, width * .55),
      };
    }
    const progress = (elapsed - nextMeteor) / 1.35;
    if (progress >= 1) {
      nextMeteor = elapsed + 5 + Math.random() * 7;
      meteor = null;
      return;
    }
    ctx.save();
    ctx.translate(meteor.x, meteor.y);
    ctx.rotate(meteor.angle);
    ctx.translate(-meteor.distance * progress, 0);
    ctx.globalAlpha = Math.sin(progress * Math.PI) * .85;
    const length = meteor.distance * .4;
    const trail = ctx.createLinearGradient(0, 0, length, 0);
    trail.addColorStop(0, "#ffffff");
    trail.addColorStop(.25, "#acd6ffa0");
    trail.addColorStop(1, "#b796ff00");
    ctx.fillStyle = trail;
    ctx.beginPath();
    ctx.moveTo(0, -1.2);
    ctx.lineTo(length, 0);
    ctx.lineTo(0, 1.2);
    ctx.fill();
    ctx.shadowColor = "#8ebeff";
    ctx.shadowBlur = 9;
    ctx.fillStyle = "white";
    ctx.beginPath();
    ctx.arc(0, 0, 1.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    for (const { x, y, depth, phase, speed } of stars) {
      const px = x + offsetX * depth + Math.sin(elapsed * .17 + phase) * depth * 14;
      const py = (y + height + offsetY * depth - elapsed * depth * 3.5 % height) % height;
      const light = .57 + .38 * Math.sin(elapsed * speed + phase);
      const size = .32 + depth * .78;
      ctx.globalAlpha = light * Math.min(1, depth);
      ctx.fillStyle = phase < 2 ? "#a5d6ff" : phase < 4 ? "#ffcded" : "#ffffff";
      ctx.beginPath();
      ctx.arc(px, py, size, 0, Math.PI * 2);
      ctx.fill();
      if (depth > 1.16) {
        const ray = size * light * 5;
        ctx.globalAlpha *= .48;
        ctx.fillRect(px - ray, py - .4, ray * 2, .8);
        ctx.fillRect(px - .4, py - ray, .8, ray * 2);
      }
    }
    ctx.globalAlpha = 1;
    drawMeteor();
  }

  function animate(now) {
    frame = requestAnimationFrame(animate);
    const dt = now - lastTime;
    if (dt < 32) return;
    elapsed += Math.min(dt, 100) / 1000;
    lastTime = now;
    if (Math.abs(pointerX - offsetX) + Math.abs(pointerY - offsetY) > .05) {
      offsetX += (pointerX - offsetX) * .09;
      offsetY += (pointerY - offsetY) * .09;
      vista.style.transform = "translate(" + offsetX * .35 + "px," + offsetY * .35 + "px)";
    }
    draw();
  }

  function updateMotion() {
    const running = !paused && !document.hidden;
    root.toggleAttribute("data-motion", running);
    root.toggleAttribute("data-paused", paused);
    toggle.title = paused ? "Play animations" : "Pause animations";
    toggle.setAttribute("aria-label", toggle.title);
    cancelAnimationFrame(frame);
    if (running && ctx) {
      lastTime = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }

  toggle.addEventListener("click", () => {
    paused = !paused;
    try {
      localStorage.setItem("nebruma-motion", paused ? "paused" : "playing");
    } catch {}
    updateMotion();
  });
  reduced.addEventListener("change", () => {
    paused = prefersPause();
    updateMotion();
  });
  document.addEventListener("visibilitychange", updateMotion);
  window.addEventListener("resize", resize);

  // Stars shift faster than the distant planet. Only the card under the pointer tilts.
  window.addEventListener("pointermove", (event) => {
    if (paused || !finePointer.matches || event.pointerType === "touch") return;
    pointerX = (0.5 - event.clientX / window.innerWidth) * 44;
    pointerY = (0.5 - event.clientY / window.innerHeight) * 36;
    const card = event.target.closest(".swatch, .port-card");
    if (!card) return;
    const box = card.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - .5;
    const y = (event.clientY - box.top) / box.height - .5;
    card.style.setProperty("--tilt-x", -y * 7 + "deg");
    card.style.setProperty("--tilt-y", x * 7 + "deg");
  }, { passive: true });

  const visibility = new IntersectionObserver((entries) => {
    for (const entry of entries) entry.target.classList.toggle("in-view", entry.isIntersecting);
  });
  document.querySelectorAll(".port-card").forEach((card) => visibility.observe(card));

  resize();
  updateMotion();
})();
