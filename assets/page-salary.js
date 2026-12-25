/*!
 * salary.html 렌더링 스크립트
 */
(function () {
  'use strict';
  var CH = window.CalcHub;
  var SC = window.SalaryCalc;

  var form = document.getElementById('salary-form');
  var resultBody = document.getElementById('result-body');
  var resultError = document.getElementById('result-error');
  var tbody = document.getElementById('salary-tbody');
  var notesEl = document.getElementById('salary-notes');

  var selFamily = document.getElementById('f-familyCount');
  var selChild = document.getElementById('f-childCount');
  var amountInput = document.getElementById('f-amount');
  var nonTaxInput = document.getElementById('f-nonTaxable');
  var labelAmount = document.getElementById('l-amount');
  var hintAmount = document.getElementById('h-amount');
  var chipsAnnual = document.getElementById('chips-annual');
  var chipsMonthly = document.getElementById('chips-monthly');

  var lastResult = null;

  // ── 셀렉트 옵션 채우기 ────────────────────────────────────
  (function fillSelects() {
    var i;
    for (i = 1; i <= 11; i++) {
      var opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = i === 1 ? '1명 (본인만)' : i + '명';
      selFamily.appendChild(opt);
    }
    for (i = 0; i <= 5; i++) {
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = i + '명';
      selChild.appendChild(o);
    }
    selFamily.value = '1';
    selChild.value = '0';
  })();

  // ── 입력 읽기 ─────────────────────────────────────────────
  function readInputs() {
    var payTypeEl = form.querySelector('input[name="payType"]:checked');
    return {
      year: Number(document.getElementById('f-year').value),
      payType: payTypeEl ? payTypeEl.value : 'annual',
      amount: CH.parseNumber(amountInput.value),
      nonTaxable: CH.parseNumber(nonTaxInput.value),
      familyCount: Number(selFamily.value),
      childCount: Number(selChild.value),
      withholdingRate: Number(document.getElementById('f-withholdingRate').value)
    };
  }

  // ── 결과 렌더링 ───────────────────────────────────────────
  function render(res) {
    lastResult = res;
    resultError.hidden = true;
    resultBody.hidden = false;

    document.getElementById('r-hero-label').textContent = res.rates.label + ' · 월 실수령액 (예상)';
    document.getElementById('r-monthly-net').innerHTML = CH.fmt(res.monthlyNet) + '<small>원</small>';
    document.getElementById('r-annual-net').textContent = CH.fmtWon(res.annualNet);
    document.getElementById('r-total-deduction').textContent = CH.fmtWon(res.totalDeduction);
    document.getElementById('r-eff-rate').textContent = CH.fmtPct(res.effectiveDeductionRate, 2);

    document.getElementById('r-monthly-gross').textContent = CH.fmtWon(res.monthlyGross);
    document.getElementById('r-monthly-taxable').textContent = CH.fmtWon(res.monthlyTaxable);
    document.getElementById('r-nontaxable').textContent = CH.fmtWon(res.monthlyNonTaxable);
    document.getElementById('r-annual-deduction').textContent = CH.fmtWon(res.totalDeductionAnnual);

    // 항목별 내역 표
    tbody.textContent = '';
    addRow('세전 월급여', '비과세 포함 급여' + (res.payType === 'annual' ? ' (연봉 ÷ 12)' : ''), res.monthlyGross, res.monthlyGross * 12);
    res.items.forEach(function (it) {
      addRow(it.label, it.basis, it.monthly, it.monthly * 12);
    });
    addRow('공제 합계', '4대보험 + 근로소득세 + 지방소득세', res.totalDeduction, res.totalDeductionAnnual, 'total-row');
    addRow('월 실수령액', '세전 월급여 − 공제 합계', res.monthlyNet, res.annualNet, 'highlight');

    // 메모
    notesEl.textContent = '';
    res.notes.forEach(function (n) {
      var li = document.createElement('li');
      li.textContent = n;
      notesEl.appendChild(li);
    });
    var detail = document.createElement('li');
    detail.textContent = '간이세액표 조회 구간: ' + res.taxDetail.tableBand +
      ' · 표 세액 ' + CH.fmtWon(res.taxDetail.tableTax) +
      (res.taxDetail.childCredit ? ' − 자녀세액공제 ' + CH.fmtWon(res.taxDetail.childCredit) : '') +
      ' · 원천징수 비율 ' + Math.round(res.taxDetail.withholdingRate * 100) + '%';
    notesEl.appendChild(detail);

    syncCompareFromMain(res);
  }

  function addRow(label, basis, monthly, annual, className) {
    var tr = document.createElement('tr');
    if (className) tr.className = className;
    var th = document.createElement('th');
    th.setAttribute('scope', 'row');
    th.appendChild(document.createTextNode(label));
    var small = document.createElement('span');
    small.className = 'basis';
    small.style.display = 'block';
    small.textContent = basis;
    th.appendChild(small);
    var td1 = document.createElement('td');
    td1.className = 'num';
    td1.textContent = CH.fmtWon(monthly);
    var td2 = document.createElement('td');
    td2.className = 'num';
    td2.textContent = CH.fmtWon(annual);
    tr.appendChild(th); tr.appendChild(td1); tr.appendChild(td2);
    tbody.appendChild(tr);
  }

  function showErrors(errors, focusFirst) {
    lastResult = null;
    resultBody.hidden = true;
    resultError.hidden = false;
    resultError.textContent = '입력값을 확인해 주세요: ' + errors.map(function (e) { return e.message; }).join(' ');
    CH.showErrors(errors, focusFirst);
    syncCompareFromMain(null);
    hideCompareMessage('위에서 급여 입력을 확인하면 현재 연봉이 채워지고 비교를 시작할 수 있습니다.');
  }

  function clearResult() {
    lastResult = null;
    resultBody.hidden = true;
    resultError.hidden = true;
    CH.clearErrors(form);
    syncCompareFromMain(null);
  }

  // ── 실행 ──────────────────────────────────────────────────
  function run(showValidation, focusFirst) {
    var res = SC.computeSalary(readInputs());
    if (!res.ok) {
      if (showValidation) showErrors(res.errors, focusFirst);
      else {
        lastResult = null;
        resultBody.hidden = true;
        resultError.hidden = true;
        syncCompareFromMain(null);
        hideCompareMessage('위에서 급여를 입력하면 현재 연봉이 채워지고 비교를 시작할 수 있습니다.');
      }
      return;
    }
    CH.clearErrors(form);
    render(res);
  }

  var runDebounced = CH.debounce(function () { run(true, false); }, 220);

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    run(true, true);
    if (lastResult) {
      document.getElementById('result-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  form.addEventListener('input', function (ev) {
    if (ev.target && ev.target.type === 'radio') return;
    runDebounced();
  });
  form.addEventListener('change', function (ev) {
    if (ev.target && ev.target.type === 'radio') handlePayType();
    if (ev.target && ev.target.id === 'f-familyCount') {
      // 자녀 수 상한 = 가족 수 - 1
      var maxChild = Math.max(0, Number(selFamily.value) - 1);
      if (Number(selChild.value) > maxChild) selChild.value = String(maxChild);
    }
    run(true, false);
  });

  // ── 입력 방식(연봉/월급) 전환 ─────────────────────────────
  function currentPayType() {
    var el = form.querySelector('input[name="payType"]:checked');
    return el ? el.value : 'annual';
  }
  function handlePayType() {
    var monthly = currentPayType() === 'monthly';
    labelAmount.textContent = monthly ? '세전 월급' : '세전 연봉';
    hintAmount.textContent = monthly
      ? '월급을 입력하면 그 금액을 매월 급여로 계산합니다.'
      : '연봉을 입력하면 12개월로 나눠 월 기준으로 계산합니다.';
    amountInput.placeholder = monthly ? '예: 4,000,000' : '예: 50,000,000';
    chipsAnnual.hidden = monthly;
    chipsMonthly.hidden = !monthly;
  }

  // ── 빠른 입력 칩 ──────────────────────────────────────────
  CH.$$('#chips-annual .chip, #chips-monthly .chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      amountInput.value = CH.fmt(Number(chip.getAttribute('data-amount')));
      CH.clearErrors(form);
      run(true);
    });
  });

  CH.$$('[data-nontax]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      CH.$$('[data-nontax]').forEach(function (c) { c.classList.remove('is-active'); });
      chip.classList.add('is-active');
      nonTaxInput.value = CH.fmt(Number(chip.getAttribute('data-nontax')));
      run(true);
    });
  });
  nonTaxInput.addEventListener('input', function () {
    CH.$$('[data-nontax]').forEach(function (c) { c.classList.remove('is-active'); });
  });

  // 금액 입력 blur 시 콤마 서식
  CH.formatInputOnBlur(amountInput);
  CH.formatInputOnBlur(nonTaxInput);

  // ── 복사/공유 ─────────────────────────────────────────────
  function buildSummaryText() {
    var r = lastResult;
    if (!r) return null;
    var lines = [];
    lines.push('[연봉·월급 실수령액 계산기 · ' + r.rates.label + ']');
    lines.push('세전 ' + (r.payType === 'annual' ? '연봉 ' + CH.fmtWon(r.amount) + ' (월 ' + CH.fmtWon(r.monthlyGross) + ')' : '월급 ' + CH.fmtWon(r.monthlyGross)));
    lines.push('월 비과세 ' + CH.fmtWon(r.monthlyNonTaxable) + ' · 공제대상 가족 ' + r.taxDetail.familyCount + '명 · 8~20세 자녀 ' + r.taxDetail.childCount + '명 · 원천징수 ' + Math.round(r.taxDetail.withholdingRate * 100) + '%');
    lines.push('');
    r.items.forEach(function (it) {
      lines.push('· ' + it.label + ' ' + CH.fmtWon(it.monthly));
    });
    lines.push('· 공제 합계 ' + CH.fmtWon(r.totalDeduction));
    lines.push('· 월 실수령액 ' + CH.fmtWon(r.monthlyNet) + ' / 연 실수령액 ' + CH.fmtWon(r.annualNet));
    lines.push('');
    lines.push('※ 참고용 계산 결과 (기준 확인일 2026-12-25)');
    return lines.join('\n');
  }

  CH.bindCopyButton(document.getElementById('btn-copy'), buildSummaryText);
  CH.bindShareButton(document.getElementById('btn-share'), function () { return '연봉·월급 실수령액 계산 결과'; }, buildSummaryText);

  // ═══════════════════════════════════════════════════════════
  // 연봉 비교 (현재 vs 목표)
  // ═══════════════════════════════════════════════════════════
  var cmpForm = document.getElementById('compare-form');
  var cmpCur = document.getElementById('f-curAnnual');
  var cmpTarget = document.getElementById('f-targetAnnual');
  var cmpTargetNT = document.getElementById('f-targetNonTaxable');
  var cmpBody = document.getElementById('compare-body');
  var cmpHint = document.getElementById('compare-hint');
  var cmpError = document.getElementById('compare-error');
  var cmpTbody = document.getElementById('cmp-tbody');
  var cmpNT = document.getElementById('cmp-nontax');
  var cmpNotes = document.getElementById('cmp-notes');
  var lastCompare = null;
  var compareHasTarget = false;

  function commonOptions() {
    return {
      year: Number(document.getElementById('f-year').value),
      familyCount: Number(selFamily.value),
      childCount: Number(selChild.value),
      withholdingRate: Number(document.getElementById('f-withholdingRate').value)
    };
  }

  function annualFromMain(res) {
    return res.payType === 'annual' ? res.amount : res.monthlyGross * 12;
  }

  function syncCompareFromMain(res) {
    if (!res) { cmpCur.value = ''; return; }
    cmpCur.value = CH.fmt(annualFromMain(res));
    if (compareHasTarget) runCompare(false, false);
  }

  function plusSign(n) { return (n > 0 ? '+' : n < 0 ? '−' : '') + CH.fmt(Math.abs(n)); }
  function plusWon(n) { return (n > 0 ? '+' : n < 0 ? '−' : '') + CH.fmt(Math.abs(n)) + '원'; }

  function addCmpRow(label, cur, tgt, diff, isPct, highlight) {
    var tr = document.createElement('tr');
    if (highlight) tr.className = 'highlight';
    var th = document.createElement('th');
    th.setAttribute('scope', 'row');
    th.textContent = label;
    tr.appendChild(th);
    var tdC = cell(isPct ? CH.fmtPct(cur, 2) : (cur < 0 ? '−' + CH.fmt(Math.abs(cur)) : CH.fmt(cur)));
    tdC.className = 'num';
    var tdT = cell(isPct ? CH.fmtPct(tgt, 2) : (tgt < 0 ? '−' + CH.fmt(Math.abs(tgt)) : CH.fmt(tgt)));
    tdT.className = 'num';
    var tdD;
    if (isPct) {
      tdD = cell((diff > 0 ? '+' : diff < 0 ? '−' : '') + (Math.abs(diff * 100)).toFixed(2) + '%p');
    } else {
      tdD = cell((diff > 0 ? '+' : diff < 0 ? '−' : '') + CH.fmt(Math.abs(diff)));
    }
    tdD.className = 'num';
    tr.appendChild(tdC); tr.appendChild(tdT); tr.appendChild(tdD);
    cmpTbody.appendChild(tr);
  }
  function cell(text) { var el = document.createElement('td'); el.textContent = text; return el; }

  function readCompareInputs() {
    var opt = commonOptions();
    var mainNonTax = CH.parseNumber(nonTaxInput.value);
    if (!isFinite(mainNonTax)) mainNonTax = 0;
    var targetNT = CH.parseNumber(cmpTargetNT.value);
    if (!isFinite(targetNT)) targetNT = 0;
    var curAnnual = CH.parseNumber(cmpCur.value);
    return {
      base: {
        year: opt.year, payType: 'annual', amount: curAnnual, nonTaxable: mainNonTax,
        familyCount: opt.familyCount, childCount: opt.childCount, withholdingRate: opt.withholdingRate
      },
      target: {
        year: opt.year, payType: 'annual', amount: CH.parseNumber(cmpTarget.value), nonTaxable: targetNT,
        familyCount: opt.familyCount, childCount: opt.childCount, withholdingRate: opt.withholdingRate
      },
      mainNonTax: mainNonTax,
      targetNT: targetNT
    };
  }

  function showCompareErrors(errors, focusFirst) {
    lastCompare = null;
    cmpBody.hidden = true;
    cmpError.hidden = false;
    cmpError.textContent = '입력값을 확인해 주세요: ' + errors.map(function (e) { return e.message; }).join(' ');
    CH.showErrors(errors, focusFirst);
  }

  function hideCompareMessage(msg) {
    lastCompare = null;
    cmpBody.hidden = true;
    cmpError.hidden = true;
    cmpHint.hidden = false;
    cmpHint.textContent = msg;
  }

  function runCompare(showValidation, focusFirst) {
    if (!lastResult) {
      hideCompareMessage('위에서 급여를 입력하면 현재 연봉이 채워지고 비교를 시작할 수 있습니다.');
      return;
    }
    cmpCur.value = CH.fmt(annualFromMain(lastResult));
    var inp = readCompareInputs();
    if (cmpTarget.value.trim() === '') {
      hideCompareMessage('목표 연봉을 입력하거나 +5%·+10% 등의 버튼을 눌러 주세요. (현재 연봉 ' + cmpCur.value + '원)');
      return;
    }
    compareHasTarget = true;
    var res = SC.compareSalary(inp.base, inp.target);
    if (!res.ok) {
      if (showValidation) {
        var mapped = res.errors.map(function (e) {
          var f = e.field === 'amount' ? 'targetAnnual' : (e.field === 'nonTaxable' ? 'targetNonTaxable' : e.field);
          return { field: f, message: e.message };
        });
        showCompareErrors(mapped, focusFirst);
      }
      else { lastCompare = null; cmpBody.hidden = true; cmpError.hidden = true; }
      return;
    }
    CH.clearErrors(cmpForm);

    // 비과세 시나리오 (목표 연봉에서 비과세가 현재 값과 다를 때)
    var ntRes = null;
    if (inp.targetNT !== inp.mainNonTax) {
      var targetWithMainNT = {};
      for (var k in inp.target) targetWithMainNT[k] = inp.target[k];
      targetWithMainNT.nonTaxable = inp.mainNonTax;
      ntRes = SC.nonTaxableScenario(targetWithMainNT, inp.targetNT);
    }

    lastCompare = { res: res, nonTax: ntRes, mainNonTax: inp.mainNonTax, targetNT: inp.targetNT };
    cmpError.hidden = true;
    cmpBody.hidden = false;
    cmpHint.hidden = true;

    var d = res.delta;
    document.getElementById('cmp-hero-label').textContent = '세후 월 실수령 증가액 (' + res.base.rates.label + ')'; 
    document.getElementById('cmp-diff-monthly').innerHTML = plusSign(d.monthlyNet) + '<small>원</small>';
    document.getElementById('cmp-diff-annual').textContent = plusWon(d.annualNet);
    document.getElementById('cmp-retention').textContent = (d.netRetentionRate === null) ? '-' : CH.fmtPct(d.netRetentionRate, 1);

    cmpTbody.textContent = '';
    addCmpRow('세전 연봉', res.base.amount, res.target.amount, res.target.amount - res.base.amount, false, false);
    addCmpRow('세전 월급여', res.base.monthlyGross, res.target.monthlyGross, d.monthlyGross, false, false);
    addCmpRow('월 실수령액', res.base.monthlyNet, res.target.monthlyNet, d.monthlyNet, false, true);
    addCmpRow('연 실수령액', res.base.annualNet, res.target.annualNet, d.annualNet, false, true);
    addCmpRow('월 4대보험 합계', d.baseInsurance, d.targetInsurance, d.insurance, false, false);
    addCmpRow('월 세금 (소득세+지방소득세)', d.baseTax, d.targetTax, d.tax, false, false);
    addCmpRow('월 공제 합계', res.base.totalDeduction, res.target.totalDeduction, d.totalDeduction, false, false);
    addCmpRow('실효 공제율', res.base.effectiveDeductionRate, res.target.effectiveDeductionRate,
      res.target.effectiveDeductionRate - res.base.effectiveDeductionRate, true, false);

    if (inp.targetNT === inp.mainNonTax) {
      cmpNT.innerHTML = '<strong>비과세액은 현재와 동일하게</strong> 월 ' + CH.fmtWon(inp.targetNT) + '을 적용했습니다. ' +
        '식대(월 20만)·자가운전보조금(월 20만)·6세 이하 자녀 보육수당(자녀 1명당 월 20만) 등 비과세 한도를 늘리면 세후 실수령액이 더 늘어납니다.';
    } else if (ntRes && ntRes.ok) {
      cmpNT.innerHTML = '<strong>비과세 한도 변경 효과</strong>: 목표 연봉에서 월 비과세액을 ' + CH.fmtWon(inp.mainNonTax) +
        ' → ' + CH.fmtWon(inp.targetNT) + '으로 바꾸면 월 실수령 ' + plusWon(ntRes.deltaMonthlyNet) +
        ' (연 ' + plusWon(ntRes.deltaAnnualNet) + ') 변합니다.';
    } else {
      cmpNT.textContent = '';
    }

    cmpNotes.textContent = '';
    var notes = [
      '현재·목표 연봉 모두 위에서 선택한 적용 기준(' + res.base.rates.label + '), 공제대상 가족 ' + res.base.taxDetail.familyCount +
        '명, 8~20세 자녀 ' + res.base.taxDetail.childCount + '명, 원천징수 ' + Math.round(res.base.taxDetail.withholdingRate * 100) + '%를 동일하게 적용했습니다.',
      '차이 = 목표 − 현재. 세전 인상 대비 세후 체감률 = 세후 월 증가액 ÷ 세전 월 증가액입니다.',
      '연봉 인상분에 대한 실제 부담은 다음 해 연말정산과 건강보험료 정산에서 달라질 수 있습니다.',
      '상여·성과급은 매월 급여와 별도로 원천세가 계산되므로 이 비교에 포함되지 않았습니다.'
    ];
    notes.forEach(function (n) { var li = document.createElement('li'); li.textContent = n; cmpNotes.appendChild(li); });
  }

  function buildCompareText() {
    if (!lastCompare) return null;
    var r = lastCompare.res, d = r.delta;
    var lines = [];
    lines.push('[연봉 비교 · 현재 vs 목표 · ' + r.base.rates.label + ']');
    lines.push('현재 연봉 ' + CH.fmtWon(r.base.amount) + ' → 목표 연봉 ' + CH.fmtWon(r.target.amount));
    lines.push('· 월 실수령 ' + CH.fmtWon(r.base.monthlyNet) + ' → ' + CH.fmtWon(r.target.monthlyNet) + ' (' + plusWon(d.monthlyNet) + ')');
    lines.push('· 연 실수령 ' + CH.fmtWon(r.base.annualNet) + ' → ' + CH.fmtWon(r.target.annualNet) + ' (' + plusWon(d.annualNet) + ')');
    lines.push('· 월 4대보험 ' + plusWon(d.insurance) + ' · 월 세금 ' + plusWon(d.tax) + ' · 세전 인상 대비 세후 체감률 ' +
      (d.netRetentionRate === null ? '-' : CH.fmtPct(d.netRetentionRate, 1)));
    if (lastCompare.nonTax && lastCompare.nonTax.ok) {
      lines.push('· 비과세 ' + CH.fmtWon(lastCompare.mainNonTax) + ' → ' + CH.fmtWon(lastCompare.targetNT) + ' 변경 시 월 ' + plusWon(lastCompare.nonTax.deltaMonthlyNet));
    }
    lines.push('');
    lines.push('※ 참고용 계산 결과 (기준 확인일 2026-12-25)');
    return lines.join('\n');
  }

  var cmpDebounced = CH.debounce(function () { runCompare(true, false); }, 220);
  cmpForm.addEventListener('input', function () { cmpDebounced(); });
  cmpForm.addEventListener('change', function () { runCompare(true, false); });
  cmpForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    runCompare(true, true);
    if (lastCompare) document.getElementById('compare-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  CH.$$('[data-target-pct]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var cur = CH.parseNumber(cmpCur.value);
      if (!isFinite(cur)) { CH.toast('먼저 위에서 급여를 입력해 주세요.', 'warn'); return; }
      var pct = Number(chip.getAttribute('data-target-pct'));
      cmpTarget.value = CH.fmt(Math.round(cur * (1 + pct / 100)));
      runCompare(true, false);
    });
  });
  CH.formatInputOnBlur(cmpTarget);
  CH.formatInputOnBlur(cmpTargetNT);

  CH.bindCopyButton(document.getElementById('btn-compare-copy'), buildCompareText);
  CH.bindShareButton(document.getElementById('btn-compare-share'), function () { return '연봉 비교 (현재 vs 목표) 결과'; }, buildCompareText);

  // 초기 상태
  handlePayType();
  hideCompareMessage('위에서 급여를 입력하고 목표 연봉을 넣으면 비교 결과가 표시됩니다.');
})();
