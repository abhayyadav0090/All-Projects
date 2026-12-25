(() => {
  const DESKTOP_WIDTH = 1280;
  const LOAD_TIMEOUT_MS = 12000;

  // ---------- Shared elements ----------
  const toast = document.getElementById("toast");
  const filterBtns = document.querySelectorAll(".filter-btn");
  const searchInput = document.getElementById("project-search");
  const clearBtn = document.getElementById("clear-filter");
  const emptyState = document.getElementById("empty-state");
  const emptyReset = document.getElementById("empty-reset");
  const visibleCountEl = document.getElementById("visible-count");
  const projects = [...document.querySelectorAll(".project")];
  const navLinks = [...document.querySelectorAll(".index a")];
  const root = document.documentElement;
  const themeToggle = document.getElementById("theme-toggle");

  let activeCategory = "all";
  let toastTimer = null;

  const showToast = (message) => {
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 2200);
  };

  // Safe storage (can throw in private mode or when blocked)
  const storage = {
    get(key) {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, value);
      } catch {
        /* ignore */
      }
    },
  };

  // ---------- 1. Iframe scaling + loading state ----------
  const iframeScreens = document.querySelectorAll(".screen");
  const scaleObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const width = entry.contentRect.width;
      if (width > 0) {
        const scale = (width / DESKTOP_WIDTH).toFixed(4);
        entry.target.style.setProperty("--scale", scale);
      }
    }
  });

  iframeScreens.forEach((screen) => {
    const frame = screen.querySelector("iframe");
    if (!frame) return;

    scaleObserver.observe(screen);

    const stopLoading = () => screen.classList.remove("is-loading");
    frame.addEventListener("load", stopLoading);
    // Never leave the shimmer on forever (slow Render cold start, blocked frame)
    setTimeout(stopLoading, LOAD_TIMEOUT_MS);
  });

  // ---------- 2. Interactive toggle, copy URL, stack tags ----------
  const setInteractive = (screen, button, on) => {
    screen.setAttribute("data-interactive", String(on));
    if (button) {
      button.setAttribute("aria-pressed", String(on));
      button.textContent = on ? "Lock" : "Interact";
    }
  };

  const lockAllFrames = () => {
    document.querySelectorAll(".screen[data-interactive='true']").forEach((screen) => {
      const btn = screen.closest(".preview")?.querySelector(".interact-toggle");
      setInteractive(screen, btn, false);
    });
  };

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback for browsers or contexts that block the clipboard API
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        return ok;
      } catch {
        return false;
      }
    }
  };

  document.addEventListener("click", async (e) => {
    // Interactive iframe toggle
    const interactBtn = e.target.closest(".interact-toggle");
    if (interactBtn) {
      const screen = interactBtn.closest(".preview")?.querySelector(".screen");
      if (!screen) return;

      const turnOn = screen.getAttribute("data-interactive") !== "true";
      if (turnOn) {
        lockAllFrames(); // only one frame unlocked at a time
        const frame = screen.querySelector("iframe");
        if (frame) {
          if (frame.loading === "lazy") frame.loading = "eager";
          frame.focus();
        }
      }
      setInteractive(screen, interactBtn, turnOn);
      showToast(turnOn ? "Interactive sandbox unlocked" : "Sandbox locked for scrolling");
      return;
    }

    // Copy live URL
    const copyBtn = e.target.closest(".copy-url");
    if (copyBtn) {
      const url = copyBtn.getAttribute("data-url");
      if (!url) return;
      const ok = await copyText(url);
      showToast(ok ? `Copied: ${url}` : "Unable to copy URL");
      return;
    }

    // Stack tag filtering
    const stackTag = e.target.closest(".stack-tag");
    if (stackTag && searchInput) {
      const tech = stackTag.getAttribute("data-tech") || "";
      searchInput.value = tech;
      applyFilters();
      showToast(`Filtered by stack: ${tech}`);
    }
  });

  // ---------- 3. Category filter + search ----------
  function applyFilters() {
    const query = (searchInput?.value || "").trim().toLowerCase();
    let visibleCount = 0;

    projects.forEach((project) => {
      const categories = (project.getAttribute("data-category") || "").split(" ");
      const tags = (project.getAttribute("data-tags") || "").toLowerCase();
      const title = (project.querySelector("h2")?.textContent || "").toLowerCase();
      const desc = (project.querySelector(".info p")?.textContent || "").toLowerCase();

      const matchesCategory = activeCategory === "all" || categories.includes(activeCategory);
      const matchesQuery = !query || tags.includes(query) || title.includes(query) || desc.includes(query);
      const isVisible = matchesCategory && matchesQuery;

      project.hidden = !isVisible;
      if (isVisible) visibleCount++;

      const matchingLink = navLinks.find((l) => l.getAttribute("data-target") === project.id);
      if (matchingLink) matchingLink.parentElement.hidden = !isVisible;
    });

    if (visibleCountEl) visibleCountEl.textContent = String(visibleCount);
    if (emptyState) emptyState.hidden = visibleCount > 0;
    if (clearBtn) clearBtn.hidden = activeCategory === "all" && !query;
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      filterBtns.forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      activeCategory = btn.getAttribute("data-filter") || "all";
      applyFilters();
    });
  });

  searchInput?.addEventListener("input", applyFilters);

  const resetAllFilters = () => {
    activeCategory = "all";
    if (searchInput) searchInput.value = "";
    filterBtns.forEach((b) => {
      const isAll = b.getAttribute("data-filter") === "all";
      b.classList.toggle("active", isAll);
      b.setAttribute("aria-selected", String(isAll));
    });
    applyFilters();
  };

  clearBtn?.addEventListener("click", resetAllFilters);
  emptyReset?.addEventListener("click", resetAllFilters);

  // ---------- 4. Scroll-spy ----------
  const setActiveNav = (id) => {
    navLinks.forEach((link) => {
      const isMatch = link.getAttribute("href") === `#${id}`;
      link.classList.toggle("current", isMatch);
      if (isMatch) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  };

  const updateActiveOnScroll = () => {
    const visibleProjects = projects.filter((p) => !p.hidden);
    if (visibleProjects.length === 0) return;

    const scrolledToBottom =
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40;
    if (scrolledToBottom) {
      setActiveNav(visibleProjects[visibleProjects.length - 1].id);
      return;
    }

    const triggerLine = window.innerHeight * 0.32;
    let bestCandidate = visibleProjects[0];
    let smallestDistance = Infinity;

    for (const project of visibleProjects) {
      const rect = project.getBoundingClientRect();
      if (rect.bottom > 80 && rect.top <= triggerLine + 120) {
        const distance = Math.abs(rect.top - triggerLine);
        if (distance < smallestDistance) {
          smallestDistance = distance;
          bestCandidate = project;
        }
      }
    }

    setActiveNav(bestCandidate.id);
  };

  let scrollTicking = false;
  window.addEventListener(
    "scroll",
    () => {
      if (!scrollTicking) {
        window.requestAnimationFrame(() => {
          updateActiveOnScroll();
          scrollTicking = false;
        });
        scrollTicking = true;
      }
    },
    { passive: true }
  );

  projects.forEach((project) => {
    project.addEventListener("mouseenter", () => setActiveNav(project.id));
  });

  updateActiveOnScroll();

  // ---------- 5. Theme + keyboard shortcuts ----------
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const setTheme = (theme) => {
    root.setAttribute("data-theme", theme);
    storage.set("ay_portfolio_theme", theme);
    if (themeMeta) {
      themeMeta.setAttribute("content", theme === "dark" ? "#0c1310" : "#eef1ee");
    }
    const icon = themeToggle?.querySelector(".theme-icon");
    if (icon) icon.textContent = theme === "dark" ? "\u263E" : "\u2600";
  };

  setTheme(storage.get("ay_portfolio_theme") || "light");

  const toggleTheme = () => {
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    setTheme(next);
    return next;
  };

  themeToggle?.addEventListener("click", toggleTheme);

  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    const isTyping = tag === "INPUT" || tag === "TEXTAREA";

    if (e.key === "/" && !isTyping) {
      e.preventDefault();
      searchInput?.focus();
    } else if ((e.key === "t" || e.key === "T") && !isTyping) {
      showToast(`Switched to ${toggleTheme()} theme`);
    } else if (e.key === "Escape") {
      if (isTyping) searchInput?.blur();
      lockAllFrames();
    }
  });

  // ---------- 6. Lively Motion: Reveal, Cursor Aura, Card Parallax, Stars & Back-to-Top ----------
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  const backToTopBtn = document.getElementById("back-to-top");
  const cursorAura = document.querySelector(".cursor-aura");
  const starCanvas = document.getElementById("ambient-stars");

  // Back-to-top toggle
  const syncBackToTop = () => {
    if (!backToTopBtn) return;
    const show = window.scrollY > 360;
    backToTopBtn.hidden = false;
    backToTopBtn.classList.toggle("is-visible", show);
  };
  window.addEventListener("scroll", syncBackToTop, { passive: true });
  syncBackToTop();
  backToTopBtn?.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
  });

  // Scroll-reveal for project cards
  if (!prefersReducedMotion && "IntersectionObserver" in window) {
    root.classList.add("motion-ready");
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -30px 0px" }
    );
    projects.forEach((card, idx) => {
      card.style.transitionDelay = `${Math.min((idx % 2) * 75, 150)}ms`;
      revealObserver.observe(card);
    });
  } else {
    projects.forEach((card) => card.classList.add("is-revealed"));
  }

  // Cursor halo + opposite/tilt card parallax (keeps native Windows cursor intact)
  let pointerX = -999;
  let pointerY = -999;
  let auraX = -999;
  let auraY = -999;
  let pointerActive = false;

  if (finePointer && !prefersReducedMotion) {
    if (cursorAura) {
      const tickAura = () => {
        if (pointerActive) {
          auraX += (pointerX - auraX) * 0.16;
          auraY += (pointerY - auraY) * 0.16;
          cursorAura.style.setProperty("--aura-x", `${auraX.toFixed(1)}px`);
          cursorAura.style.setProperty("--aura-y", `${auraY.toFixed(1)}px`);
          if (!cursorAura.classList.contains("is-hovering")) {
            cursorAura.style.transform = `translate3d(${auraX.toFixed(1)}px, ${auraY.toFixed(1)}px, 0) scale(1)`;
          }
        }
        window.requestAnimationFrame(tickAura);
      };
      window.requestAnimationFrame(tickAura);
    }

    const hoverTargets = "a, button, input, .preview, .stack-tag, .filter-btn";
    document.addEventListener(
      "pointermove",
      (e) => {
        pointerX = e.clientX;
        pointerY = e.clientY;
        if (!pointerActive) {
          auraX = pointerX;
          auraY = pointerY;
          pointerActive = true;
          cursorAura?.classList.add("is-active");
        }
        cursorAura?.classList.toggle("is-hovering", Boolean(e.target?.closest?.(hoverTargets)));
      },
      { passive: true }
    );

    document.addEventListener("mouseleave", () => {
      pointerActive = false;
      cursorAura?.classList.remove("is-active", "is-hovering");
    });

    projects.forEach((card) => {
      card.addEventListener(
        "pointermove",
        (e) => {
          const rect = card.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
          const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
          const px = ((e.clientX - rect.left) / rect.width) * 100;
          const py = ((e.clientY - rect.top) / rect.height) * 100;
          card.style.setProperty("--mx", Math.max(-1, Math.min(1, nx)).toFixed(3));
          card.style.setProperty("--my", Math.max(-1, Math.min(1, ny)).toFixed(3));
          card.style.setProperty("--px", `${Math.max(0, Math.min(100, px)).toFixed(1)}%`);
          card.style.setProperty("--py", `${Math.max(0, Math.min(100, py)).toFixed(1)}%`);
        },
        { passive: true }
      );
      card.addEventListener("pointerleave", () => {
        card.style.setProperty("--mx", "0");
        card.style.setProperty("--my", "0");
      });
    });
  }

  // Subtle ambient micro-stars / glints (whisper-soft in light mode, crisp in dark mode)
  if (starCanvas && !prefersReducedMotion) {
    const ctx = starCanvas.getContext("2d");
    if (ctx) {
      let width = 0;
      let height = 0;
      let dpr = 1;
      const STAR_COUNT = 42;
      const stars = Array.from({ length: STAR_COUNT }, (_, i) => ({
        x: Math.random(),
        y: Math.random(),
        r: 0.7 + Math.random() * 1.35,
        vy: -(0.00004 + Math.random() * 0.00007),
        vx: (Math.random() - 0.5) * 0.00004,
        phase: Math.random() * Math.PI * 2,
        speed: 0.012 + Math.random() * 0.018,
        sparkle: i % 5 === 0,
      }));

      const resizeStars = () => {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth;
        height = window.innerHeight;
        starCanvas.width = Math.floor(width * dpr);
        starCanvas.height = Math.floor(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      resizeStars();
      window.addEventListener("resize", resizeStars, { passive: true });

      const drawStars = () => {
        if (!document.hidden) {
          ctx.clearRect(0, 0, width, height);
          const isDark = root.getAttribute("data-theme") === "dark";

          for (const s of stars) {
            s.x += s.vx;
            s.y += s.vy;
            s.phase += s.speed;

            if (s.y < -0.02) s.y = 1.02;
            if (s.x < -0.02) s.x = 1.02;
            if (s.x > 1.02) s.x = -0.02;

            let sx = s.x * width;
            let sy = s.y * height;

            // Gentle counter-drift near cursor
            if (pointerActive) {
              const dx = sx - pointerX;
              const dy = sy - pointerY;
              const distSq = dx * dx + dy * dy;
              if (distSq < 22500 && distSq > 1) {
                const push = (1 - Math.sqrt(distSq) / 150) * 10;
                sx += (dx / Math.sqrt(distSq)) * push;
                sy += (dy / Math.sqrt(distSq)) * push;
              }
            }

            const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(s.phase));
            const alpha = isDark ? twinkle * 0.48 : twinkle * 0.24;
            ctx.fillStyle = isDark
              ? `rgba(94, 234, 212, ${alpha.toFixed(3)})`
              : `rgba(15, 118, 110, ${alpha.toFixed(3)})`;

            if (s.sparkle) {
              const arm = s.r * 2.2;
              ctx.beginPath();
              ctx.moveTo(sx, sy - arm);
              ctx.lineTo(sx + arm * 0.28, sy - arm * 0.28);
              ctx.lineTo(sx + arm, sy);
              ctx.lineTo(sx + arm * 0.28, sy + arm * 0.28);
              ctx.lineTo(sx, sy + arm);
              ctx.lineTo(sx - arm * 0.28, sy + arm * 0.28);
              ctx.lineTo(sx - arm, sy);
              ctx.lineTo(sx - arm * 0.28, sy - arm * 0.28);
              ctx.closePath();
              ctx.fill();
            } else {
              ctx.beginPath();
              ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        window.requestAnimationFrame(drawStars);
      };
      window.requestAnimationFrame(drawStars);
    }
  }
})();
