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
    projects.forEach((project) => {
      if (!project.hidden) {
        const rect = project.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.95) {
          project.classList.add("is-revealed");
        }
      }
    });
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

  // ---------- 5. Theme + keyboard shortcuts (Dark default) ----------
  const THEME_KEY = "ay_portfolio_theme_v2";
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const setTheme = (theme, persist = false) => {
    root.setAttribute("data-theme", theme);
    if (persist) storage.set(THEME_KEY, theme);
    if (themeMeta) {
      themeMeta.setAttribute("content", theme === "dark" ? "#070a0f" : "#eef1ee");
    }
    const icon = themeToggle?.querySelector(".theme-icon");
    if (icon) icon.textContent = theme === "dark" ? "\u263E" : "\u2600";
  };

  setTheme(storage.get(THEME_KEY) || "dark", false);

  const toggleTheme = () => {
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    setTheme(next, true);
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

  // ---------- 6. Lively Motion: Progress Bar, Reveal, Spotlight & Cosmos ----------
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  const backToTopBtn = document.getElementById("back-to-top");
  const scrollProgressEl = document.getElementById("scroll-progress");
  const cursorAura = document.querySelector(".cursor-aura");
  const starCanvas = document.getElementById("ambient-stars");

  // Back-to-top & top progress hairline
  const syncScrollControls = () => {
    const scrollTop = window.scrollY || 0;
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    if (scrollProgressEl) {
      const ratio = maxScroll > 0 ? Math.max(0, Math.min(1, scrollTop / maxScroll)) : 0;
      scrollProgressEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }
    if (backToTopBtn) {
      backToTopBtn.hidden = false;
      backToTopBtn.classList.toggle("is-visible", scrollTop > 360);
    }
  };
  window.addEventListener("scroll", syncScrollControls, { passive: true });
  window.addEventListener("resize", syncScrollControls, { passive: true });
  syncScrollControls();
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
      card.style.transitionDelay = `${Math.min((idx % 2) * 70, 140)}ms`;
      revealObserver.observe(card);
    });
  } else {
    projects.forEach((card) => card.classList.add("is-revealed"));
  }

  // Cursor halo + spotlight border + counter-parallax (keeps native Windows cursor intact)
  let pointerX = -999;
  let pointerY = -999;
  let auraX = -999;
  let auraY = -999;
  let pointerActive = false;

  if (finePointer && !prefersReducedMotion) {
    if (cursorAura) {
      const tickAura = () => {
        if (pointerActive) {
          auraX += (pointerX - auraX) * 0.14;
          auraY += (pointerY - auraY) * 0.14;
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
      const previewEl = card.querySelector(".preview");
      card.addEventListener(
        "pointermove",
        (e) => {
          const cardRect = card.getBoundingClientRect();
          if (cardRect.width && cardRect.height) {
            const nx = ((e.clientX - cardRect.left) / cardRect.width - 0.5) * 2;
            const ny = ((e.clientY - cardRect.top) / cardRect.height - 0.5) * 2;
            card.style.setProperty("--mx", Math.max(-1, Math.min(1, nx)).toFixed(3));
            card.style.setProperty("--my", Math.max(-1, Math.min(1, ny)).toFixed(3));
          }
          if (previewEl) {
            const pRect = previewEl.getBoundingClientRect();
            const px = ((e.clientX - pRect.left) / (pRect.width || 1)) * 100;
            const py = ((e.clientY - pRect.top) / (pRect.height || 1)) * 100;
            card.style.setProperty("--px", `${px.toFixed(1)}%`);
            card.style.setProperty("--py", `${py.toFixed(1)}%`);
          }
        },
        { passive: true }
      );
      card.addEventListener("pointerleave", () => {
        card.style.setProperty("--mx", "0");
        card.style.setProperty("--my", "0");
      });
    });
  }

  // Enhanced multi-depth ambient starfield with gentle scroll parallax & occasional shooting star
  if (starCanvas && !prefersReducedMotion) {
    const ctx = starCanvas.getContext("2d");
    if (ctx) {
      let width = 0;
      let height = 0;
      let dpr = 1;
      const STAR_COUNT = 78;
      const stars = Array.from({ length: STAR_COUNT }, (_, i) => {
        const depth = (i % 3) + 1; // 1 = far, 2 = mid, 3 = near
        const palettePick = i % 7;
        return {
          x: Math.random(),
          y: Math.random(),
          depth,
          r: depth === 1 ? 0.55 + Math.random() * 0.45 : depth === 2 ? 0.8 + Math.random() * 0.65 : 1.05 + Math.random() * 0.8,
          vy: -(0.000025 + depth * 0.00002 + Math.random() * 0.00003),
          vx: (Math.random() - 0.5) * 0.000028,
          phase: Math.random() * Math.PI * 2,
          speed: 0.012 + Math.random() * 0.022,
          sparkle: i % 6 === 0,
          tint: palettePick === 0 ? "teal" : palettePick <= 2 ? "ice" : "white",
        };
      });

      let comet = null;
      let nextCometAt = performance.now() + 2600;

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

      const wrapUnit = (val) => ((val % 1) + 1) % 1;

      const drawStars = (now) => {
        if (!document.hidden) {
          ctx.clearRect(0, 0, width, height);
          const isDark = root.getAttribute("data-theme") === "dark";
          const scrollNorm = (window.scrollY || 0) / Math.max(1, height);

          for (const s of stars) {
            s.x = wrapUnit(s.x + s.vx);
            s.y = wrapUnit(s.y + s.vy);
            s.phase += s.speed;

            const parallaxY = scrollNorm * (s.depth * 0.045);
            let sx = s.x * width;
            let sy = wrapUnit(s.y - parallaxY) * height;
            let boost = 0;

            if (pointerActive) {
              const dx = sx - pointerX;
              const dy = sy - pointerY;
              const distSq = dx * dx + dy * dy;
              if (distSq < 25600 && distSq > 1) {
                const dist = Math.sqrt(distSq);
                const falloff = 1 - dist / 160;
                const push = falloff * (5 + s.depth * 3);
                sx += (dx / dist) * push;
                sy += (dy / dist) * push;
                boost = falloff * 0.35;
              }
            }

            const twinkle = 0.32 + 0.68 * (0.5 + 0.5 * Math.sin(s.phase));
            const baseAlpha = isDark ? (0.18 + s.depth * 0.16) * twinkle + boost : 0.2 * twinkle;
            const alpha = Math.min(0.95, baseAlpha);

            if (isDark) {
              if (s.tint === "teal") ctx.fillStyle = `rgba(94, 234, 212, ${alpha.toFixed(3)})`;
              else if (s.tint === "ice") ctx.fillStyle = `rgba(147, 197, 253, ${alpha.toFixed(3)})`;
              else ctx.fillStyle = `rgba(241, 245, 249, ${alpha.toFixed(3)})`;
            } else {
              ctx.fillStyle = `rgba(15, 118, 110, ${alpha.toFixed(3)})`;
            }

            if (s.sparkle) {
              const arm = s.r * (isDark ? 2.4 : 2.1);
              ctx.beginPath();
              ctx.moveTo(sx, sy - arm);
              ctx.lineTo(sx + arm * 0.26, sy - arm * 0.26);
              ctx.lineTo(sx + arm, sy);
              ctx.lineTo(sx + arm * 0.26, sy + arm * 0.26);
              ctx.lineTo(sx, sy + arm);
              ctx.lineTo(sx - arm * 0.26, sy + arm * 0.26);
              ctx.lineTo(sx - arm, sy);
              ctx.lineTo(sx - arm * 0.26, sy - arm * 0.26);
              ctx.closePath();
              ctx.fill();
            } else {
              ctx.beginPath();
              ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // Subtle occasional shooting star in dark mode
          if (isDark) {
            if (!comet && now >= nextCometAt) {
              comet = {
                x: width * (0.25 + Math.random() * 0.65),
                y: height * (0.04 + Math.random() * 0.28),
                vx: -9.5 - Math.random() * 3,
                vy: 4.5 + Math.random() * 2,
                life: 0,
                maxLife: 42,
              };
            }
            if (comet) {
              comet.x += comet.vx;
              comet.y += comet.vy;
              comet.life += 1;
              const progress = comet.life / comet.maxLife;
              const alpha = Math.sin(progress * Math.PI) * 0.55;
              const tailX = comet.x - comet.vx * 5.5;
              const tailY = comet.y - comet.vy * 5.5;
              const grad = ctx.createLinearGradient(comet.x, comet.y, tailX, tailY);
              grad.addColorStop(0, `rgba(224, 242, 254, ${alpha.toFixed(3)})`);
              grad.addColorStop(0.45, `rgba(94, 234, 212, ${(alpha * 0.55).toFixed(3)})`);
              grad.addColorStop(1, "rgba(94, 234, 212, 0)");
              ctx.strokeStyle = grad;
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(comet.x, comet.y);
              ctx.lineTo(tailX, tailY);
              ctx.stroke();

              if (comet.life >= comet.maxLife) {
                comet = null;
                nextCometAt = now + 5500 + Math.random() * 4500;
              }
            }
          } else {
            comet = null;
          }
        }
        window.requestAnimationFrame(drawStars);
      };
      window.requestAnimationFrame(drawStars);
    }
  }
})();
