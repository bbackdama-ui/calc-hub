/*!
 * loan.html 렌더링 스크립트 (대출 상환 / 중도상환수수료)
 */
(function () {
  'use strict';
  var CH = window.CalcHub;
  var LC = window.LoanCalc;

  // ── 기기 내 임시 저장 (localStorage 전용 · 서버 전송 없음) ──
  var LS_KEYS = {
    loan: 'calchub.loan.loanInputs.v1',
    refi: 'calchub.loan.refiInputs.v1',
    checklist: 'calchub.loan.refiChecklist.v1'
  };
  function lsGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function lsSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* 저장 불가 환경은 무시 */ }
  }
  function lsDel(key) {
    try { window.localStorage.removeItem(key); } catch (e) { /* ignore */ }
  }
  function lsGetJson(key) {
    var raw = lsGet(key);
    if (!raw) return null;
    try {
      var obj = JSON.parse(raw);
      return (obj && typeof obj === 'object') ? obj : null;
    } catch (e) { return null; }
  }

  CH.initTabs('#calc-tabs');

  // ═══════════════════════════════════════════════════════════
  // 1) 대출 이자·상환 스케줄
  // ═══════════════════════════════════════════════════════════
  var loanForm = document.getElementById('loan-form');
  var loanBody = document.getElementById('loan-result-body');
  var loanError = document.getElementById('loan-result-error');
  var loanTbodySummary = document.getElementById('loan-summary-tbody');
  var loanTbodyYearly = document.getElementById('loan-yearly-tbody');
  var loanTbodyMonthly = document.getElementById('loan-monthly-tbody');
  var loanNotes = document.getElementById('loan-notes');

  var principalInput = document.getElementById('f-principal');
  var rateInput = document.getElementById('f-annualRatePct');
  var monthsInput = document.getElementById('f-months');
  var loanResetBtn = document.getElementById('btn-loan-reset');

  var LOAN_DEFAULTS = (function () {
    var m = loanForm.querySelector('input[name="method"]:checked');
    return {
      principal: principalInput.value,
      annualRatePct: rateInput.value,
      months: monthsInput.value,
      method: m ? m.value : 'equalPayment'
    };
  })();

  var lastLoan = null;

  function applyLoanValues(v) {
    principalInput.value = typeof v.principal === 'string' ? v.principal : LOAN_DEFAULTS.principal;
    rateInput.value = typeof v.annualRatePct === 'string' ? v.annualRatePct : LOAN_DEFAULTS.annualRatePct;
    monthsInput.value = typeof v.months === 'string' ? v.months : LOAN_DEFAULTS.months;
    var method = (typeof v.method === 'string' && LC.METHODS[v.method]) ? v.method : LOAN_DEFAULTS.method;
    var radio = loanForm.querySelector('input[name="method"][value="' + method + '"]');
    if (radio) radio.checked = true;
  }

  function saveLoanInputs() {
    var m = loanForm.querySelector('input[name="method"]:checked');
    lsSet(LS_KEYS.loan, JSON.stringify({
      principal: principalInput.value,
      annualRatePct: rateInput.value,
      months: monthsInput.value,
      method: m ? m.value : 'equalPayment'
    }));
  }

  function restoreLoanInputs() {
    var v = lsGetJson(LS_KEYS.loan);
    if (!v) return false;
    applyLoanValues(v);
    return true;
  }

  function readLoan() {
    var m = loanForm.querySelector('input[name="method"]:checked');
    return {
      principal: CH.parseNumber(principalInput.value),
      annualRatePct: CH.parseNumber(rateInput.value),
      months: CH.parseNumber(monthsInput.value),
      method: m ? m.value : 'equalPayment'
    };
  }

  function cell(text, tag) {
    var el = document.createElement(tag || 'td');
    el.textContent = text;
    return el;
  }

  function basisTh(label, basis) {
    var th = document.createElement('th');
    th.setAttribute('scope', 'row');
    th.appendChild(document.createTextNode(label));
    if (basis) {
      var s = document.createElement('span');
      s.className = 'basis';
      s.style.display = 'block';
      s.textContent = basis;
      th.appendChild(s);
    }
    return th;
  }

  function renderLoan(res) {
    lastLoan = res;
    loanError.hidden = true;
    loanBody.hidden = false;

    var isBullet = res.method === 'bullet';
    document.getElementById('lr-hero-label').textContent = isBullet
      ? '월 이자 (만기 전 매달 · ' + res.methodLabel + ')'
      : '월 상환금 (첫 달 · ' + res.methodLabel + ')';
    document.getElementById('lr-first-payment').innerHTML = CH.fmt(res.firstPayment) + '<small>원</small>';
    document.getElementById('lr-total-interest').textContent = CH.fmtWon(res.totalInterest);
    document.getElementById('lr-total-payment').textContent = CH.fmtWon(res.totalPayment);
    document.getElementById('lr-interest-ratio').textContent = CH.fmtPct(res.totalInterest / res.principal, 1);

    document.getElementById('lr-principal').textContent = CH.fmtWon(res.principal);
    document.getElementById('lr-rate').textContent = res.annualRatePct + '% / 월 ' + (Math.round(res.monthlyRatePct * 10000) / 10000) + '%';
    document.getElementById('lr-term').textContent = res.months + '개월' + (res.months >= 12 ? ' (' + (Math.round(res.years * 10) / 10) + '년)' : '');
    document.getElementById('lr-method').textContent = res.methodLabel;

    // 상환 요약 표
    loanTbodySummary.textContent = '';
    var summary = [
      ['첫 달 상환액', CH.fmtWon(res.firstPayment), '이자 ' + CH.fmtWon(res.firstInterest) + ' + 원금 ' + CH.fmtWon(res.firstPrincipal)],
      ['마지막 달 상환액', CH.fmtWon(res.lastPayment), isBullet ? '원금 + 마지막 달 이자' : '잔액 정리 회차'],
      ['월 평균 상환액', CH.fmtWon(res.totalPayment / res.months), '총 상환액 ÷ 대출기간(개월)'],
      ['총 이자', CH.fmtWon(res.totalInterest), '대출기간 동안 내는 이자 합계'],
      ['총 상환액', CH.fmtWon(res.totalPayment), '원금 + 총 이자'],
      ['총 이자 비율', CH.fmtPct(res.totalInterest / res.principal, 1), '총 이자 ÷ 대출원금']
    ];
    summary.forEach(function (row, idx) {
      var tr = document.createElement('tr');
      if (idx === 3) tr.className = 'highlight';
      tr.appendChild(basisTh(row[0], row[2]));
      var td = cell(row[1]);
      td.className = 'num';
      tr.appendChild(td);
      loanTbodySummary.appendChild(tr);
    });

    // 연차별 스케줄
    loanTbodyYearly.textContent = '';
    res.yearly.forEach(function (y) {
      var tr = document.createElement('tr');
      tr.appendChild(cell(y.year + '년차' + (y.months < 12 ? ' (' + y.months + '개월)' : ''), 'th'));
      [y.payment, y.principal, y.interest, y.balanceEnd].forEach(function (v, i) {
        var td = cell(CH.fmt(v));
        td.className = 'num' + (i === 0 ? ' col-pay' : '');
        tr.appendChild(td);
      });
      loanTbodyYearly.appendChild(tr);
    });

    // 월별 (첫 12개월)
    loanTbodyMonthly.textContent = '';
    res.schedule.slice(0, 12).forEach(function (m) {
      var tr = document.createElement('tr');
      tr.appendChild(cell(m.month + '회차', 'th'));
      [m.payment, m.principal, m.interest, m.balance].forEach(function (v, i) {
        var td = cell(CH.fmt(v));
        td.className = 'num' + (i === 0 ? ' col-pay' : '');
        tr.appendChild(td);
      });
      loanTbodyMonthly.appendChild(tr);
    });

    // 메모
    loanNotes.textContent = '';
    var notes = [
      '원 단위 반올림과 마지막 회차 잔액 정리 때문에 금융회사 실제 상환액과 원 단위 차이가 있을 수 있습니다.',
      '변동금리 대출은 입력한 금리가 만기까지 유지된다고 가정한 결과입니다.',
      '이자는 매월 초 잔액 기준으로 계산했고, 실제 금융회사의 이자 일수 계산 방식(월 단위·일 단위)에 따라 차이가 날 수 있습니다.',
      '중도상환수수료는 위 「중도상환수수료」 탭에서 계산할 수 있습니다.',
      '작은 화면에서는 연차별·월별 표의 상환액(원금+이자) 열을 숨기고 원금·이자·잔여원금만 표시합니다.'
    ];
    if (isBullet) {
      notes.unshift('만기일시상환은 만기까지 매달 이자만 납부하고, 마지막 달에 원금과 그 달 이자를 함께 상환합니다.');
    } else if (res.method === 'equalPrincipal') {
      notes.unshift('원금균등상환은 매달 같은 원금(' + CH.fmtWon(res.firstPrincipal) + ')에 잔액 이자를 더해 상환합니다.');
    }
    notes.forEach(function (n) {
      var li = document.createElement('li');
      li.textContent = n;
      loanNotes.appendChild(li);
    });
  }

  function buildLoanText() {
    var r = lastLoan;
    if (!r) return null;
    var lines = [];
    lines.push('[대출 이자 계산기 · ' + r.methodLabel + ']');
    lines.push('대출금액 ' + CH.fmtWon(r.principal) + ' · 연 ' + r.annualRatePct + '% · ' + r.months + '개월');
    lines.push('· 첫 달 상환액 ' + CH.fmtWon(r.firstPayment) + ' (이자 ' + CH.fmtWon(r.firstInterest) + ' + 원금 ' + CH.fmtWon(r.firstPrincipal) + ')');
    lines.push('· 마지막 달 상환액 ' + CH.fmtWon(r.lastPayment));
    lines.push('· 총 이자 ' + CH.fmtWon(r.totalInterest) + ' · 총 상환액 ' + CH.fmtWon(r.totalPayment));
    lines.push('· 총 이자 비율 ' + CH.fmtPct(r.totalInterest / r.principal, 1));
    lines.push('');
    lines.push('※ 참고용 계산 결과 (기준 확인일 2026-12-25)');
    return lines.join('\n');
  }

  var loanRunDebounced = CH.debounce(function () { runLoan(true, false); }, 220);

  function runLoan(showValidation, focusFirst) {
    saveLoanInputs();
    var res = LC.computeLoan(readLoan());
    if (!res.ok) {
      if (showValidation) {
        lastLoan = null;
        loanBody.hidden = true;
        loanError.hidden = false;
        loanError.textContent = '입력값을 확인해 주세요: ' + res.errors.map(function (e) { return e.message; }).join(' ');
        CH.showErrors(res.errors, focusFirst);
      } else { loanBody.hidden = true; loanError.hidden = true; }
      return;
    }
    CH.clearErrors(loanForm);
    renderLoan(res);
  }

  loanForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    runLoan(true, true);
    if (lastLoan) document.getElementById('loan-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  loanForm.addEventListener('input', function (ev) {
    if (ev.target && ev.target.type === 'radio') return;
    loanRunDebounced();
  });
  loanForm.addEventListener('change', function () { runLoan(true, false); });

  CH.$$('[data-principal]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      principalInput.value = CH.fmt(Number(chip.getAttribute('data-principal')));
      runLoan(true);
    });
  });
  CH.$$('[data-rate]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      rateInput.value = chip.getAttribute('data-rate');
      runLoan(true);
    });
  });
  CH.$$('[data-months]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      monthsInput.value = chip.getAttribute('data-months');
      updateMonthsHint();
      runLoan(true);
    });
  });

  function updateMonthsHint() {
    var m = CH.parseNumber(monthsInput.value);
    var hint = document.getElementById('h-months');
    if (hint) {
      hint.textContent = (isFinite(m) && m > 0 && m % 12 === 0)
        ? m + '개월 = ' + (m / 12) + '년'
        : '개월 수로 입력 (60개월 = 5년)';
    }
  }
  monthsInput.addEventListener('input', updateMonthsHint);
  updateMonthsHint();
  CH.formatInputOnBlur(principalInput);

  CH.bindCopyButton(document.getElementById('btn-loan-copy'), buildLoanText);
  CH.bindShareButton(document.getElementById('btn-loan-share'), function () { return '대출 이자 계산 결과'; }, buildLoanText);

  if (loanResetBtn) {
    loanResetBtn.addEventListener('click', function () {
      applyLoanValues(LOAN_DEFAULTS);
      updateMonthsHint();
      CH.clearErrors(loanForm);
      runLoan(false, false);
      lsDel(LS_KEYS.loan);
      CH.toast('이 기기에 저장된 대출 입력값을 초기화했습니다.', 'ok');
    });
  }

  // 직전 입력값 복원 (이 기기의 localStorage에 저장된 값만)
  if (restoreLoanInputs()) {
    updateMonthsHint();
    runLoan(false, false);
  }

  // ═══════════════════════════════════════════════════════════
  // 2) 중도상환수수료
  // ═══════════════════════════════════════════════════════════
  var prepayForm = document.getElementById('prepay-form');
  var prepayBody = document.getElementById('prepay-result-body');
  var prepayError = document.getElementById('prepay-result-error');
  var prepayTbody = document.getElementById('prepay-tbody');
  var prepayNotes = document.getElementById('prepay-notes');
  var prepayHero = document.getElementById('pr-hero');

  var pAmount = document.getElementById('f-amount');
  var pRate = document.getElementById('f-ratePct');
  var pStart = document.getElementById('f-startDate');
  var pEnd = document.getElementById('f-endDate');
  var pRepay = document.getElementById('f-repayDate');
  var pPreset = document.getElementById('f-fee-preset');

  var lastPrepay = null;

  function readPrepay() {
    return {
      amount: CH.parseNumber(pAmount.value),
      ratePct: CH.parseNumber(pRate.value),
      startDate: pStart.value,
      endDate: pEnd.value,
      repayDate: pRepay.value
    };
  }

  function renderPrepay(res) {
    lastPrepay = res;
    prepayError.hidden = true;
    prepayBody.hidden = false;

    prepayHero.className = 'result-hero' + (res.exempt ? ' warn' : '');
    document.getElementById('pr-hero-label').textContent = res.exempt ? '중도상환수수료 — 면제' : '중도상환수수료 (예상)';
    document.getElementById('pr-fee').innerHTML = CH.fmt(res.fee) + '<small>원</small>';
    document.getElementById('pr-exempt-text').textContent = res.exempt
      ? res.exemptReason
      : '상환금액 ' + CH.fmtWon(res.amount) + ' × 수수료율 ' + res.ratePct + '% × 잔존일수 비율 ' + CH.fmtPct(res.rateApplied, 2);

    document.getElementById('pr-period').textContent = res.totalDays.toLocaleString('ko-KR') + '일';
    document.getElementById('pr-elapsed').textContent = res.elapsedDays.toLocaleString('ko-KR') + '일';
    document.getElementById('pr-remaining').textContent = res.remainingDays.toLocaleString('ko-KR') + '일';
    document.getElementById('pr-rate').textContent = res.ratePct + '%';

    prepayTbody.textContent = '';
    var rows = [
      ['중도상환금액', CH.fmtWon(res.amount), ''],
      ['중도상환수수료율', res.ratePct + '%', '약정 시점 공시 요율'],
      ['대출 실행일', res.startDate, ''],
      ['대출 만기일', res.endDate, ''],
      ['중도상환 예정일', res.repayDate, ''],
      ['수수료 부과기간', res.totalDays.toLocaleString('ko-KR') + '일', res.periodStart + ' ~ ' + res.periodEnd + (res.periodCappedTo3Years ? ' (대출기간 3년 초과 → 3년째 날을 만기로 간주)' : '')],
      ['경과일수', res.elapsedDays.toLocaleString('ko-KR') + '일', '실행일 ~ 상환 예정일'],
      ['잔존일수', res.remainingDays.toLocaleString('ko-KR') + '일', '상환 예정일 ~ 부과기간 종료일'],
      ['적용 비율', res.exempt ? '0%' : CH.fmtPct(res.rateApplied, 2), '잔존일수 ÷ 수수료 부과기간'],
      ['중도상환수수료', CH.fmtWon(res.fee), '원 미만 절사']
    ];
    rows.forEach(function (row, idx) {
      var tr = document.createElement('tr');
      if (idx === rows.length - 1) tr.className = 'highlight';
      tr.appendChild(basisTh(row[0], row[2]));
      var td = cell(row[1]);
      td.className = 'num';
      tr.appendChild(td);
      prepayTbody.appendChild(tr);
    });

    prepayNotes.textContent = '';
    var notes = [
      '금융소비자보호법 제20조: 대출 실행일부터 3년이 지나면 중도상환수수료가 면제됩니다.',
      '대출기간이 3년을 초과하면 대출일로부터 3년째 되는 날(' + res.threeYearPoint + ')을 만기일로 간주해 계산합니다.',
      '수수료율은 약정 시점의 공시 요율이 적용되며 은행·상품마다 다릅니다. 실제 금액은 약정서와 금융회사 공시를 확인하세요.',
      '일부 은행은 연간 일정 한도까지 중도상환수수료를 면제합니다.'
    ];
    notes.forEach(function (n) {
      var li = document.createElement('li');
      li.textContent = n;
      prepayNotes.appendChild(li);
    });
  }

  function buildPrepayText() {
    var r = lastPrepay;
    if (!r) return null;
    var lines = [];
    lines.push('[중도상환수수료 계산기]');
    lines.push('중도상환금액 ' + CH.fmtWon(r.amount) + ' · 수수료율 ' + r.ratePct + '%');
    lines.push('대출 실행일 ' + r.startDate + ' · 만기일 ' + r.endDate + ' · 상환 예정일 ' + r.repayDate);
    lines.push('· 부과기간 ' + r.totalDays + '일 · 경과 ' + r.elapsedDays + '일 · 잔존 ' + r.remainingDays + '일');
    lines.push('· 중도상환수수료 ' + CH.fmtWon(r.fee) + (r.exempt ? ' (' + r.exemptReason + ')' : ''));
    lines.push('');
    lines.push('※ 참고용 계산 결과 (기준 확인일 2026-12-25)');
    return lines.join('\n');
  }

  function runPrepay(showValidation, focusFirst) {
    var res = LC.computePrepayment(readPrepay());
    if (!res.ok) {
      if (showValidation) {
        lastPrepay = null;
        prepayBody.hidden = true;
        prepayError.hidden = false;
        prepayError.textContent = '입력값을 확인해 주세요: ' + res.errors.map(function (e) { return e.message; }).join(' ');
        CH.showErrors(res.errors, focusFirst);
      } else { prepayBody.hidden = true; prepayError.hidden = true; }
      return;
    }
    CH.clearErrors(prepayForm);
    renderPrepay(res);
  }

  var prepayDebounced = CH.debounce(function () { runPrepay(true, false); }, 220);

  prepayForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    runPrepay(true, true);
    if (lastPrepay) document.getElementById('prepay-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  prepayForm.addEventListener('input', function () { prepayDebounced(); });
  prepayForm.addEventListener('change', function () { runPrepay(true, false); });

  pPreset.addEventListener('change', function () {
    if (pPreset.value !== 'custom') {
      pRate.value = pPreset.value;
      runPrepay(true);
    }
  });
  pRate.addEventListener('input', function () {
    var matched = false;
    Array.prototype.forEach.call(pPreset.options, function (opt) {
      if (opt.value !== 'custom' && Number(opt.value) === CH.parseNumber(pRate.value)) { pPreset.value = opt.value; matched = true; }
    });
    if (!matched) pPreset.value = 'custom';
  });
  CH.formatInputOnBlur(pAmount);

  // 날짜 프리셋
  CH.$$('[data-prepay-preset]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var start = LC.parseDate(pStart.value);
      if (!start) { CH.toast('먼저 대출 실행일을 올바른 날짜로 입력해 주세요.', 'warn'); return; }
      var years = btn.getAttribute('data-prepay-preset') === '1y' ? 1 : btn.getAttribute('data-prepay-preset') === '2y' ? 2 : 3;
      pRepay.value = LC.fmtDate(LC.addYears(start, years));
      runPrepay(true);
    });
  });

  CH.bindCopyButton(document.getElementById('btn-prepay-copy'), buildPrepayText);
  CH.bindShareButton(document.getElementById('btn-prepay-share'), function () { return '중도상환수수료 계산 결과'; }, buildPrepayText);

  // ═══════════════════════════════════════════════════════════
  // 3) 금리 갈아타기(대환) 손익분기
  // ═══════════════════════════════════════════════════════════
  var refiForm = document.getElementById('refi-form');
  var refiBody = document.getElementById('refi-result-body');
  var refiError = document.getElementById('refi-result-error');
  var refiHero = document.getElementById('rf-hero');
  var refiCompare = document.getElementById('refi-compare-tbody');
  var refiCost = document.getElementById('refi-cost-tbody');
  var refiNotes = document.getElementById('refi-notes');
  var refiWarning = document.getElementById('refi-cost-warning');
  var refiSensTbody = document.getElementById('refi-sensitivity-tbody');
  var sensHorizonTh = document.getElementById('sens-horizon-th');
  var sensNote = document.getElementById('refi-sensitivity-note');

  var rBalance = document.getElementById('f-balance');
  var rCurRate = document.getElementById('f-currentRate');
  var rNewRate = document.getElementById('f-newRate');
  var rMonths = document.getElementById('f-remainingMonths');
  var rMethod = document.getElementById('f-refiMethod');
  var rFee = document.getElementById('f-prepayFee');
  var rOther = document.getElementById('f-otherCosts');

  var refiConclusion = document.getElementById('rf-conclusion');
  var refiChecklist = document.getElementById('refi-checklist');
  var refiResetBtn = document.getElementById('btn-refi-reset');
  var refiEditBtn = document.getElementById('btn-refi-edit');
  var includeAmountsChk = document.getElementById('chk-refi-include-amounts');

  var REFI_DEFAULTS = {
    balance: rBalance.value,
    currentRatePct: rCurRate.value,
    newRatePct: rNewRate.value,
    remainingMonths: rMonths.value,
    method: rMethod.value,
    prepaymentFee: rFee.value,
    otherCosts: rOther.value
  };

  var lastRefi = null;

  function applyRefiValues(v) {
    rBalance.value = typeof v.balance === 'string' ? v.balance : REFI_DEFAULTS.balance;
    rCurRate.value = typeof v.currentRatePct === 'string' ? v.currentRatePct : REFI_DEFAULTS.currentRatePct;
    rNewRate.value = typeof v.newRatePct === 'string' ? v.newRatePct : REFI_DEFAULTS.newRatePct;
    rMonths.value = typeof v.remainingMonths === 'string' ? v.remainingMonths : REFI_DEFAULTS.remainingMonths;
    rMethod.value = (typeof v.method === 'string' && LC.METHODS[v.method]) ? v.method : REFI_DEFAULTS.method;
    rFee.value = typeof v.prepaymentFee === 'string' ? v.prepaymentFee : REFI_DEFAULTS.prepaymentFee;
    rOther.value = typeof v.otherCosts === 'string' ? v.otherCosts : REFI_DEFAULTS.otherCosts;
  }

  function saveRefiInputs() {
    lsSet(LS_KEYS.refi, JSON.stringify({
      balance: rBalance.value,
      currentRatePct: rCurRate.value,
      newRatePct: rNewRate.value,
      remainingMonths: rMonths.value,
      method: rMethod.value,
      prepaymentFee: rFee.value,
      otherCosts: rOther.value
    }));
  }

  function restoreRefiInputs() {
    var v = lsGetJson(LS_KEYS.refi);
    if (!v) return false;
    applyRefiValues(v);
    return true;
  }

  function refiSavingPct(res) {
    if (typeof res.monthlyPaymentSavingPct === 'number' && isFinite(res.monthlyPaymentSavingPct)) return res.monthlyPaymentSavingPct;
    if (res.current.firstPayment > 0) return res.monthlyPaymentSaving / res.current.firstPayment * 100;
    return 0;
  }

  function readRefi() {
    return {
      balance: CH.parseNumber(rBalance.value),
      currentRatePct: CH.parseNumber(rCurRate.value),
      newRatePct: CH.parseNumber(rNewRate.value),
      remainingMonths: CH.parseNumber(rMonths.value),
      prepaymentFee: rFee.value.trim() === '' ? 0 : CH.parseNumber(rFee.value),
      otherCosts: rOther.value.trim() === '' ? 0 : CH.parseNumber(rOther.value),
      method: rMethod.value
    };
  }

  function monthsText(m) {
    if (m === null || m === undefined) return '남은 기간 내 회수 불가';
    if (m === 0) return '즉시 회수';
    var y = Math.floor(m / 12), r = m % 12;
    return m + '개월' + (y > 0 ? ' (' + y + '년' + (r > 0 ? ' ' + r + '개월' : '') + ')' : '');
  }

  function extraCostText(n) {
    if (n === 0) return '0원';
    if (n % 10000 === 0) return CH.fmt(n / 10000) + '만 원';
    return CH.fmtWon(n);
  }

  function sensMonthsText(m) {
    if (m === null || m === undefined) return '회수 불가';
    if (m === 0) return '즉시';
    return m + '개월';
  }

  function renderRefiSensitivity(sens) {
    if (!refiSensTbody) return;
    refiSensTbody.textContent = '';
    if (!sens || !sens.ok) return;
    var h = sens.horizonMonths;
    var horizonLabel = h === 36 ? '3년' : h + '개월';
    if (sensHorizonTh) sensHorizonTh.textContent = horizonLabel + ' 순절감액';
    if (sensNote) {
      sensNote.textContent = '※ ' + horizonLabel + ' 순절감액 = ' + (h === 36 ? '3년(36개월)' : '남은 ' + h + '개월')
        + ' 누적 상환액 절감 − 총 전환 비용. 강조된 행(' + extraCostText(sens.currentOtherCosts) + ')이 현재 입력값입니다.';
    }
    sens.rows.forEach(function (row) {
      var tr = document.createElement('tr');
      if (row.isCurrent) tr.className = 'highlight';
      var th = document.createElement('th');
      th.setAttribute('scope', 'row');
      th.appendChild(document.createTextNode(extraCostText(row.extraCost)));
      if (row.isCurrent) {
        var now = document.createElement('span');
        now.className = 'sens-now';
        now.textContent = '현재';
        th.appendChild(now);
      }
      tr.appendChild(th);
      var tdTotal = cell(CH.fmtWon(row.totalCost));
      tdTotal.className = 'num';
      tr.appendChild(tdTotal);
      var tdMonth = cell(sensMonthsText(row.breakEvenMonths));
      tdMonth.className = 'num';
      tr.appendChild(tdMonth);
      var tdNet = cell((row.horizonNetSaving >= 0 ? '+' : '−') + CH.fmt(Math.abs(row.horizonNetSaving)) + '원');
      tdNet.className = 'num';
      tr.appendChild(tdNet);
      refiSensTbody.appendChild(tr);
    });
  }

  function addRefiRow(tbody, label, c, n, diff, isPct) {
    var tr = document.createElement('tr');
    tr.appendChild(cell(label, 'th'));
    var tdC = cell(isPct ? c + '%' : CH.fmt(c)); tdC.className = 'num';
    var tdN = cell(isPct ? n + '%' : CH.fmt(n)); tdN.className = 'num';
    var tdD = cell(isPct ? ((diff > 0 ? '+' : diff < 0 ? '−' : '') + Math.abs(diff).toFixed(2) + '%p') : ((diff > 0 ? '+' : diff < 0 ? '−' : '') + CH.fmt(Math.abs(diff))));
    tdD.className = 'num';
    tr.appendChild(tdC); tr.appendChild(tdN); tr.appendChild(tdD);
    tbody.appendChild(tr);
  }

  function addRefiCostRow(label, value, basis, highlight) {
    var tr = document.createElement('tr');
    if (highlight) tr.className = 'highlight';
    tr.appendChild(basisTh(label, basis));
    var td = cell(value); td.className = 'num';
    tr.appendChild(td);
    refiCost.appendChild(tr);
  }

  function renderRefi(res, sens) {
    lastRefi = res;
    refiError.hidden = true;
    refiBody.hidden = false;

    var missingOther = !(res.otherCosts > 0);
    if (refiWarning) refiWarning.hidden = !missingOther;

    var ok = res.worthwhile && res.breakEvenMonths !== null;
    refiHero.className = 'result-hero' + (ok ? '' : ' warn');
    document.getElementById('rf-hero-label').textContent = '손익분기 (대환 후 초기 비용 회수 시점) · ' + res.methodLabel;
    var be = document.getElementById('rf-breakeven');
    if (res.breakEvenMonths === null) be.innerHTML = '회수 불가<small> (남은 기간 내)</small>';
    else if (res.breakEvenMonths === 0) be.innerHTML = '즉시 회수<small> (초기 비용 0원)</small>';
    else be.innerHTML = res.breakEvenMonths + '<small>개월</small>';

    renderRefiConclusion(res, missingOther);

    document.getElementById('rf-monthly-int').textContent = (res.monthlyInterestSaving >= 0 ? '+' : '−') + CH.fmt(Math.abs(res.monthlyInterestSaving)) + '원';
    document.getElementById('rf-initial-cost').textContent = CH.fmtWon(res.initialCost);
    document.getElementById('rf-net-saving').textContent = (res.netSaving >= 0 ? '+' : '−') + CH.fmt(Math.abs(res.netSaving)) + '원';

    document.getElementById('rf-cur-payment').textContent = CH.fmtWon(res.current.firstPayment);
    document.getElementById('rf-new-payment').textContent = CH.fmtWon(res.newLoan.firstPayment);
    document.getElementById('rf-total-int-saving').textContent = (res.totalInterestSaving >= 0 ? '' : '−') + CH.fmt(Math.abs(res.totalInterestSaving)) + '원';
    document.getElementById('rf-fee').textContent = CH.fmtWon(res.prepaymentFee);

    // 현재 vs 새 대출 비교 (차이 = 현재 − 새 대출 = 절감액)
    refiCompare.textContent = '';
    addRefiRow(refiCompare, '연 금리', res.currentRatePct, res.newRatePct, res.currentRatePct - res.newRatePct, true);
    addRefiRow(refiCompare, '첫 달 상환액', res.current.firstPayment, res.newLoan.firstPayment, res.current.firstPayment - res.newLoan.firstPayment, false);
    addRefiRow(refiCompare, '첫 달 이자', res.current.firstInterest, res.newLoan.firstInterest, res.monthlyInterestSaving, false);
    addRefiRow(refiCompare, '총 이자', res.current.totalInterest, res.newLoan.totalInterest, res.totalInterestSaving, false);
    addRefiRow(refiCompare, '총 상환액', res.current.totalPayment, res.newLoan.totalPayment, res.totalPaymentSaving, false);

    // 비용·절감 요약
    refiCost.textContent = '';
    addRefiCostRow('중도상환수수료', CH.fmtWon(res.prepaymentFee), '입력값 (대환 시 기존 대출 상환 비용)');
    addRefiCostRow('기타 대환 비용', CH.fmtWon(res.otherCosts), '인지세·근저당 설정/말소·보증료 등 입력값 (미입력 시 0원)');
    addRefiCostRow('초기 비용 합계', CH.fmtWon(res.initialCost), '중도상환수수료 + 기타 비용', true);
    addRefiCostRow('월 절감액 (첫 달)', (res.monthlyPaymentSaving >= 0 ? '+' : '−') + CH.fmt(Math.abs(res.monthlyPaymentSaving)) + '원', '현재 월 상환금 − 새 월 상환금');
    addRefiCostRow('월 이자 절감 (첫 달)', (res.monthlyInterestSaving >= 0 ? '+' : '−') + CH.fmt(Math.abs(res.monthlyInterestSaving)) + '원', '첫 달 이자 차이');
    addRefiCostRow('손익분기', monthsText(res.breakEvenMonths), '초기 비용을 누적 절감액으로 회수하는 시점');
    addRefiCostRow('총 이자 절감액', (res.totalInterestSaving >= 0 ? '' : '−') + CH.fmt(Math.abs(res.totalInterestSaving)) + '원', '남은 기간 전체 이자 차이');
    addRefiCostRow('초기 비용 차감 후 순 절감액', (res.netSaving >= 0 ? '+' : '−') + CH.fmt(Math.abs(res.netSaving)) + '원', '총 상환액 절감 − 초기 비용', true);

    renderRefiSensitivity(sens);

    // 메모
    refiNotes.textContent = '';
    var notes = [
      '같은 대출 잔액·같은 남은 기간·같은 상환방식(' + res.methodLabel + ')으로 금리만 바꿨다고 가정했습니다.',
      '새 대출 금리는 만기까지 그대로 유지된다고 가정했습니다(변동금리는 가정 정보로만 확인).',
      '손익분기 개월 = 초기 비용을 월별 절감액 누적으로 처음 회수하는 시점입니다. 초기 비용이 0원이면 즉시 회수로 표시합니다.',
      '중도상환수수료·기타 비용은 입력값이며, 실제 비용은 약정서·금융회사 공시에 따릅니다. 대출 실행일부터 3년이 지나면 중도상환수수료는 0원입니다.',
      '민감도 표의 순절감액 = 3년(남은 기간이 36개월보다 짧으면 남은 기간) 누적 상환액 절감 − 총 전환 비용입니다.',
      '대환 과정의 신용조회·서류 비용과 기존 대출의 약정 조건 변동은 반영하지 않았습니다.'
    ];
    if (res.otherCosts <= 0) {
      notes.unshift('인지세·근저당 설정/말소·보증료 등 부대비용이 0원(미입력) 기준입니다. 부대비용을 반영하면 실제 손익분기(회수 시점)는 더 늦어질 수 있습니다. 아래 민감도 표를 참고하세요.');
    }
    if (res.rateNotLower) {
      notes.unshift('새 대출 금리가 현재 금리와 같거나 높아 이자 절감 효과가 없습니다. 금리 조건을 다시 확인해 주세요.');
    } else if (res.breakEvenMonths === null) {
      notes.unshift('남은 대출기간 안에 초기 비용을 회수하지 못합니다(월 절감액이 작거나 남은 기간이 짧음).');
    }
    notes.forEach(function (n) {
      var li = document.createElement('li');
      li.textContent = n;
      refiNotes.appendChild(li);
    });
  }

  function renderRefiConclusion(res, missingOther) {
    if (!refiConclusion) return;
    refiConclusion.textContent = '';
    var pct = refiSavingPct(res);
    var absPct = Math.abs(pct).toFixed(1);
    var savingPart;
    if (res.monthlyPaymentSaving > 0) savingPart = '월 상환액 ' + CH.fmtWon(res.monthlyPaymentSaving) + ' 절감(' + absPct + '%)';
    else if (res.monthlyPaymentSaving < 0) savingPart = '월 상환액 ' + CH.fmtWon(-res.monthlyPaymentSaving) + ' 증가(' + absPct + '%)';
    else savingPart = '월 상환액 변동 없음(0.0%)';

    var bePart;
    if (res.breakEvenMonths === null) bePart = '남은 기간 내 회수 불가';
    else if (res.breakEvenMonths === 0) bePart = '즉시 회수';
    else bePart = res.breakEvenMonths + '개월에 회수';

    var parts = [savingPart, bePart];
    if (missingOther) parts.push('미확인 비용 제외');
    parts.forEach(function (t, idx) {
      if (idx > 0) refiConclusion.appendChild(document.createTextNode(' · '));
      var s = document.createElement('span');
      s.textContent = t;
      if (missingOther && idx === parts.length - 1) s.className = 'refi-cond';
      refiConclusion.appendChild(s);
    });
  }

  function runRefi(showValidation, focusFirst) {
    saveRefiInputs();
    var input = readRefi();
    var res = LC.computeRefinance(input);
    if (!res.ok) {
      if (showValidation) {
        lastRefi = null;
        refiBody.hidden = true;
        refiError.hidden = false;
        refiError.textContent = '입력값을 확인해 주세요: ' + res.errors.map(function (e) { return e.message; }).join(' ');
        CH.showErrors(res.errors, focusFirst);
      } else { refiBody.hidden = true; refiError.hidden = true; }
      return;
    }
    CH.clearErrors(refiForm);
    renderRefi(res, LC.computeRefiSensitivity(input));
  }

  function refiShareConditionLine(r) {
    return '조건: 미확인 비용 제외(인지세·근저당 설정/말소·보증료 등 부대비용 미반영 — 실제 회수 시점은 더 늦어질 수 있음)';
  }

  /**
   * 대환 결과 요약 텍스트
   * - 기본값(금액 포함 공유 OFF): 회수 기간·월 부담 절감률·미확인 비용 조건만 포함 (잔액·금리·금액 미포함)
   * - '금액 포함 공유'를 사용자가 켰을 때만 실제 금액·잔액·금리를 함께 포함
   */
  function buildRefiText() {
    var r = lastRefi;
    if (!r) return null;
    var includeAmounts = !!(includeAmountsChk && includeAmountsChk.checked);
    var pct = refiSavingPct(r);
    var pctAbs = Math.abs(pct).toFixed(1);
    var pctLine = r.monthlyPaymentSaving < 0 ? '-' + pctAbs + '% (월 부담 증가)' : pctAbs + '%';

    var lines = [];
    lines.push('[대환 손익분기 계산 결과]');
    lines.push('· 회수 시점: ' + monthsText(r.breakEvenMonths));
    lines.push('· 월 부담 절감률: ' + pctLine);
    if (r.otherCosts <= 0) {
      lines.push('· ' + refiShareConditionLine(r));
    }

    if (includeAmounts) {
      lines.push('');
      lines.push('— 금액 포함 상세 —');
      lines.push('남은 잔액 ' + CH.fmtWon(r.balance) + ' · 현재 ' + r.currentRatePct + '% → 새 ' + r.newRatePct + '% · 남은 ' + r.remainingMonths + '개월 · ' + r.methodLabel);
      lines.push('· 월 상환액 차이(첫 달) ' + (r.monthlyPaymentSaving >= 0 ? '+' : '-') + CH.fmtWon(Math.abs(r.monthlyPaymentSaving))
        + ' (' + CH.fmt(r.current.firstPayment) + '원 → ' + CH.fmt(r.newLoan.firstPayment) + '원)');
      lines.push('· 초기 비용 ' + CH.fmtWon(r.initialCost) + ' (중도상환수수료 ' + CH.fmtWon(r.prepaymentFee) + ' + 기타 ' + CH.fmtWon(r.otherCosts) + ')');
      lines.push('· 월 이자 절감(첫 달) ' + CH.fmtWon(r.monthlyInterestSaving) + ' · 총 이자 절감 ' + CH.fmtWon(r.totalInterestSaving));
      lines.push('· 순 절감액 ' + (r.netSaving >= 0 ? '+' : '-') + CH.fmtWon(Math.abs(r.netSaving)));
    } else {
      lines.push('');
      lines.push('※ 이 요약은 회수 기간·절감률·조건만 담았습니다. (금액 포함 공유를 켜면 상세가 함께 포함됩니다)');
    }
    lines.push('');
    lines.push('※ 참고용 계산 결과 (기준 확인일 2026-12-25)');
    return lines.join('\n');
  }

  var refiDebounced = CH.debounce(function () { runRefi(true, false); }, 220);
  refiForm.addEventListener('input', function () { refiDebounced(); });
  refiForm.addEventListener('change', function () { runRefi(true, false); });
  refiForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    runRefi(true, true);
    if (lastRefi) document.getElementById('refi-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  CH.$$('[data-balance]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      rBalance.value = CH.fmt(Number(chip.getAttribute('data-balance')));
      runRefi(true, false);
    });
  });
  CH.$$('[data-rate-cut]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var cur = CH.parseNumber(rCurRate.value);
      if (!isFinite(cur)) { CH.toast('먼저 현재 대출 금리를 입력해 주세요.', 'warn'); return; }
      var cut = Number(chip.getAttribute('data-rate-cut'));
      rNewRate.value = String(Math.max(0, Math.round((cur - cut) * 100) / 100));
      runRefi(true, false);
    });
  });
  CH.$$('[data-remmonths]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      rMonths.value = chip.getAttribute('data-remmonths');
      runRefi(true, false);
    });
  });
  CH.$$('[data-goto-prepay]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var tab = document.getElementById('tab-prepay');
      if (tab) tab.click();
      window.scrollTo({ top: document.getElementById('calc-tabs').offsetTop - 8, behavior: 'smooth' });
    });
  });
  CH.formatInputOnBlur(rBalance);
  CH.formatInputOnBlur(rFee);
  CH.formatInputOnBlur(rOther);
  CH.formatInputOnBlur(rMonths);

  CH.bindCopyButton(document.getElementById('btn-refi-copy'), buildRefiText);
  CH.bindShareButton(document.getElementById('btn-refi-share'), function () { return '대환 손익분기 계산 결과'; }, buildRefiText);

  // 은행 확인 체크리스트 — 체크 상태는 이 브라우저(localStorage)에만 임시 저장
  function saveChecklistState() {
    if (!refiChecklist) return;
    var map = {};
    CH.$$('input[data-bank-check]', refiChecklist).forEach(function (cb) {
      if (cb.checked) map[cb.getAttribute('data-bank-check')] = true;
    });
    lsSet(LS_KEYS.checklist, JSON.stringify(map));
  }
  function restoreChecklistState() {
    if (!refiChecklist) return;
    var map = lsGetJson(LS_KEYS.checklist) || {};
    CH.$$('input[data-bank-check]', refiChecklist).forEach(function (cb) {
      cb.checked = !!map[cb.getAttribute('data-bank-check')];
    });
  }
  if (refiChecklist) {
    refiChecklist.addEventListener('change', function (ev) {
      if (ev.target && ev.target.matches && ev.target.matches('input[data-bank-check]')) saveChecklistState();
    });
    restoreChecklistState();
  }

  // 입력값 초기화 (저장값 삭제 + 기본값 복원)
  if (refiResetBtn) {
    refiResetBtn.addEventListener('click', function () {
      applyRefiValues(REFI_DEFAULTS);
      CH.clearErrors(refiForm);
      runRefi(false, false);
      lsDel(LS_KEYS.refi);
      CH.toast('이 기기에 저장된 대환 입력값을 초기화했습니다.', 'ok');
    });
  }

  // 조건 바꿔 다시 계산 → 입력 영역으로 부드럽게 이동
  if (refiEditBtn) {
    refiEditBtn.addEventListener('click', function () {
      var inputCard = document.getElementById('refi-input-card');
      if (inputCard) inputCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (rBalance && rBalance.focus) {
        try { rBalance.focus({ preventScroll: true }); } catch (e) { rBalance.focus(); }
      }
    });
  }

  // 직전 입력값 복원 (이 기기의 localStorage에 저장된 값만)
  if (restoreRefiInputs()) {
    runRefi(false, false);
  }

  // ═══════════════════════════════════════════════════════════
  // 4) #refi 딥링크 — 대환 손익분기 탭 자동 활성화 + 부드러운 스크롤
  // ═══════════════════════════════════════════════════════════
  function activateRefiFromHash(smooth) {
    if (location.hash !== '#refi') return;
    var tab = document.getElementById('tab-refi');
    if (tab && tab.getAttribute('aria-selected') !== 'true') tab.click();
    var panel = document.getElementById('panel-refi');
    if (panel) {
      window.requestAnimationFrame(function () {
        panel.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
      });
    }
  }
  window.addEventListener('hashchange', function () { activateRefiFromHash(true); });
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href$="#refi"]') : null;
    if (!a) return;
    var href = a.getAttribute('href');
    if (href === '#refi') {
      ev.preventDefault();
      if (location.hash === '#refi') activateRefiFromHash(true);
      else location.hash = 'refi';
    }
  });
  activateRefiFromHash(true);
})();
