/*!
 * 계산기 허브 공통 유틸리티
 * - 숫자 서식/파싱, 입력 검증 표시, 토스트, 복사/공유, 탭, FAQ
 * - 모든 처리는 브라우저 안에서만 실행됩니다. (서버 전송·저장 없음)
 */
(function () {
  'use strict';

  var CalcHub = {};

  // ── 선택자 유틸 ────────────────────────────────────────────
  CalcHub.$ = function (sel, parent) { return (parent || document).querySelector(sel); };
  CalcHub.$$ = function (sel, parent) { return Array.prototype.slice.call((parent || document).querySelectorAll(sel)); };

  // ── 숫자 서식/파싱 ─────────────────────────────────────────
  /**
   * 입력 문자열을 숫자로 바꿉니다.
   * 허용: 숫자, 콤마, 공백, 소수점(소수점은 그대로), 맨 앞의 마이너스(오입력 검증용)
   * 빈 문자열·숫자가 아닌 문자열은 NaN
   */
  CalcHub.parseNumber = function (raw) {
    if (raw === null || raw === undefined) return NaN;
    var s = String(raw).trim().replace(/,/g, '').replace(/\s/g, '');
    if (s === '') return NaN;
    if (!/^-?\d*\.?\d+$/.test(s)) return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  };

  /** 1234567 → "1,234,567" */
  CalcHub.fmt = function (n) {
    if (typeof n !== 'number' || !isFinite(n)) return '-';
    return Math.round(n).toLocaleString('ko-KR');
  };

  CalcHub.fmtWon = function (n) {
    if (typeof n !== 'number' || !isFinite(n)) return '-';
    return CalcHub.fmt(n) + '원';
  };

  /** 1234.5 → "1,234.5" (소수 자리 수 지정) */
  CalcHub.fmtDecimal = function (n, digits) {
    if (typeof n !== 'number' || !isFinite(n)) return '-';
    var d = digits === undefined ? 1 : digits;
    return n.toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d });
  };

  /** 백분율 표시: 0.0917 → "9.17%" */
  CalcHub.fmtPct = function (ratio, digits) {
    if (typeof ratio !== 'number' || !isFinite(ratio)) return '-';
    var d = digits === undefined ? 2 : digits;
    return (ratio * 100).toFixed(d) + '%';
  };

  // ── 입력 필드 검증 표시 ────────────────────────────────────
  CalcHub.clearErrors = function (scope) {
    CalcHub.$$('.field-error', scope || document).forEach(function (el) { el.textContent = ''; el.hidden = true; });
    CalcHub.$$('[aria-invalid="true"]', scope || document).forEach(function (el) { el.removeAttribute('aria-invalid'); });
    CalcHub.$$('.field.has-error', scope || document).forEach(function (el) { el.classList.remove('has-error'); });
  };

  CalcHub.setError = function (fieldName, message) {
    var input = document.getElementById('f-' + fieldName);
    var err = document.getElementById('e-' + fieldName);
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      var wrap = input.closest('.field');
      if (wrap) wrap.classList.add('has-error');
    }
    if (err) { err.textContent = message; err.hidden = false; }
  };

  CalcHub.showErrors = function (errors, focusFirst) {
    CalcHub.clearErrors();
    if (!errors || !errors.length) return;
    errors.forEach(function (e) { CalcHub.setError(e.field, e.message); });
    if (focusFirst) {
      var first = document.getElementById('f-' + errors[0].field);
      if (first && first.focus) { try { first.focus({ preventScroll: false }); } catch (err) { first.focus(); } }
    }
  };

  // ── 토스트 ─────────────────────────────────────────────────
  var toastTimer = null;
  CalcHub.toast = function (message, type) {
    var el = document.getElementById('ch-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ch-toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.className = 'toast show' + (type ? ' toast-' + type : '');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, 2600);
  };

  // ── 복사 / 공유 ────────────────────────────────────────────
  CalcHub.copyText = function (text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () {
        return legacyCopy(text);
      });
    }
    return Promise.resolve(legacyCopy(text));
  };

  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.left = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  /**
   * 결과 요약을 공유합니다. (Web Share API 지원 시 공유 시트, 미지원 시 클립보드 복사)
   */
  CalcHub.shareResult = function (title, text) {
    if (navigator.share) {
      return navigator.share({ title: title, text: text }).then(function () {
        return 'shared';
      }).catch(function (err) {
        if (err && err.name === 'AbortError') return 'cancelled';
        return CalcHub.copyText(text).then(function (ok) { return ok ? 'copied' : 'failed'; });
      });
    }
    return CalcHub.copyText(text).then(function (ok) { return ok ? 'copied' : 'failed'; });
  };

  /** 복사 버튼 공통 처리 */
  CalcHub.bindCopyButton = function (button, getText, okMessage, failMessage) {
    if (!button) return;
    button.addEventListener('click', function () {
      var text = getText();
      if (!text) { CalcHub.toast('복사할 결과가 아직 없습니다. 입력값을 확인해 주세요.', 'warn'); return; }
      CalcHub.copyText(text).then(function (ok) {
        if (ok) CalcHub.toast(okMessage || '결과 요약을 클립보드에 복사했습니다.', 'ok');
        else CalcHub.toast(failMessage || '복사에 실패했습니다. 결과를 직접 선택해 복사해 주세요.', 'warn');
      });
    });
  };

  CalcHub.bindShareButton = function (button, getTitle, getText) {
    if (!button) return;
    button.addEventListener('click', function () {
      var text = getText();
      if (!text) { CalcHub.toast('공유할 결과가 아직 없습니다. 입력값을 확인해 주세요.', 'warn'); return; }
      CalcHub.shareResult(getTitle(), text).then(function (res) {
        if (res === 'copied') CalcHub.toast('공유 기능이 없는 환경이라 결과 요약을 클립보드에 복사했습니다.', 'ok');
        else if (res === 'shared') CalcHub.toast('공유 창을 열었습니다.', 'ok');
        else if (res === 'failed') CalcHub.toast('공유에 실패했습니다. 결과를 직접 선택해 복사해 주세요.', 'warn');
      });
    });
  };

  // ── 탭 ────────────────────────────────────────────────────
  /**
   * 컨테이너 안의 [role=tab][data-tab] 버튼과 [data-panel] 패널을 전환합니다.
   */
  CalcHub.initTabs = function (containerSel) {
    var container = typeof containerSel === 'string' ? CalcHub.$(containerSel) : containerSel;
    if (!container) return;
    var tabs = CalcHub.$$('[role="tab"]', container);
    // 패널은 탭 목록 바깥(형제 위치)에 있을 수 있으므로 aria-controls로 연결합니다.
    var panels = tabs.map(function (t) {
      var id = t.getAttribute('aria-controls');
      return id ? document.getElementById(id) : null;
    }).filter(function (p) { return !!p; });
    if (!panels.length) panels = CalcHub.$$('[data-panel]', container.parentNode || document);
    if (!tabs.length) return;

    function activate(tab, focus) {
      var target = tab.getAttribute('data-tab');
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.setAttribute('tabindex', on ? '0' : '-1');
        t.classList.toggle('is-active', on);
      });
      panels.forEach(function (p) {
        var on = p.getAttribute('data-panel') === target;
        p.hidden = !on;
        p.classList.toggle('is-active', on);
      });
      if (focus) tab.focus();
      container.dispatchEvent(new CustomEvent('calchub:tabchange', { detail: { tab: target } }));
    }

    tabs.forEach(function (tab, idx) {
      tab.addEventListener('click', function () { activate(tab, false); });
      tab.addEventListener('keydown', function (ev) {
        var key = ev.key;
        var next = null;
        if (key === 'ArrowRight' || key === 'ArrowDown') next = tabs[(idx + 1) % tabs.length];
        else if (key === 'ArrowLeft' || key === 'ArrowUp') next = tabs[(idx - 1 + tabs.length) % tabs.length];
        else if (key === 'Home') next = tabs[0];
        else if (key === 'End') next = tabs[tabs.length - 1];
        if (next) { ev.preventDefault(); activate(next, true); }
      });
    });

    var initial = tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0] || tabs[0];
    activate(initial, false);
  };

  // ── 입력값 천 단위 콤마 표시 (blur 시) ────────────────────
  CalcHub.formatInputOnBlur = function (input) {
    input.addEventListener('blur', function () {
      var n = CalcHub.parseNumber(input.value);
      if (isFinite(n) && Math.floor(n) === n && Math.abs(n) < 1e15) {
        input.value = n.toLocaleString('ko-KR');
      }
    });
  };

  CalcHub.bindNumberFormat = function (scopeSel) {
    CalcHub.$$('input[data-number]', typeof scopeSel === 'string' ? CalcHub.$(scopeSel) : (scopeSel || document)).forEach(function (input) {
      input.addEventListener('blur', function () {
        var n = CalcHub.parseNumber(input.value);
        if (isFinite(n) && Math.abs(n) < 1e15) {
          input.value = (Math.floor(n) === n ? n : n).toLocaleString('ko-KR', { maximumFractionDigits: 4 });
        }
      });
    });
  };

  // ── 표 렌더링 ─────────────────────────────────────────────
  /** rows: array of array of string (첫 칸은 th로 표시) */
  CalcHub.renderTable = function (tbody, rows) {
    if (!tbody) return;
    tbody.textContent = '';
    rows.forEach(function (cells) {
      var tr = document.createElement('tr');
      cells.forEach(function (cell, i) {
        var el = document.createElement(i === 0 ? 'th' : 'td');
        if (i === 0) el.setAttribute('scope', 'row');
        if (cell && typeof cell === 'object') {
          el.textContent = cell.text;
          if (cell.className) el.className = cell.className;
          if (cell.colspan) el.colSpan = cell.colspan;
        } else {
          el.textContent = cell;
        }
        tr.appendChild(el);
      });
      tbody.appendChild(tr);
    });
  };

  // ── 디바운스 ──────────────────────────────────────────────
  CalcHub.debounce = function (fn, wait) {
    var t = null;
    return function () {
      var args = arguments, ctx = this;
      if (t) clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, wait || 150);
    };
  };

  /** 날짜(YYYY-MM-DD) 오늘 날짜 문자열 */
  CalcHub.todayISO = function () {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  };

  // ── FAQ (details) — 한 번에 하나만 열기 (선택) ─────────────
  CalcHub.initFaq = function () {
    var items = CalcHub.$$('.faq-item');
    items.forEach(function (d) {
      d.addEventListener('toggle', function () {
        if (d.open) {
          items.forEach(function (other) { if (other !== d && other.open) other.open = false; });
        }
      });
    });
  };

  // ── 초기화 ────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', function () {
    CalcHub.initFaq();
    CalcHub.bindNumberFormat(document);
    // 준비 중 카드 안내
    CalcHub.$$('[data-coming-soon]').forEach(function (el) {
      el.addEventListener('click', function (ev) {
        ev.preventDefault();
        CalcHub.toast('2차·3차 도구는 준비 중입니다. 1차 3종 검수 후 순차 공개됩니다.', 'warn');
      });
    });
  });

  window.CalcHub = CalcHub;
})();
