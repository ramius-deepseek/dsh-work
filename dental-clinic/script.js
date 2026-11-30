/* =========================================================
   연세김 치과의원 — 진료 일정
   오늘부터 두 달간의 일정을 달력으로 렌더링합니다.

   운영 규칙을 바꾸려면 아래 CONFIG만 수정하면 됩니다.
   - rangeMonths: 오늘부터 표시할 기간(개월)
   - weekly: 요일별 진료 유형 (0=일요일 … 6=토요일)
   - holidays: 휴진 공휴일 (YYYY-MM-DD)
   - hours: 진료 유형별 시간
   ========================================================= */

(function () {
  "use strict";

  var CONFIG = {
    rangeMonths: 2,

    // 요일별 기본 진료 유형
    weekly: {
      0: "closed", // 일요일
      1: "normal", // 월요일
      2: "normal", // 화요일
      3: "afternoon", // 수요일 — 오전 휴진, 오후 진료
      4: "normal", // 목요일
      5: "normal", // 금요일
      6: "closed" // 토요일
    },

    // 공휴일 휴진 (필요에 따라 계속 추가)
    holidays: {
      "2026-12-25": "성탄절",
      "2027-01-01": "신정"
    },

    labels: {
      normal: "정상진료",
      afternoon: "오후진료",
      closed: "휴진"
    },

    // 좁은 화면(≤340px)에서만 사용하는 짧은 표기
    shortLabels: {
      normal: "정상",
      afternoon: "오후",
      closed: "휴진"
    },

    hours: {
      normal: "09:00 – 18:00",
      afternoon: "13:30 – 18:00",
      closed: "휴진"
    },

    weekdays: ["일", "월", "화", "수", "목", "금", "토"],
    longWeekdays: ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"]
  };

  /* ---------------------------------------------------------
     날짜 도우미
     --------------------------------------------------------- */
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
    return CONFIG.holidays[dateKey(date)] || "";
  }

  function statusOf(date) {
    // 공휴일은 요일과 관계없이 휴진
    return holidayOf(date) ? "closed" : CONFIG.weekly[date.getDay()];
  }

  function monthLabel(date) {
    return date.getFullYear() + "년 " + (date.getMonth() + 1) + "월";
  }

  function shortDate(date) {
    return (
      date.getMonth() + 1 + "월 " + date.getDate() + "일 (" + CONFIG.weekdays[date.getDay()] + ")"
    );
  }

  function todayLabel(date) {
    return (
      date.getMonth() + 1 + "월 " + date.getDate() + "일 " + CONFIG.longWeekdays[date.getDay()]
    );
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

  /* ---------------------------------------------------------
     기간과 집계
     --------------------------------------------------------- */
  var today = startOfDay(new Date());
  var rangeStart = today;
  var rangeEnd = addMonthsClamped(today, CONFIG.rangeMonths);

  var counts = { normal: 0, afternoon: 0, closed: 0, total: 0 };
  var nextClosed = null;

  for (var cursor = new Date(rangeStart); cursor <= rangeEnd; cursor = addDays(cursor, 1)) {
    var status = statusOf(cursor);
    counts[status] += 1;
    counts.total += 1;

    if (!nextClosed && cursor > today && status === "closed") {
      nextClosed = new Date(cursor);
    }
  }

  /* ---------------------------------------------------------
     오늘의 진료 카드
     --------------------------------------------------------- */
  var todayCard = document.querySelector(".today-card");
  var todayStatus = statusOf(today);

  if (todayCard) {
    todayCard.setAttribute("data-status", todayStatus);
  }

  var todayDateEl = document.querySelector("[data-today-date]");
  if (todayDateEl) {
    todayDateEl.textContent = todayLabel(today);
  }

  var todayChip = document.querySelector("[data-today-status]");
  if (todayChip) {
    todayChip.className = "status-chip status-chip--" + todayStatus;
    todayChip.textContent = CONFIG.labels[todayStatus];
    if (holidayOf(today)) {
      todayChip.textContent += " · " + holidayOf(today);
    }
  }

  var todayHoursEl = document.querySelector("[data-today-hours]");
  if (todayHoursEl) {
    todayHoursEl.textContent =
      todayStatus === "closed" ? "오늘은 휴진입니다." : CONFIG.hours[todayStatus];
  }

  var nextClosedEl = document.querySelector("[data-next-closed]");
  if (nextClosedEl) {
    if (nextClosed) {
      nextClosedEl.textContent = shortDate(nextClosed);
      if (holidayOf(nextClosed)) {
        nextClosedEl.textContent += " · " + holidayOf(nextClosed);
      }
    } else {
      nextClosedEl.textContent = "기간 내 휴진 없음";
    }
  }

  /* ---------------------------------------------------------
     범위 · 집계 표시
     --------------------------------------------------------- */
  var rangeEl = document.querySelector("[data-range]");
  if (rangeEl) {
    rangeEl.textContent = formatRange(rangeStart, rangeEnd);
  }

  var countEls = document.querySelectorAll("[data-count]");
  Array.prototype.forEach.call(countEls, function (el) {
    var name = el.getAttribute("data-count");
    if (Object.prototype.hasOwnProperty.call(counts, name)) {
      el.textContent = String(counts[name]);
    }
  });

  var yearEl = document.querySelector("[data-year]");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  /* ---------------------------------------------------------
     달력 렌더링
     --------------------------------------------------------- */
  function emptyCell() {
    var td = document.createElement("td");
    td.className = "cal-cell cal-cell--empty";
    td.setAttribute("aria-hidden", "true");

    var inner = document.createElement("div");
    inner.className = "cal-cell__inner";
    td.appendChild(inner);

    return td;
  }

  function buildDayCell(date) {
    var td = document.createElement("td");
    td.className = "cal-cell";
    td.setAttribute("data-date", dateKey(date));

    var inner = document.createElement("div");
    inner.className = "cal-cell__inner";

    var dateEl = document.createElement("span");
    dateEl.className = "cal-date";
    dateEl.textContent = String(date.getDate());
    inner.appendChild(dateEl);

    var inRange = date >= rangeStart && date <= rangeEnd;

    if (!inRange) {
      td.classList.add("cal-cell--outside");
      td.setAttribute("aria-hidden", "true");
      td.appendChild(inner);
      return td;
    }

    var status = statusOf(date);
    td.classList.add("cal-cell--" + status);
    td.setAttribute("data-status", status);

    var statusEl = document.createElement("span");
    statusEl.className = "cal-status";

    var statusFull = document.createElement("span");
    statusFull.className = "cal-status__full";
    statusFull.textContent = CONFIG.labels[status];

    var statusShort = document.createElement("span");
    statusShort.className = "cal-status__short";
    statusShort.textContent = CONFIG.shortLabels[status];

    statusEl.appendChild(statusFull);
    statusEl.appendChild(statusShort);
    inner.appendChild(statusEl);

    var label = fullDate(date) + ", " + CONFIG.labels[status];
    if (holidayOf(date)) {
      label += " (" + holidayOf(date) + ")";
    }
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
    article.className = "month-card";

    var head = document.createElement("div");
    head.className = "month-card__head";

    var title = document.createElement("h3");
    title.className = "month-card__title";
    title.textContent = monthLabel(monthStart);
    head.appendChild(title);

    if (
      monthStart.getFullYear() === today.getFullYear() &&
      monthStart.getMonth() === today.getMonth()
    ) {
      var tag = document.createElement("span");
      tag.className = "month-card__tag";
      tag.textContent = "이번 달";
      head.appendChild(tag);
    }

    article.appendChild(head);

    var table = document.createElement("table");
    table.className = "calendar";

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

  var monthsHost = document.querySelector("[data-months]");
  if (monthsHost) {
    var monthCursor = startOfMonth(rangeStart);
    var lastMonth = startOfMonth(rangeEnd);

    while (monthCursor <= lastMonth) {
      monthsHost.appendChild(buildMonth(monthCursor));
      monthCursor = addMonthsClamped(monthCursor, 1);
    }
  }
})();
