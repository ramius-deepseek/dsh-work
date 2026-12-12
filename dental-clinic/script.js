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
   진료 일정 달력 — 홈페이지 내 통합
   오늘부터 두 달간의 정상진료·오후진료·휴진 일정을 렌더링합니다.

   운영 규칙을 바꾸려면 아래 CONFIG와 DENTAL_HOLIDAYS를 수정하세요.
   - rangeMonths: 오늘부터 표시할 기간(개월)
   - weekly: 요일별 진료 유형 (0=일요일 … 6=토요일)
   - holidays: DENTAL_HOLIDAYS (YYYY-MM-DD)
   ========================================================= */
(function initScheduleCalendar() {
  "use strict";

  var host = document.querySelector("[data-schedule-months]");
  if (!host) return;

  var CONFIG = {
    rangeMonths: 2,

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
      afternoon: "오후진료",
      closed: "휴진"
    },

    shortLabels: {
      normal: "정상",
      afternoon: "오후",
      closed: "휴진"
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

  function startOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  function addDays(date, amount) {
    var next = new Date(date);
    next.setDate(next.getDate() + amount);
    return next;
  }

  function addMonthsClamped(date, months) {
    var target = new Date(date.getFullYear(), date.getMonth() + months, 1);
    var lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(date.getDate(), lastDay));
    return target;
  }

  function sameDay(a, b) {
    return (
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()
    );
  }

  function holidayOf(date) {
    return DENTAL_HOLIDAYS[dateKey(date)] || "";
  }

  function statusOf(date) {
    return holidayOf(date) ? "closed" : CONFIG.weekly[date.getDay()];
  }

  function monthLabel(date) {
    return date.getFullYear() + "년 " + (date.getMonth() + 1) + "월";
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
  var rangeStart = today;
  var rangeEnd = addMonthsClamped(today, CONFIG.rangeMonths);
  var counts = { normal: 0, afternoon: 0, closed: 0, total: 0 };
  var nextClosed = null;

  for (var cursor = new Date(rangeStart); cursor <= rangeEnd; cursor = addDays(cursor, 1)) {
    var cursorStatus = statusOf(cursor);
    counts[cursorStatus] += 1;
    counts.total += 1;
    if (!nextClosed && cursor > today && cursorStatus === "closed") {
      nextClosed = new Date(cursor);
    }
  }

  Array.prototype.forEach.call(document.querySelectorAll("[data-schedule-count]"), function (el) {
    var key = el.getAttribute("data-schedule-count");
    if (Object.prototype.hasOwnProperty.call(counts, key)) {
      el.textContent = counts[key].toLocaleString("ko-KR");
    }
  });

  var rangeEl = document.querySelector("[data-schedule-range]");
  if (rangeEl) rangeEl.textContent = formatRange(rangeStart, rangeEnd);

  var nextEl = document.querySelector("[data-schedule-next]");
  if (nextEl) {
    nextEl.textContent = nextClosed
      ? shortDate(nextClosed) + (holidayOf(nextClosed) ? " · " + holidayOf(nextClosed) : "")
      : "기간 내 휴진 없음";
  }

  function emptyCell() {
    var td = document.createElement("td");
    td.className = "schedule-cell schedule-cell--empty";
    td.setAttribute("aria-hidden", "true");

    var inner = document.createElement("div");
    inner.className = "schedule-cell__inner";
    td.appendChild(inner);

    return td;
  }

  function buildDayCell(date) {
    var td = document.createElement("td");
    td.className = "schedule-cell";

    var inner = document.createElement("div");
    inner.className = "schedule-cell__inner";

    var dateEl = document.createElement("span");
    dateEl.className = "schedule-date";
    dateEl.textContent = String(date.getDate());
    inner.appendChild(dateEl);

    var inRange = date >= rangeStart && date <= rangeEnd;

    if (!inRange) {
      td.classList.add("schedule-cell--outside");
      td.setAttribute("aria-hidden", "true");
      td.appendChild(inner);
      return td;
    }

    var status = statusOf(date);
    td.classList.add("schedule-cell--" + status);
    td.setAttribute("data-status", status);

    var statusEl = document.createElement("span");
    statusEl.className = "schedule-status";

    var statusFull = document.createElement("span");
    statusFull.className = "schedule-status__full";
    statusFull.textContent = CONFIG.labels[status];

    var statusShort = document.createElement("span");
    statusShort.className = "schedule-status__short";
    statusShort.textContent = CONFIG.shortLabels[status];

    statusEl.appendChild(statusFull);
    statusEl.appendChild(statusShort);
    inner.appendChild(statusEl);

    var label = fullDate(date) + ", " + CONFIG.labels[status];
    if (holidayOf(date)) label += " (" + holidayOf(date) + ")";
    if (sameDay(date, today)) {
      td.classList.add("is-today");
      td.setAttribute("aria-current", "date");
      label = "오늘, " + label;
    }
    td.setAttribute("aria-label", label);
    td.title = label;

    td.appendChild(inner);
    return td;
  }

  function buildMonth(monthStart) {
    var article = document.createElement("article");
    article.className = "schedule-month";

    var head = document.createElement("div");
    head.className = "schedule-month__head";

    var title = document.createElement("h3");
    title.className = "schedule-month__title";
    title.textContent = monthLabel(monthStart);
    head.appendChild(title);

    if (
      monthStart.getFullYear() === today.getFullYear() &&
      monthStart.getMonth() === today.getMonth()
    ) {
      var tag = document.createElement("span");
      tag.className = "schedule-month__tag";
      tag.textContent = "이번 달";
      head.appendChild(tag);
    }

    article.appendChild(head);

    var table = document.createElement("table");
    table.className = "schedule-calendar";

    var caption = document.createElement("caption");
    caption.textContent = monthLabel(monthStart) + " 진료 일정";
    table.appendChild(caption);

    var thead = document.createElement("thead");
    var headRow = document.createElement("tr");
    CONFIG.weekdays.forEach(function (name) {
      var th = document.createElement("th");
      th.setAttribute("scope", "col");
      th.textContent = name;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    var tbody = document.createElement("tbody");
    var daysInMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate();
    var row = document.createElement("tr");
    var filled = 0;

    for (var blank = 0; blank < monthStart.getDay(); blank += 1) {
      row.appendChild(emptyCell());
      filled += 1;
    }

    for (var day = 1; day <= daysInMonth; day += 1) {
      if (filled === 7) {
        tbody.appendChild(row);
        row = document.createElement("tr");
        filled = 0;
      }

      row.appendChild(
        buildDayCell(new Date(monthStart.getFullYear(), monthStart.getMonth(), day))
      );
      filled += 1;
    }

    while (filled > 0 && filled < 7) {
      row.appendChild(emptyCell());
      filled += 1;
    }

    tbody.appendChild(row);
    table.appendChild(tbody);
    article.appendChild(table);

    return article;
  }

  var monthCursor = startOfMonth(rangeStart);
  var lastMonth = startOfMonth(rangeEnd);

  while (monthCursor <= lastMonth) {
    host.appendChild(buildMonth(monthCursor));
    monthCursor = addMonthsClamped(monthCursor, 1);
  }
})();

