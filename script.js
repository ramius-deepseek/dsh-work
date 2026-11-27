/* =========================================================
   Nexa AI — landing page behaviour
   Sticky header, scroll progress, mobile navigation, scroll reveals,
   counters, hero canvas, animated chart, card spotlights, marquee,
   and the contact form.
   ========================================================= */

(function () {
  "use strict";

  var doc = document;
  var root = doc.documentElement;

  var motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var prefersReducedMotion = motionQuery.matches;

  if (typeof motionQuery.addEventListener === "function") {
    motionQuery.addEventListener("change", function (event) {
      prefersReducedMotion = event.matches;
    });
  } else if (typeof motionQuery.addListener === "function") {
    motionQuery.addListener(function (event) {
      prefersReducedMotion = event.matches;
    });
  }

  /* -------------------------------------------------------
     Sticky header state
     ------------------------------------------------------- */
  var header = doc.querySelector("[data-header]");

  function updateHeader() {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 12);
  }

  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });

  /* -------------------------------------------------------
     Scroll progress bar
     ------------------------------------------------------- */
  var progressBar = doc.querySelector("[data-scroll-progress]");

  if (progressBar) {
    var progressFrame = null;

    var updateScrollProgress = function () {
      progressFrame = null;

      var scrollable = doc.documentElement.scrollHeight - window.innerHeight;
      var progress = scrollable > 0 ? window.scrollY / scrollable : 0;
      progress = Math.min(1, Math.max(0, progress));

      progressBar.style.transform = "scaleX(" + progress + ")";
    };

    var requestScrollProgress = function () {
      if (progressFrame === null) {
        progressFrame = window.requestAnimationFrame(updateScrollProgress);
      }
    };

    updateScrollProgress();
    window.addEventListener("scroll", requestScrollProgress, { passive: true });
    window.addEventListener("resize", requestScrollProgress);
  }

  /* -------------------------------------------------------
     Animated hero chart
     ------------------------------------------------------- */
  var heroVisual = doc.querySelector(".hero-visual");
  var chartLine = heroVisual ? heroVisual.querySelector("[data-chart-line]") : null;
  var chartStarted = false;

  var startChart = function () {
    if (chartStarted || !heroVisual) return;
    chartStarted = true;

    heroVisual.classList.add("is-chart-ready");

    if (!chartLine || typeof chartLine.getTotalLength !== "function") return;

    var length = chartLine.getTotalLength();
    chartLine.style.strokeDasharray = String(length);
    chartLine.style.strokeDashoffset = String(length);

    if (prefersReducedMotion) {
      chartLine.style.strokeDashoffset = "0";
      return;
    }

    window.requestAnimationFrame(function () {
      chartLine.style.transition = "stroke-dashoffset 1.9s cubic-bezier(0.2, 0.65, 0.2, 1) 0.3s";
      chartLine.style.strokeDashoffset = "0";
    });
  };

  if (heroVisual) {
    if (!("IntersectionObserver" in window) || prefersReducedMotion) {
      startChart();
    } else {
      var chartObserver = new IntersectionObserver(
        function (entries, observer) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              startChart();
              observer.disconnect();
            }
          });
        },
        { threshold: 0.25 }
      );

      chartObserver.observe(heroVisual);
    }
  }

  /* -------------------------------------------------------
     Logo marquee pause control
     ------------------------------------------------------- */
  var marqueeToggle = doc.querySelector("[data-marquee-toggle]");
  var logoTrack = doc.querySelector("[data-logo-track]");

  if (marqueeToggle && logoTrack) {
    var marqueePaused = false;

    var syncMarqueeControl = function () {
      marqueeToggle.setAttribute("aria-pressed", String(marqueePaused));
      marqueeToggle.setAttribute("aria-label", marqueePaused ? "Play logo animation" : "Pause logo animation");
      marqueeToggle.textContent = marqueePaused ? "Play" : "Pause";
      logoTrack.setAttribute("data-paused", String(marqueePaused));
    };

    marqueeToggle.addEventListener("click", function () {
      marqueePaused = !marqueePaused;
      syncMarqueeControl();
    });

    syncMarqueeControl();
  }

  /* -------------------------------------------------------
     Pointer spotlight on cards
     ------------------------------------------------------- */
  var spotlightCards = Array.prototype.slice.call(doc.querySelectorAll("[data-spotlight]"));
  var canHover = window.matchMedia("(hover: hover) and (pointer: fine)");

  if (spotlightCards.length && canHover.matches && !prefersReducedMotion) {
    spotlightCards.forEach(function (card) {
      card.addEventListener("pointermove", function (event) {
        var rect = card.getBoundingClientRect();
        var x = ((event.clientX - rect.left) / rect.width) * 100;
        var y = ((event.clientY - rect.top) / rect.height) * 100;

        card.style.setProperty("--spot-x", x.toFixed(2) + "%");
        card.style.setProperty("--spot-y", y.toFixed(2) + "%");
      });
    });
  }

  /* -------------------------------------------------------
     Mobile navigation
     ------------------------------------------------------- */
  var navToggle = doc.querySelector("[data-nav-toggle]");
  var nav = doc.getElementById("primary-nav");
  var desktopBreakpoint = 960;

  if (navToggle && nav) {
    var setNavOpen = function (open) {
      navToggle.setAttribute("aria-expanded", String(open));
      navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      nav.classList.toggle("is-open", open);
      doc.body.classList.toggle("nav-open", open);
    };

    navToggle.addEventListener("click", function () {
      setNavOpen(navToggle.getAttribute("aria-expanded") !== "true");
    });

    nav.addEventListener("click", function (event) {
      var link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link || !nav.contains(link)) return;

      setNavOpen(false);

      var hash = link.getAttribute("href");
      if (!hash || hash.charAt(0) !== "#" || hash.length < 2) return;

      var target = doc.getElementById(hash.slice(1));
      if (!target) return;

      var heading = target.querySelector("h1, h2") || target;
      if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");

      window.setTimeout(function () {
        heading.focus({ preventScroll: true });
      }, 0);
    });

    doc.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && navToggle.getAttribute("aria-expanded") === "true") {
        setNavOpen(false);
        navToggle.focus();
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > desktopBreakpoint) setNavOpen(false);
    });
  }

  /* -------------------------------------------------------
     Active navigation link
     ------------------------------------------------------- */
  var navLinks = Array.prototype.slice.call(doc.querySelectorAll(".nav-link[href^='#']"));

  if (navLinks.length) {
    var linkById = {};

    navLinks.forEach(function (link) {
      linkById[link.getAttribute("href").slice(1)] = link;
    });

    var sections = Object.keys(linkById)
      .map(function (id) {
        return doc.getElementById(id);
      })
      .filter(Boolean);

    var setActiveLink = function (id) {
      navLinks.forEach(function (link) {
        var isActive = link === linkById[id];
        link.classList.toggle("is-active", isActive);
        if (isActive) {
          link.setAttribute("aria-current", "location");
        } else {
          link.removeAttribute("aria-current");
        }
      });
    };

    var updateActiveSection = function () {
      var marker = window.innerHeight * 0.35;
      var currentId = null;

      sections.forEach(function (section) {
        var rect = section.getBoundingClientRect();
        if (rect.top <= marker && rect.bottom > marker) {
          currentId = section.id;
        }
      });

      setActiveLink(currentId);
    };

    updateActiveSection();
    window.addEventListener("scroll", updateActiveSection, { passive: true });
    window.addEventListener("resize", updateActiveSection);
  }

  /* -------------------------------------------------------
     Scroll reveals
     ------------------------------------------------------- */
  var revealElements = Array.prototype.slice.call(doc.querySelectorAll("[data-reveal]"));

  if (revealElements.length) {
    if (!("IntersectionObserver" in window) || prefersReducedMotion) {
      revealElements.forEach(function (element) {
        element.classList.add("is-visible");
      });
    } else {
      var revealObserver = new IntersectionObserver(
        function (entries, observer) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
      );

      revealElements.forEach(function (element) {
        revealObserver.observe(element);
      });
    }
  }

  /* -------------------------------------------------------
     Animated statistics
     ------------------------------------------------------- */
  var counters = Array.prototype.slice.call(doc.querySelectorAll("[data-counter]"));

  if (counters.length) {
    var formatNumber = function (value, decimals) {
      return value.toLocaleString("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      });
    };

    var finalValue = function (element) {
      var target = parseFloat(element.getAttribute("data-target"));
      var decimals = parseInt(element.getAttribute("data-decimals") || "0", 10);
      var suffix = element.getAttribute("data-suffix") || "";
      return formatNumber(target, decimals) + suffix;
    };

    var animateCounter = function (element) {
      var target = parseFloat(element.getAttribute("data-target"));
      var decimals = parseInt(element.getAttribute("data-decimals") || "0", 10);
      var suffix = element.getAttribute("data-suffix") || "";

      if (!Number.isFinite(target)) return;

      if (prefersReducedMotion) {
        element.textContent = finalValue(element);
        return;
      }

      var duration = 1500;
      var start = performance.now();

      var tick = function (now) {
        var progress = Math.min((now - start) / duration, 1);
        var eased = 1 - Math.pow(1 - progress, 3);
        element.textContent = formatNumber(target * eased, decimals) + suffix;

        if (progress < 1) {
          window.requestAnimationFrame(tick);
        } else {
          element.textContent = formatNumber(target, decimals) + suffix;
        }
      };

      window.requestAnimationFrame(tick);
    };

    counters.forEach(function (counter) {
      counter.textContent = formatNumber(0, parseInt(counter.getAttribute("data-decimals") || "0", 10)) + (counter.getAttribute("data-suffix") || "");
    });

    if (!("IntersectionObserver" in window) || prefersReducedMotion) {
      counters.forEach(function (counter) {
        counter.textContent = finalValue(counter);
      });
    } else {
      var counterObserver = new IntersectionObserver(
        function (entries, observer) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              animateCounter(entry.target);
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.6 }
      );

      counters.forEach(function (counter) {
        counterObserver.observe(counter);
      });
    }
  }

  /* -------------------------------------------------------
     Hero neural network canvas
     ------------------------------------------------------- */
  function initNeuralCanvas() {
    var canvas = doc.getElementById("neural-canvas");
    if (!canvas) return;

    var context = canvas.getContext("2d");
    if (!context) return;

    var hero = canvas.parentElement;
    var colors = ["94, 234, 212", "129, 140, 248", "192, 132, 252"];
    var width = 0;
    var height = 0;
    var nodes = [];
    var frame = null;
    var running = false;
    var inView = true;

    function createNodes() {
      var count = Math.round((width * height) / 28000);
      count = Math.max(18, Math.min(70, count));

      nodes = [];
      for (var i = 0; i < count; i += 1) {
        nodes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.22,
          vy: (Math.random() - 0.5) * 0.22,
          radius: Math.random() * 1.4 + 0.6,
          color: colors[Math.floor(Math.random() * colors.length)]
        });
      }
    }

    function draw() {
      context.clearRect(0, 0, width, height);

      var linkDistance = Math.min(170, Math.max(110, width / 7));

      for (var i = 0; i < nodes.length; i += 1) {
        var a = nodes[i];

        for (var j = i + 1; j < nodes.length; j += 1) {
          var b = nodes[j];
          var dx = a.x - b.x;
          var dy = a.y - b.y;
          var distance = Math.sqrt(dx * dx + dy * dy);

          if (distance < linkDistance) {
            var alpha = (1 - distance / linkDistance) * 0.16;
            context.strokeStyle = "rgba(" + a.color + ", " + alpha + ")";
            context.lineWidth = 0.7;
            context.beginPath();
            context.moveTo(a.x, a.y);
            context.lineTo(b.x, b.y);
            context.stroke();
          }
        }
      }

      for (var k = 0; k < nodes.length; k += 1) {
        var node = nodes[k];
        context.beginPath();
        context.fillStyle = "rgba(" + node.color + ", 0.7)";
        context.shadowColor = "rgba(" + node.color + ", 0.8)";
        context.shadowBlur = 8;
        context.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        context.fill();
      }

      context.shadowBlur = 0;
    }

    function step() {
      for (var i = 0; i < nodes.length; i += 1) {
        var node = nodes[i];
        node.x += node.vx;
        node.y += node.vy;

        if (node.x < -20) node.x = width + 20;
        else if (node.x > width + 20) node.x = -20;

        if (node.y < -20) node.y = height + 20;
        else if (node.y > height + 20) node.y = -20;
      }

      draw();
    }

    function loop() {
      if (!running) return;
      step();
      frame = window.requestAnimationFrame(loop);
    }

    function start() {
      if (running || prefersReducedMotion || !inView) return;
      running = true;
      frame = window.requestAnimationFrame(loop);
    }

    function stop() {
      running = false;
      if (frame !== null) {
        window.cancelAnimationFrame(frame);
        frame = null;
      }
    }

    function resize() {
      var rect = hero.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));

      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);

      createNodes();
      draw();
    }

    resize();

    if ("ResizeObserver" in window) {
      new ResizeObserver(resize).observe(hero);
    } else {
      window.addEventListener("resize", resize);
    }

    if ("IntersectionObserver" in window) {
      var canvasObserver = new IntersectionObserver(
        function (entries) {
          inView = entries.some(function (entry) {
            return entry.isIntersecting;
          });

          if (inView) start();
          else stop();
        },
        { threshold: 0 }
      );

      canvasObserver.observe(hero);
    }

    doc.addEventListener("visibilitychange", function () {
      if (doc.hidden) stop();
      else if (inView) start();
    });

    motionQuery.addEventListener?.("change", function () {
      if (prefersReducedMotion) {
        stop();
        draw();
      } else {
        start();
      }
    });

    start();
  }

  initNeuralCanvas();

  /* -------------------------------------------------------
     Contact form
     ------------------------------------------------------- */
  var form = doc.querySelector("[data-contact-form]");

  if (form) {
    var status = form.querySelector("[data-form-status]");
    var submitButton = form.querySelector("[data-submit]");
    var submitting = false;

    var fields = [
      {
        input: form.querySelector("#name"),
        errorId: "name-error",
        validate: function (value) {
          return value.trim().length > 1 ? "" : "Please enter your name.";
        }
      },
      {
        input: form.querySelector("#email"),
        errorId: "email-error",
        validate: function (value) {
          return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()) ? "" : "Please enter a valid work email.";
        }
      },
      {
        input: form.querySelector("#message"),
        errorId: "message-error",
        validate: function (value) {
          return value.trim().length >= 10 ? "" : "Please tell us a little more (at least 10 characters).";
        }
      }
    ];

    var setFieldError = function (field, message) {
      if (!field.input) return;

      var wrapper = field.input.closest(".form-field");
      var errorElement = doc.getElementById(field.errorId);

      if (wrapper) wrapper.classList.toggle("has-error", Boolean(message));

      field.input.setAttribute("aria-invalid", message ? "true" : "false");
      if (errorElement) errorElement.textContent = message;
    };

    var validateField = function (field) {
      if (!field.input) return true;
      var message = field.validate(field.input.value);
      setFieldError(field, message);
      return !message;
    };

    fields.forEach(function (field) {
      if (!field.input) return;

      field.input.addEventListener("blur", function () {
        if (field.input.value.trim()) validateField(field);
      });

      field.input.addEventListener("input", function () {
        var wrapper = field.input.closest(".form-field");
        if (wrapper && wrapper.classList.contains("has-error")) {
          validateField(field);
        }
      });
    });

    var showSuccess = function () {
      var nameInput = form.querySelector("#name");
      var firstName = nameInput && nameInput.value.trim() ? nameInput.value.trim().split(/\s+/)[0] : "there";

      form.reset();
      fields.forEach(function (field) {
        setFieldError(field, "");
      });

      if (status) {
        status.textContent = "Thanks, " + firstName + " — your request is in. We'll reply within one business day.";
        status.classList.remove("is-error");
      }
    };

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (submitting) return;

      if (status) {
        status.textContent = "";
        status.classList.remove("is-error");
      }

      var honeypot = form.querySelector("#website");
      if (honeypot && honeypot.value) {
        showSuccess();
        return;
      }

      var results = fields.map(function (field) {
        return { field: field, valid: validateField(field) };
      });

      var firstInvalid = results.find(function (result) {
        return !result.valid;
      });

      if (firstInvalid) {
        if (status) {
          status.textContent = "Please fix the highlighted fields.";
          status.classList.add("is-error");
        }
        if (firstInvalid.field.input) firstInvalid.field.input.focus();
        return;
      }

      submitting = true;

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Sending…";
      }

      if (status) status.textContent = "Sending your request…";

      window.setTimeout(function () {
        submitting = false;

        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = "Request a consultation";
        }

        showSuccess();
      }, 900);
    });
  }

  /* -------------------------------------------------------
     Footer year
     ------------------------------------------------------- */
  var yearElement = doc.getElementById("year");
  if (yearElement) {
    yearElement.textContent = String(new Date().getFullYear());
  }
})();
