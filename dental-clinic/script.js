/* =========================================================
   연세김치과의원 — 메인 홈페이지 인터랙션
   - 고정 헤더 · 모바일 메뉴
   - 스크롤 등장 애니메이션 · 섹션 내비게이션
   - 숫자 카운터 · 오늘의 진료 상태
   - 시설 갤러리 라이트박스
   - 상담 폼 · 주소 복사 · 맨 위로
   ========================================================= */

var DENTAL_HOLIDAYS = {
  "2026-12-25": "성탄절",
  "2027-01-01": "신정"
};

(function () {
  "use strict";

  var doc = document;
  var reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var reduceMotion = reduceMotionQuery.matches;
  var rAF = window.requestAnimationFrame || function (fn) { return window.setTimeout(fn, 16); };

  function rafThrottle(fn) {
    var scheduled = false;
    return function () {
      if (scheduled) return;
      scheduled = true;
      rAF(function () {
        scheduled = false;
        fn();
      });
    };
  }

  var onReduceMotionChange = function (event) {
    reduceMotion = event.matches;
  };

  if (reduceMotionQuery.addEventListener) {
    reduceMotionQuery.addEventListener("change", onReduceMotionChange);
  } else if (reduceMotionQuery.addListener) {
    reduceMotionQuery.addListener(onReduceMotionChange);
  }

  /* ---------------------------------------------------------
     고정 헤더 · 맨 위로 버튼
     --------------------------------------------------------- */
  var header = doc.querySelector("[data-header]");
  var toTop = doc.querySelector("[data-to-top]");

  var onScroll = rafThrottle(function () {
    var y = window.scrollY || window.pageYOffset;
    if (header) header.classList.toggle("is-scrolled", y > 12);
    if (toTop) toTop.classList.toggle("is-visible", y > 640);
  });

  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  if (toTop) {
    toTop.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    });
  }

  /* ---------------------------------------------------------
     모바일 메뉴
     --------------------------------------------------------- */
  var navToggle = doc.querySelector("[data-nav-toggle]");
  var nav = doc.getElementById("primary-nav");
  var backdrop = doc.querySelector("[data-nav-backdrop]");
  var desktopQuery = window.matchMedia("(min-width: 1025px)");
  var menuPageRegions = [
    doc.getElementById("main"),
    doc.querySelector(".site-footer"),
    doc.querySelector(".mobile-cta")
  ].filter(Boolean);

  function setMenu(open) {
    if (!header || !navToggle) return;
    header.classList.toggle("is-menu-open", open);
    navToggle.setAttribute("aria-expanded", open ? "true" : "false");
    navToggle.setAttribute("aria-label", open ? "메뉴 닫기" : "메뉴 열기");
    doc.body.classList.toggle("menu-open", open);
    if (backdrop) backdrop.hidden = !open;
    menuPageRegions.forEach(function (region) {
      region.inert = open;
    });
  }

  function closeMenu(restoreFocus) {
    if (!header || !header.classList.contains("is-menu-open")) return;
    setMenu(false);
    if (restoreFocus && navToggle) navToggle.focus({ preventScroll: true });
  }

  if (navToggle) {
    navToggle.addEventListener("click", function () {
      var willOpen = !header.classList.contains("is-menu-open");
      setMenu(willOpen);
      if (willOpen && nav) {
        var firstLink = nav.querySelector("a");
        window.setTimeout(function () {
          if (firstLink && header.classList.contains("is-menu-open")) {
            firstLink.focus({ preventScroll: true });
          }
        }, 30);
      }
    });
  }

  if (backdrop) {
    backdrop.addEventListener("click", function () {
      closeMenu(true);
    });
  }

  if (nav) {
    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) closeMenu(true);
    });
  }

  doc.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    if (!header || !header.classList.contains("is-menu-open")) return;
    closeMenu(true);
  });

  var onDesktopChange = function (event) {
    if (event.matches) closeMenu(false);
  };

  if (desktopQuery.addEventListener) {
    desktopQuery.addEventListener("change", onDesktopChange);
  } else if (desktopQuery.addListener) {
    desktopQuery.addListener(onDesktopChange);
  }

  /* ---------------------------------------------------------
     스크롤 등장 애니메이션
     --------------------------------------------------------- */
  var revealItems = doc.querySelectorAll(".reveal");

  function showAllReveals() {
    Array.prototype.forEach.call(revealItems, function (el) {
      el.classList.add("is-visible");
    });
  }

  if (revealItems.length && "IntersectionObserver" in window && !reduceMotion) {
    doc.body.classList.add("reveal-ready");

    var staggerTargets = doc.querySelectorAll(
      ".services__grid .reveal, .gallery__grid .reveal, .process__steps .reveal, .about__copy .reveal"
    );

    Array.prototype.forEach.call(staggerTargets, function (el) {
      var siblings = el.parentElement ? el.parentElement.children : [el];
      var index = Array.prototype.indexOf.call(siblings, el);
      if (index > 0) el.style.transitionDelay = Math.min(index, 3) * 70 + "ms";
    });

    var revealObserver = new IntersectionObserver(
      function (entries, observer) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.14, rootMargin: "0px 0px -48px 0px" }
    );

    Array.prototype.forEach.call(revealItems, function (el) {
      revealObserver.observe(el);
    });
  } else {
    showAllReveals();
  }

  /* ---------------------------------------------------------
     현재 섹션 내비게이션 표시
     --------------------------------------------------------- */
  var navLinks = Array.prototype.slice.call(doc.querySelectorAll("[data-nav-link]"));
  var navSections = [];

  navLinks.forEach(function (link) {
    var hash = link.getAttribute("href");
    if (!hash || hash.charAt(0) !== "#") return;
    var section = doc.getElementById(hash.slice(1));
    if (section) navSections.push({ link: link, section: section });
  });

  function updateActiveNav() {
    if (!navSections.length) return;
    var offset = (header ? header.offsetHeight : 0) + 90;
    var y = (window.scrollY || window.pageYOffset) + offset;
    var current = null;

    navSections.forEach(function (item) {
      var rect = item.section.getBoundingClientRect();
      var top = rect.top + (window.scrollY || window.pageYOffset);
      if (top <= y) current = item;
    });

    navSections.forEach(function (item) {
      var active = item === current;
      item.link.classList.toggle("is-active", active);
      if (active) {
        item.link.setAttribute("aria-current", "location");
      } else {
        item.link.removeAttribute("aria-current");
      }
    });
  }

  window.addEventListener("scroll", rafThrottle(updateActiveNav), { passive: true });
  updateActiveNav();

  /* ---------------------------------------------------------
     오늘의 진료 상태 · 진료 시간 표
     --------------------------------------------------------- */
  var DAY_NAMES = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];
  var OPENING = {
    0: null,
    1: { open: "09:00", close: "18:00" },
    2: { open: "09:00", close: "18:00" },
    3: { open: "13:30", close: "18:00" },
    4: { open: "09:00", close: "18:00" },
    5: { open: "09:00", close: "18:00" },
    6: null
  };

  function minutesOf(timeText) {
    var parts = timeText.split(":");
    return Number(parts[0]) * 60 + Number(parts[1]);
  }

  function dateKey(date) {
    var month = date.getMonth() + 1;
    var day = date.getDate();
    return date.getFullYear() + "-" + (month < 10 ? "0" : "") + month + "-" + (day < 10 ? "0" : "") + day;
  }

  function updateTodayStatus() {
    var now = new Date();
    var day = now.getDay();
    var today = OPENING[day];
    var nowMinutes = now.getHours() * 60 + now.getMinutes();
    var statusText = "오늘 휴진";
    var hoursText = "오늘은 휴진입니다.";
    var statusClass = "is-closed";

    var dateEls = doc.querySelectorAll("[data-today-date]");
    Array.prototype.forEach.call(dateEls, function (el) {
      el.textContent = now.getMonth() + 1 + "월 " + now.getDate() + "일 " + DAY_NAMES[day];
    });

    var holidayLabel = DENTAL_HOLIDAYS[dateKey(now)];

    if (holidayLabel) {
      statusText = "오늘 휴진 · " + holidayLabel;
      hoursText = "오늘은 휴진입니다.";
      statusClass = "is-closed";
    } else if (today) {
      var openMinutes = minutesOf(today.open);
      var closeMinutes = minutesOf(today.close);
      hoursText = today.open + " – " + today.close;

      var isAfternoonOnly = openMinutes > 12 * 60;
      if (nowMinutes < openMinutes) {
        statusText = isAfternoonOnly ? "오후 진료 시작 전" : "진료 시작 전";
        statusClass = "is-closed";
      } else if (nowMinutes >= closeMinutes) {
        statusText = "진료 종료";
        statusClass = "is-closed";
      } else {
        statusText = "진료 중";
        statusClass = "is-open";
      }
    }

    var statusEls = doc.querySelectorAll("[data-today-status]");
    Array.prototype.forEach.call(statusEls, function (el) {
      el.className = "status-chip " + statusClass;
      el.textContent = statusText;
    });

    var hoursEls = doc.querySelectorAll("[data-today-hours]");
    Array.prototype.forEach.call(hoursEls, function (el) {
      el.textContent = hoursText;
    });

    var isClosedDay = Boolean(holidayLabel) || !today;
    var quickText = "오늘(" + DAY_NAMES[day].charAt(0) + ") " + (isClosedDay ? "휴진" : hoursText);
    Array.prototype.forEach.call(doc.querySelectorAll("[data-today-quick]"), function (el) {
      el.textContent = quickText;
    });

    Array.prototype.forEach.call(doc.querySelectorAll(".hours-table tr[data-day]"), function (row) {
      var isToday = Number(row.getAttribute("data-day")) === day;
      row.classList.toggle("is-today", isToday);
      if (isToday) {
        row.setAttribute("aria-current", "date");
      } else {
        row.removeAttribute("aria-current");
      }
      var badge = row.querySelector(".hours-table__today");
      if (badge) badge.hidden = !isToday;
    });
  }

  updateTodayStatus();

  /* ---------------------------------------------------------
     숫자 카운터
     --------------------------------------------------------- */
  var counters = doc.querySelectorAll("[data-count]");

  function setFinalCount(el) {
    var target = Number(el.getAttribute("data-count"));
    if (!isNaN(target)) el.textContent = target.toLocaleString("ko-KR");
  }

  function animateCounter(el) {
    var target = Number(el.getAttribute("data-count"));
    if (isNaN(target)) return;
    var duration = 1400;
    var start = null;

    function step(timestamp) {
      if (start === null) start = timestamp;
      var progress = Math.min((timestamp - start) / duration, 1);
      var eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = Math.round(target * eased).toLocaleString("ko-KR");
      if (progress < 1) {
        rAF(step);
      } else {
        el.textContent = target.toLocaleString("ko-KR");
      }
    }

    rAF(step);
  }

  if (counters.length) {
    if ("IntersectionObserver" in window && !reduceMotion) {
      var counterObserver = new IntersectionObserver(
        function (entries, observer) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            animateCounter(entry.target);
            observer.unobserve(entry.target);
          });
        },
        { threshold: 0.6 }
      );

      Array.prototype.forEach.call(counters, function (el) {
        counterObserver.observe(el);
      });
    } else {
      Array.prototype.forEach.call(counters, setFinalCount);
    }
  }

  /* ---------------------------------------------------------
     진료과목 → 상담 폼 연결
     --------------------------------------------------------- */
  var serviceSelect = doc.querySelector("[data-service-select]");

  Array.prototype.forEach.call(doc.querySelectorAll("[data-service-link]"), function (link) {
    link.addEventListener("click", function () {
      if (!serviceSelect) return;
      serviceSelect.value = link.getAttribute("data-service-link") || "";
    });
  });

  /* ---------------------------------------------------------
     시설 갤러리 라이트박스
     --------------------------------------------------------- */
  var galleryItems = Array.prototype.slice.call(doc.querySelectorAll("[data-gallery]"));
  var lightbox = doc.querySelector("[data-lightbox]");

  if (galleryItems.length && lightbox) {
    var lightboxImage = lightbox.querySelector("[data-lightbox-image]");
    var lightboxCaption = lightbox.querySelector("[data-lightbox-caption]");
    var lightboxCounter = lightbox.querySelector("[data-lightbox-counter]");
    var lightboxClose = lightbox.querySelector("[data-lightbox-close]");
    var lightboxPrev = lightbox.querySelector("[data-lightbox-prev]");
    var lightboxNext = lightbox.querySelector("[data-lightbox-next]");
    var lightboxOpen = false;
    var currentImage = 0;
    var lastFocused = null;

    function renderLightbox() {
      var item = galleryItems[currentImage];
      var img = item.querySelector("img");
      var caption = item.getAttribute("data-caption") || (img ? img.alt : "");
      if (img && lightboxImage) {
        lightboxImage.src = img.currentSrc || img.src;
        lightboxImage.alt = img.alt;
      }
      if (lightboxCaption) lightboxCaption.textContent = caption;
      if (lightboxCounter) {
        lightboxCounter.textContent = currentImage + 1 + " / " + galleryItems.length;
      }
    }

    var lightboxPageRegions = [
      doc.querySelector(".site-header"),
      doc.getElementById("main"),
      doc.querySelector(".site-footer"),
      doc.querySelector(".mobile-cta")
    ].filter(Boolean);

    function setLightboxPageInert(value) {
      lightboxPageRegions.forEach(function (region) {
        region.inert = value;
      });
    }

    function openLightbox(index) {
      lastFocused = doc.activeElement;
      currentImage = (index + galleryItems.length) % galleryItems.length;
      renderLightbox();
      lightboxOpen = true;
      lightbox.classList.add("is-open");
      lightbox.setAttribute("aria-hidden", "false");
      doc.body.classList.add("lightbox-open");
      setLightboxPageInert(true);
      window.setTimeout(function () {
        if (lightboxClose) lightboxClose.focus({ preventScroll: true });
      }, 30);
    }

    function closeLightbox() {
      if (!lightboxOpen) return;
      lightboxOpen = false;
      lightbox.classList.remove("is-open");
      lightbox.setAttribute("aria-hidden", "true");
      doc.body.classList.remove("lightbox-open");
      setLightboxPageInert(false);
      if (lastFocused && typeof lastFocused.focus === "function") lastFocused.focus();
    }

    function moveLightbox(direction) {
      currentImage = (currentImage + direction + galleryItems.length) % galleryItems.length;
      renderLightbox();
    }

    galleryItems.forEach(function (item, index) {
      item.addEventListener("click", function () {
        openLightbox(index);
      });
    });

    if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
    if (lightboxPrev) {
      lightboxPrev.addEventListener("click", function () {
        moveLightbox(-1);
      });
    }
    if (lightboxNext) {
      lightboxNext.addEventListener("click", function () {
        moveLightbox(1);
      });
    }

    lightbox.addEventListener("click", function (event) {
      if (event.target === lightbox) closeLightbox();
    });

    doc.addEventListener("keydown", function (event) {
      if (!lightboxOpen) return;

      if (event.key === "Escape") {
        event.preventDefault();
        closeLightbox();
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        moveLightbox(-1);
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        moveLightbox(1);
        return;
      }

      if (event.key === "Tab") {
        var focusables = [lightboxClose, lightboxPrev, lightboxNext].filter(Boolean);
        var activeIndex = focusables.indexOf(doc.activeElement);
        if (event.shiftKey) {
          if (activeIndex <= 0) {
            event.preventDefault();
            focusables[focusables.length - 1].focus();
          }
        } else if (activeIndex === focusables.length - 1) {
          event.preventDefault();
          focusables[0].focus();
        }
      }
    });
  }

  /* ---------------------------------------------------------
     상담 폼 검증
     --------------------------------------------------------- */
  var contactForm = doc.querySelector("[data-contact-form]");

  if (contactForm) {
    var formStatus = contactForm.querySelector("[data-form-status]");
    var submitButton = contactForm.querySelector('[type="submit"]');

    contactForm.addEventListener(
      "invalid",
      function (event) {
        if (event.target.classList) event.target.classList.add("is-invalid");
      },
      true
    );

    contactForm.addEventListener("input", function (event) {
      if (event.target.classList) event.target.classList.remove("is-invalid");
      if (formStatus) {
        formStatus.textContent = "";
        formStatus.classList.remove("is-success");
      }
    });

    contactForm.addEventListener("submit", function (event) {
      event.preventDefault();

      if (!contactForm.checkValidity()) {
        if (formStatus) {
          formStatus.textContent = "필수 항목을 확인해 주세요.";
          formStatus.classList.remove("is-success");
        }
        contactForm.reportValidity();
        return;
      }

      var nameField = contactForm.elements.namedItem("name");
      var name = nameField && nameField.value ? nameField.value.trim() : "고객";

      if (formStatus) {
        formStatus.textContent =
          name + "님, 상담 신청이 접수되었습니다. 확인 후 순서대로 연락드리겠습니다.";
        formStatus.classList.add("is-success");
      }

      if (submitButton) submitButton.disabled = true;
      contactForm.reset();

      window.setTimeout(function () {
        if (submitButton) submitButton.disabled = false;
      }, 2200);
    });
  }

  /* ---------------------------------------------------------
     주소 복사
     --------------------------------------------------------- */
  var copyButton = doc.querySelector("[data-copy-address]");

  if (copyButton) {
    var copyText = copyButton.querySelector("[data-copy-text]");
    var copyOriginalLabel = copyButton.getAttribute("data-copy-label") || "주소 복사";
    if (copyText) copyText.setAttribute("aria-live", "polite");

    var restoreCopyLabel = function () {
      if (copyText) copyText.textContent = copyOriginalLabel;
    };

    var fallbackCopy = function (text) {
      var textarea = doc.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.top = "-1000px";
      doc.body.appendChild(textarea);
      textarea.select();
      var succeeded = false;
      try {
        succeeded = doc.execCommand("copy");
      } catch (error) {
        succeeded = false;
      }
      doc.body.removeChild(textarea);
      return succeeded;
    };

    copyButton.addEventListener("click", function () {
      var text = copyButton.getAttribute("data-copy-address") || "";
      if (!text) return;
      window.clearTimeout(copyButton._resetTimer);

      var onSuccess = function () {
        if (copyText) copyText.textContent = "복사 완료";
        copyButton._resetTimer = window.setTimeout(restoreCopyLabel, 1800);
      };

      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(onSuccess).catch(function () {
          if (fallbackCopy(text)) onSuccess();
        });
      } else if (fallbackCopy(text)) {
        onSuccess();
      }
    });
  }

  /* ---------------------------------------------------------
     푸터 연도
     --------------------------------------------------------- */
  Array.prototype.forEach.call(doc.querySelectorAll("[data-year]"), function (el) {
    el.textContent = String(new Date().getFullYear());
  });
})();

/* =========================================================
   진료 일정 — 오늘부터 4주 + 일정 편집
   - 운영 규칙: CONFIG.weekly / DENTAL_HOLIDAYS
   - 관리자 일정 편집: ?admin=1 로 접속하면 편집 패널 표시
   - 편집 내용은 이 브라우저의 localStorage에만 저장되는 미리보기입니다.
   ========================================================= */
(function initSchedule() {
  "use strict";

  var host = document.querySelector("[data-schedule-days]");
  if (!host) return;

  var STORAGE_KEY = "dentalScheduleOverridesV1";
  var adminMode = false;
  try {
    adminMode = new URLSearchParams(window.location.search).get("admin") === "1";
  } catch (error) {
    adminMode = false;
  }

  var editor = document.querySelector("[data-schedule-editor]");
  var messageEl = document.querySelector("[data-schedule-message]");
  var resetButton = document.querySelector("[data-schedule-reset]");
  var statusButtons = Array.prototype.slice.call(
    document.querySelectorAll("[data-apply-status]")
  );
  var tokenInput = document.querySelector("[data-schedule-token]");
  var storageEl = document.querySelector("[data-schedule-storage]");
  var selectedStatus = "normal";
  var SERVER_ENDPOINT = "api/schedule";
  var SESSION_TOKEN_KEY = "dentalScheduleAdminToken";
  var serverState = "unknown";
  var serverToken = "";
  var serverSaveTimer = null;

  try {
    serverToken = window.sessionStorage.getItem(SESSION_TOKEN_KEY) || "";
  } catch (error) {
    serverToken = "";
  }

  if (tokenInput && serverToken) tokenInput.value = serverToken;

  var CONFIG = {
    rangeDays: 28,

    weekly: {
      0: "closed",
      1: "normal",
      2: "normal",
      3: "afternoon",
      4: "normal",
      5: "normal",
      6: "closed"
    },

    labels: {
      normal: "정상진료",
      morning: "오전진료",
      afternoon: "오후진료",
      closed: "휴진"
    },

    shortLabels: {
      normal: "정상",
      morning: "오전",
      afternoon: "오후",
      closed: "휴진"
    },

    hours: {
      normal: "09:00 – 18:00",
      morning: "09:00 – 13:00",
      afternoon: "13:30 – 18:00",
      closed: "휴진"
    },

    statusTimes: {
      normal: { open: "09:00", close: "18:00" },
      morning: { open: "09:00", close: "13:00" },
      afternoon: { open: "13:30", close: "18:00" }
    },

    weekdays: ["일", "월", "화", "수", "목", "금", "토"],
    longWeekdays: ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"]
  };

  function pad2(value) {
    return (value < 10 ? "0" : "") + value;
  }

  function dateKey(date) {
    return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate());
  }

  function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function addDays(date, amount) {
    var next = new Date(date);
    next.setDate(next.getDate() + amount);
    return next;
  }

  function sameDay(a, b) {
    return (
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()
    );
  }

  function minutesOf(timeText) {
    var parts = timeText.split(":");
    return Number(parts[0]) * 60 + Number(parts[1]);
  }

  function holidayOf(date) {
    return DENTAL_HOLIDAYS[dateKey(date)] || "";
  }

  function defaultStatus(date) {
    return holidayOf(date) ? "closed" : CONFIG.weekly[date.getDay()];
  }

  function isStatus(value) {
    return Object.prototype.hasOwnProperty.call(CONFIG.labels, value);
  }

  function statusOf(date) {
    var override = overrides[dateKey(date)];
    return isStatus(override) ? override : defaultStatus(date);
  }

  function fullDate(date) {
    return (
      date.getFullYear() +
      "년 " +
      (date.getMonth() + 1) +
      "월 " +
      date.getDate() +
      "일 " +
      CONFIG.longWeekdays[date.getDay()]
    );
  }

  function shortDate(date) {
    return (
      date.getMonth() + 1 + "월 " + date.getDate() + "일 (" + CONFIG.weekdays[date.getDay()] + ")"
    );
  }

  function formatRange(start, end) {
    return (
      start.getFullYear() +
      ". " +
      (start.getMonth() + 1) +
      ". " +
      start.getDate() +
      ". (" +
      CONFIG.weekdays[start.getDay()] +
      ") – " +
      end.getFullYear() +
      ". " +
      (end.getMonth() + 1) +
      ". " +
      end.getDate() +
      ". (" +
      CONFIG.weekdays[end.getDay()] +
      ")"
    );
  }

  var today = startOfDay(new Date());
  var gridStart = addDays(today, -today.getDay());
  var rangeEnd = addDays(gridStart, CONFIG.rangeDays - 1);
  var overrides = loadOverrides();

  function normalizeOverrides(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) return {};
    var clean = {};
    Object.keys(input).forEach(function (key) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(key) && isStatus(input[key])) {
        clean[key] = input[key];
      }
    });
    return clean;
  }

  function loadOverrides() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      return normalizeOverrides(JSON.parse(raw));
    } catch (error) {
      return {};
    }
  }

  function saveOverrides() {
    try {
      if (Object.keys(overrides).length) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch (error) {
      /* localStorage를 사용할 수 없는 환경에서는 현재 화면에만 적용됩니다. */
    }
  }

  function setStorageStatus(text, type) {
    if (!storageEl) return;
    storageEl.textContent = text;
    storageEl.classList.remove("is-success", "is-error");
    if (type === "success") storageEl.classList.add("is-success");
    if (type === "error") storageEl.classList.add("is-error");
  }

  function updateStorageStatus() {
    if (!adminMode || !storageEl) return;

    if (serverState === "ready") {
      if (serverToken) {
        setStorageStatus("서버 저장 준비됨 · 날짜를 바꾸면 서버에 저장됩니다.", "success");
      } else {
        setStorageStatus("서버 연결됨 · 관리자 토큰을 입력하면 서버에 저장됩니다.");
      }
      return;
    }

    if (serverState === "unconfigured") {
      setStorageStatus("서버 저장소 미설정 · 이 브라우저에만 저장됩니다.", "error");
      return;
    }

    if (serverState === "offline") {
      setStorageStatus("로컬 미리보기 · 이 브라우저에만 저장됩니다.");
      return;
    }

    setStorageStatus("저장 위치 확인 중...");
  }

  function loadServerOverrides() {
    if (typeof window.fetch !== "function") {
      serverState = "offline";
      updateStorageStatus();
      return;
    }

    window
      .fetch(SERVER_ENDPOINT, {
        headers: { Accept: "application/json" },
        cache: "no-store"
      })
      .then(function (response) {
        if (response.status === 503) {
          serverState = "unconfigured";
          updateStorageStatus();
          return null;
        }
        if (!response.ok) {
          serverState = "offline";
          updateStorageStatus();
          return null;
        }
        return response.json();
      })
      .then(function (data) {
        if (!data) return;
        overrides = normalizeOverrides(data.overrides);
        saveOverrides();
        render();
        serverState = "ready";
        updateStorageStatus();
      })
      .catch(function () {
        serverState = "offline";
        updateStorageStatus();
      });
  }

  function sendServerSave() {
    if (!serverToken) return;

    setStorageStatus("서버에 저장 중...");

    window
      .fetch(SERVER_ENDPOINT, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-admin-token": serverToken
        },
        body: JSON.stringify({ overrides: overrides })
      })
      .then(function (response) {
        if (response.status === 401) {
          setStorageStatus("관리자 토큰이 올바르지 않습니다. 이 브라우저에만 저장되었습니다.", "error");
          return null;
        }

        if (response.status === 503) {
          return response
            .json()
            .catch(function () {
              return {};
            })
            .then(function (data) {
              if (data && data.error === "admin_token_not_configured") {
                setStorageStatus("서버 ADMIN_TOKEN이 설정되지 않았습니다. 이 브라우저에만 저장되었습니다.", "error");
              } else {
                serverState = "unconfigured";
                setStorageStatus("서버 저장소가 설정되지 않았습니다. 이 브라우저에만 저장되었습니다.", "error");
              }
              return null;
            });
        }

        if (!response.ok) {
          setStorageStatus("서버 저장에 실패했습니다. 이 브라우저에만 저장되었습니다.", "error");
          return null;
        }

        return response.json().then(function () {
          serverState = "ready";
          var now = new Date();
          var hh = String(now.getHours()).padStart(2, "0");
          var mm = String(now.getMinutes()).padStart(2, "0");
          setStorageStatus("서버에 저장되었습니다. (" + hh + ":" + mm + ")", "success");
        });
      })
      .catch(function () {
        setStorageStatus("서버에 연결할 수 없습니다. 이 브라우저에만 저장되었습니다.", "error");
      });
  }

  function persistOverrides() {
    saveOverrides();

    if (serverState !== "ready" || !serverToken) {
      if (adminMode && storageEl) {
        if (serverState === "ready" && !serverToken) {
          setStorageStatus("이 브라우저에만 저장되었습니다. 서버 저장은 관리자 토큰이 필요합니다.");
        } else if (serverState === "unconfigured") {
          setStorageStatus("서버 저장소 미설정 · 이 브라우저에만 저장되었습니다.", "error");
        } else if (serverState === "offline") {
          setStorageStatus("로컬 미리보기 · 이 브라우저에만 저장되었습니다.");
        }
      }
      return;
    }

    window.clearTimeout(serverSaveTimer);
    serverSaveTimer = window.setTimeout(sendServerSave, 350);
  }

  function getDays() {
    var days = [];
    for (var i = 0; i < CONFIG.rangeDays; i += 1) {
      days.push(addDays(gridStart, i));
    }
    return days;
  }

  function nextClosed() {
    for (var date = addDays(today, 1); date <= rangeEnd; date = addDays(date, 1)) {
      if (statusOf(date) === "closed") return date;
    }
    return null;
  }

  function updateSummary() {
    var days = getDays();
    var counts = { normal: 0, morning: 0, afternoon: 0, closed: 0, total: days.length };

    days.forEach(function (date) {
      counts[statusOf(date)] += 1;
    });

    Array.prototype.forEach.call(
      document.querySelectorAll("[data-schedule-count]"),
      function (el) {
        var key = el.getAttribute("data-schedule-count");
        if (Object.prototype.hasOwnProperty.call(counts, key)) {
          el.textContent = counts[key].toLocaleString("ko-KR");
        }
      }
    );

    var rangeEl = document.querySelector("[data-schedule-range]");
    if (rangeEl) rangeEl.textContent = formatRange(gridStart, rangeEnd);

    var nextEl = document.querySelector("[data-schedule-next]");
    if (nextEl) {
      var next = nextClosed();
      if (next) {
        var holiday = holidayOf(next);
        var isDefaultHoliday = holiday && !overrides[dateKey(next)];
        nextEl.textContent = shortDate(next) + (isDefaultHoliday ? " · " + holiday : "");
      } else {
        nextEl.textContent = "4주 내 휴진 없음";
      }
    }
  }

  function renderDays() {
    host.innerHTML = "";

    getDays().forEach(function (date) {
      var status = statusOf(date);
      var isPast = date < today;
      var li = document.createElement("li");
      li.className = "schedule-day schedule-day--" + status;

      if (isPast) {
        li.classList.add("is-past");
      }

      if (sameDay(date, today)) {
        li.classList.add("is-today");
        li.setAttribute("aria-current", "date");
      }

      var inner = document.createElement(adminMode && !isPast ? "button" : "div");
      inner.className = "schedule-day__inner";

      if (adminMode && !isPast) {
        inner.type = "button";
        inner.setAttribute("data-apply-date", dateKey(date));
        inner.setAttribute(
          "aria-label",
          (sameDay(date, today) ? "오늘, " : "") +
            fullDate(date) +
            ", " +
            CONFIG.labels[status] +
            ". 선택한 상태로 변경"
        );
        inner.title = fullDate(date) + ", " + CONFIG.labels[status];
      }

      var weekday = document.createElement("span");
      weekday.className = "schedule-day__weekday";
      weekday.textContent = CONFIG.weekdays[date.getDay()];

      var dateEl = document.createElement("span");
      dateEl.className = "schedule-day__date";
      dateEl.textContent = date.getMonth() + 1 + "/" + date.getDate();

      var statusEl = document.createElement("span");
      statusEl.className = "schedule-day__status";

      var statusFull = document.createElement("span");
      statusFull.className = "schedule-day__status-full";
      statusFull.textContent = CONFIG.labels[status];

      var statusShort = document.createElement("span");
      statusShort.className = "schedule-day__status-short";
      statusShort.textContent = CONFIG.shortLabels[status];

      statusEl.appendChild(statusFull);
      statusEl.appendChild(statusShort);

      inner.appendChild(weekday);
      inner.appendChild(dateEl);
      inner.appendChild(statusEl);
      li.appendChild(inner);
      host.appendChild(li);
    });
  }

  function syncTodayCard() {
    var status = statusOf(today);
    var now = new Date();
    var nowMinutes = now.getHours() * 60 + now.getMinutes();
    var statusText = "오늘 휴진";
    var hoursText = "오늘은 휴진입니다.";
    var statusClass = "is-closed";

    if (status === "closed") {
      var holidayName = holidayOf(today);
      if (holidayName && !overrides[dateKey(today)]) {
        statusText += " · " + holidayName;
      }
    } else {
      var times = CONFIG.statusTimes[status];
      var openMinutes = minutesOf(times.open);
      var closeMinutes = minutesOf(times.close);
      hoursText = CONFIG.hours[status];

      if (nowMinutes < openMinutes) {
        if (status === "afternoon") {
          statusText = "오후 진료 시작 전";
        } else if (status === "morning") {
          statusText = "오전 진료 시작 전";
        } else {
          statusText = "진료 시작 전";
        }
      } else if (nowMinutes >= closeMinutes) {
        statusText = "진료 종료";
      } else {
        statusText = "진료 중";
        statusClass = "is-open";
      }
    }

    Array.prototype.forEach.call(document.querySelectorAll("[data-today-status]"), function (el) {
      el.className = "status-chip " + statusClass;
      el.textContent = statusText;
    });

    Array.prototype.forEach.call(document.querySelectorAll("[data-today-hours]"), function (el) {
      el.textContent = hoursText;
    });

    var quickText = "오늘(" + CONFIG.weekdays[today.getDay()] + ") " + (status === "closed" ? "휴진" : CONFIG.hours[status]);
    Array.prototype.forEach.call(document.querySelectorAll("[data-today-quick]"), function (el) {
      el.textContent = quickText;
    });
  }

  function updateStatusButtons() {
    statusButtons.forEach(function (button) {
      button.setAttribute(
        "aria-pressed",
        button.getAttribute("data-apply-status") === selectedStatus ? "true" : "false"
      );
    });
  }

  function announce(text) {
    if (messageEl) messageEl.textContent = text;
  }

  function render() {
    updateSummary();
    renderDays();
    syncTodayCard();
  }

  if (adminMode && editor) {
    editor.hidden = false;
    updateStatusButtons();
    updateStorageStatus();

    if (tokenInput) {
      tokenInput.addEventListener("input", function () {
        serverToken = tokenInput.value.trim();
        try {
          if (serverToken) {
            window.sessionStorage.setItem(SESSION_TOKEN_KEY, serverToken);
          } else {
            window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
          }
        } catch (error) {
          /* sessionStorage를 사용할 수 없는 환경에서는 현재 화면에만 적용됩니다. */
        }
        updateStorageStatus();
      });
    }

    statusButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        var status = button.getAttribute("data-apply-status");
        if (!isStatus(status)) return;
        selectedStatus = status;
        updateStatusButtons();
        announce(CONFIG.labels[status] + "를 선택했습니다. 날짜를 클릭하세요.");
      });
    });

    host.addEventListener("click", function (event) {
      var target = event.target.closest("[data-apply-date]");
      if (!target) return;

      var key = target.getAttribute("data-apply-date");
      var parts = key.split("-");
      var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      var fallback = defaultStatus(date);

      if (selectedStatus === fallback) {
        delete overrides[key];
      } else {
        overrides[key] = selectedStatus;
      }

      render();
      persistOverrides();
      announce(shortDate(date) + " · " + CONFIG.labels[selectedStatus] + "로 변경했습니다.");
    });

    if (resetButton) {
      resetButton.addEventListener("click", function () {
        overrides = {};
        render();
        persistOverrides();
        announce("기본 일정으로 초기화했습니다.");
      });
    }
  }

  render();
  loadServerOverrides();
})();
