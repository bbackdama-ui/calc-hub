/*!
 * severance.html 렌더링 스크립트 (퇴직금 / 실업급여)
 */
(function () {
  'use strict';
  var CH = window.CalcHub;
  var VC = window.SeveranceCalc;

  CH.initTabs('#calc-tabs');

  function cell(text, tag) {
    var el = document.createElement(tag || 'td');
    el.textContent = text;
    return el;
  }
  function addKvRow(tbody, label, value, basis, highlight) {
    var tr = document.createElement('tr');
    if (highlight) tr.className = 'highlight';
    var th = document.createElement('th');
    th.setAttribute('scope', 'row');
    th.appendChild(document.createTextNode(label));
    if (basis !== undefined && basis !== null && basis !== '') {
      var s = document.createElement('span');
      s.className = 'basis';
      s.style.display = 'block';
      s.textContent = basis;
      th.appendChild(s);
    }
    tr.appendChild(th);
    var td = cell(value);
    td.className = 'num';
    tr.appendChild(td);
    tbody.appendChild(tr);
  }

  // ═══════════════════════════════════════════════════════════
  // 1) 퇴직금
  // ═══════════════════════════════════════════════════════════
  var sevForm = document.getElementById('sev-form');
  var sevBody = document.getElementById('sev-result-body');
  var sevError = document.getElementById('sev-result-error');
  var sevTbody = document.getElementById('sev-tbody');
  var sevNotes = document.getElementById('sev-notes');
  var sevHero = document.getElementById('sr-hero');

  var hireInput = document.getElementById('f-hireDate');
  var leaveInput = document.getElementById('f-leaveDate');
  var salaryInput = document.getElementById('f-monthlySalary');
  var bonusInput = document.getElementById('f-bonus');
  var includeBonus = document.getElementById('f-includeBonus');
  var leavePayInput = document.getElementById('f-annualLeaveAllowance');
  var includeLeave = document.getElementById('f-includeLeave');

  var lastSev = null;

  function readSev() {
    return {
      hireDate: hireInput.value,
      leaveDate: leaveInput.value,
      monthlySalary: CH.parseNumber(salaryInput.value),
      bonus: bonusInput.value.trim() === '' ? 0 : CH.parseNumber(bonusInput.value),
      includeBonus: includeBonus.checked,
      annualLeaveAllowance: leavePayInput.value.trim() === '' ? 0 : CH.parseNumber(leavePayInput.value),
      includeLeave: includeLeave.checked
    };
  }

  function renderSev(res) {
    lastSev = res;
    sevError.hidden = true;
    sevBody.hidden = false;

    if (!res.eligible) {
      sevHero.className = 'result-hero warn';
      document.getElementById('sr-hero-label').textContent = '퇴직금 지급 대상 아님';
      document.getElementById('sr-severance').innerHTML = '0<small>원</small>';
      document.getElementById('sr-tenure').textContent = res.tenureDays + '일';
      document.getElementById('sr-daily').textContent = CH.fmtWon(res.dailyAvg);
      document.getElementById('sr-wages3m').textContent = CH.fmtWon(res.wages3m);
    } else {
      sevHero.className = 'result-hero';
      document.getElementById('sr-hero-label').textContent = '예상 퇴직금 (세전)';
      document.getElementById('sr-severance').innerHTML = CH.fmt(res.severance) + '<small>원</small>';
      document.getElementById('sr-tenure').textContent = CH.fmt(res.tenureDays) + '일';
      document.getElementById('sr-daily').textContent = CH.fmtWon(res.dailyAvg);
      document.getElementById('sr-wages3m').textContent = CH.fmtWon(res.wages3m);
    }

    document.getElementById('sr-tenure-years').textContent = CH.fmtDecimal(res.tenureYears, 2) + '년';
    document.getElementById('sr-days3m').textContent = res.totalDays3m + '일';
    document.getElementById('sr-thirty').textContent = CH.fmtWon(res.thirtyDayAvg);
    var inc = [];
    if (res.includeBonus) inc.push('상여 ' + CH.fmtWon(res.bonusIncluded));
    if (res.includeLeave) inc.push('연차수당 ' + CH.fmtWon(res.leaveIncluded));
    document.getElementById('sr-included').textContent = inc.length ? inc.join(' · ') : '포함 없음';

    sevTbody.textContent = '';
    addKvRow(sevTbody, '입사일', res.hireDate);
    addKvRow(sevTbody, '퇴사일', res.leaveDate);
    addKvRow(sevTbody, '재직일수', CH.fmt(res.tenureDays) + '일', '입사일~퇴사일 포함 (' + CH.fmtDecimal(res.tenureYears, 2) + '년)', false);
    addKvRow(sevTbody, '퇴직 전 3개월 기간', res.period3mStart + ' ~ ' + res.period3mEnd, '총 ' + res.totalDays3m + '일');
    addKvRow(sevTbody, '3개월 임금총액', CH.fmtWon(res.wages3m),
      '월급 3개월분 ' + CH.fmtWon(res.baseWages) +
      (res.includeBonus ? ' + 상여 ' + CH.fmtWon(res.bonusIncluded) : '') +
      (res.includeLeave ? ' + 연차수당 ' + CH.fmtWon(res.leaveIncluded) : ''));
    addKvRow(sevTbody, '1일 평균임금', CH.fmtWon(res.dailyAvg), '3개월 임금총액 ÷ ' + res.totalDays3m + '일');
    addKvRow(sevTbody, '평균임금 × 30일', CH.fmtWon(res.thirtyDayAvg), '1일 평균임금 × 30일');
    addKvRow(sevTbody, '예상 퇴직금', CH.fmtWon(res.severance), res.eligible ? '평균임금×30 × 재직일수(' + res.tenureDays + ') ÷ 365' : res.ineligibleReason, true);

    sevNotes.textContent = '';
    var notes = [];
    if (!res.eligible) notes.push(res.ineligibleReason);
    notes.push('퇴직금은 세전 금액이며, 퇴직소득세·지방소득세는 별도로 공제됩니다.');
    notes.push('실제 평균임금은 퇴직 전 3개월간 지급된 임금 총액(상여·연차수당 포함)을 그 기간의 달력상 총일수로 나누어 계산합니다.');
    notes.push('1주 소정근로시간이 15시간 미만이거나 계속근로기간이 1년 미만이면 법정 퇴직금 지급 대상이 아닙니다.');
    notes.push('퇴직금은 퇴직금 중간정산 요건, IRP 이전 등에 따라 달라질 수 있으므로 실제 지급 전 회사·고용노동부 상담을 확인하세요.');
    notes.forEach(function (n) {
      var li = document.createElement('li');
      li.textContent = n;
      sevNotes.appendChild(li);
    });
  }

  function buildSevText() {
    var r = lastSev;
    if (!r) return null;
    var lines = [];
    lines.push('[퇴직금 계산기]');
    lines.push('입사일 ' + r.hireDate + ' · 퇴사일 ' + r.leaveDate + ' · 재직 ' + r.tenureDays + '일');
    lines.push('3개월 임금총액 ' + CH.fmtWon(r.wages3m) + ' (월급 3개월분 ' + CH.fmtWon(r.baseWages) + (r.includeBonus ? ' + 상여 ' + CH.fmtWon(r.bonusIncluded) : '') + (r.includeLeave ? ' + 연차수당 ' + CH.fmtWon(r.leaveIncluded) : '') + ')');
    lines.push('1일 평균임금 ' + CH.fmtWon(r.dailyAvg) + ' · 평균임금×30 ' + CH.fmtWon(r.thirtyDayAvg));
    lines.push('· 예상 퇴직금 ' + CH.fmtWon(r.severance) + (r.eligible ? '' : ' (' + r.ineligibleReason + ')'));
    lines.push('');
    lines.push('※ 참고용 계산 결과 (기준 확인일 2026-12-25)');
    return lines.join('\n');
  }

  function runSev(showValidation, focusFirst) {
    var res = VC.calcSeverance(readSev());
    if (!res.ok) {
      if (showValidation) {
        lastSev = null;
        sevBody.hidden = true;
        sevError.hidden = false;
        sevError.textContent = '입력값을 확인해 주세요: ' + res.errors.map(function (e) { return e.message; }).join(' ');
        CH.showErrors(res.errors, focusFirst);
      } else { sevBody.hidden = true; sevError.hidden = true; }
      updateTotal();
      return;
    }
    CH.clearErrors(sevForm);
    renderSev(res);
    updateTotal();
  }

  var sevDebounced = CH.debounce(function () { runSev(true, false); }, 220);
  sevForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    runSev(true, true);
    if (lastSev) document.getElementById('sev-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  sevForm.addEventListener('input', function () { sevDebounced(); });
  sevForm.addEventListener('change', function () { runSev(true, false); });

  CH.$$('[data-salary]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      salaryInput.value = CH.fmt(Number(chip.getAttribute('data-salary')));
      runSev(true);
    });
  });
  CH.formatInputOnBlur(salaryInput);
  CH.formatInputOnBlur(bonusInput);
  CH.formatInputOnBlur(leavePayInput);

  CH.bindCopyButton(document.getElementById('btn-sev-copy'), buildSevText);
  CH.bindShareButton(document.getElementById('btn-sev-share'), function () { return '퇴직금 계산 결과'; }, buildSevText);

  // ═══════════════════════════════════════════════════════════
  // 2) 실업급여
  // ═══════════════════════════════════════════════════════════
  var unempForm = document.getElementById('unemp-form');
  var unempBody = document.getElementById('unemp-result-body');
  var unempError = document.getElementById('unemp-result-error');
  var unempTbody = document.getElementById('unemp-tbody');
  var unempNotes = document.getElementById('unemp-notes');
  var unempHero = document.getElementById('ur-hero');

  var uYear = document.getElementById('f-unemp-year');
  var uAge = document.getElementById('f-age');
  var uInsured = document.getElementById('f-insuredMonths');
  var uHours = document.getElementById('f-dailyHours');
  var uWage = document.getElementById('f-monthlyAvgWage');

  var lastUnemp = null;

  function readUnemp() {
    return {
      year: Number(uYear.value),
      age: CH.parseNumber(uAge.value),
      insuredMonths: CH.parseNumber(uInsured.value),
      monthlyAvgWage: CH.parseNumber(uWage.value),
      dailyHours: Number(uHours.value)
    };
  }

  function renderUnemp(res) {
    lastUnemp = res;
    unempError.hidden = true;
    unempBody.hidden = false;

    unempHero.className = 'result-hero' + (res.upperPending ? ' warn' : '');
    document.getElementById('ur-hero-label').textContent = '총 예상 실업급여 (세전) · ' + res.year + '년 기준';
    document.getElementById('ur-total').innerHTML = CH.fmt(res.total) + '<small>원</small>';
    document.getElementById('ur-daily').textContent = CH.fmtWon(res.benefitDaily);
    document.getElementById('ur-days').textContent = res.benefitDays + '일';
    document.getElementById('ur-rule').textContent = res.appliedRule;

    document.getElementById('ur-base').textContent = CH.fmtWon(res.dailyBase);
    document.getElementById('ur-lower').textContent = CH.fmtWon(res.lowerDaily);
    document.getElementById('ur-upper').textContent = res.upperPending ? '미고시 (2027)' : CH.fmtWon(res.upperDaily);
    document.getElementById('ur-group').textContent = res.ageGroup + ' · ' + res.insuredMonths + '개월(' + CH.fmtDecimal(res.insuredYears, 1) + '년)';

    unempTbody.textContent = '';
    addKvRow(unempTbody, '퇴직 전 3개월 월평균 임금', CH.fmtWon(res.monthlyAvgWage), '입력값(세전)');
    addKvRow(unempTbody, '1일 평균임금 (기초일액)', CH.fmtWon(res.dailyBase), '월평균임금 × 12 ÷ 365 (근사)');
    addKvRow(unempTbody, '기초일액의 60%', CH.fmtWon(res.sixtyPct), '기초일액 × 60% (원 미만 절사)');
    addKvRow(unempTbody, '1일 하한액', CH.fmtWon(res.lowerDaily), '최저임금 ' + CH.fmt(res.minWage) + '원 × ' + res.dailyHours + '시간 × 80%');
    addKvRow(unempTbody, '1일 상한액', res.upperPending ? '미고시' : CH.fmtWon(res.upperDaily), res.upperPending ? '2027년 상한액은 아직 고시되지 않음(개편 논의 중)' : '기초일액 상한 113,500원 × 60%');
    addKvRow(unempTbody, '1일 구직급여액', CH.fmtWon(res.benefitDaily), res.appliedRule, true);
    addKvRow(unempTbody, '소정급여일수', res.benefitDays + '일', res.ageGroup + ' · 가입기간 ' + res.insuredMonths + '개월 (고용보험법 별표 1)');
    addKvRow(unempTbody, '총 예상 수령액', CH.fmtWon(res.total), '1일 구직급여 × ' + res.benefitDays + '일 (세전, 비과세)', true);

    unempNotes.textContent = '';
    var notes = (res.warnings || []).slice();
    notes.push('실업급여(구직급여)는 소득세가 부과되지 않는 비과세 소득입니다.');
    notes.push('실업인정 대기기간 7일은 소정급여일수에 산입되지 않아 실제 지급 개시는 그만큼 늦어집니다.');
    notes.push('실제 수급자격과 지급액은 이직 사유, 피보험단위기간 180일 이상 충족 여부, 퇴직 전 3개월 임금 자료에 대한 고용센터 심사로 결정됩니다.');
    notes.push('2028년 1월 1일 이후 이직자부터는 기초일액을 이직 전 1년간 신고된 보수 기준으로 산정하는 방식으로 변경될 예정입니다.');
    notes.forEach(function (n) {
      var li = document.createElement('li');
      li.textContent = n;
      unempNotes.appendChild(li);
    });
  }

  function buildUnempText() {
    var r = lastUnemp;
    if (!r) return null;
    var lines = [];
    lines.push('[실업급여 모의계산 · ' + r.year + '년 기준]');
    lines.push('만 ' + r.age + '세 · 고용보험 ' + r.insuredMonths + '개월 · 1일 소정근로 ' + r.dailyHours + '시간 · 월평균임금 ' + CH.fmtWon(r.monthlyAvgWage));
    lines.push('기초일액 ' + CH.fmtWon(r.dailyBase) + ' → 60% ' + CH.fmtWon(r.sixtyPct) + ' · 하한 ' + CH.fmtWon(r.lowerDaily) + ' · 상한 ' + (r.upperPending ? '미고시' : CH.fmtWon(r.upperDaily)));
    lines.push('· 1일 구직급여 ' + CH.fmtWon(r.benefitDaily) + ' (' + r.appliedRule + ')');
    lines.push('· 소정급여일수 ' + r.benefitDays + '일 · 총 예상 수령액 ' + CH.fmtWon(r.total));
    lines.push('');
    lines.push('※ 참고용 모의계산 결과 (기준 확인일 2026-12-25)');
    return lines.join('\n');
  }

  function runUnemp(showValidation, focusFirst) {
    var res = VC.calcUnemployment(readUnemp());
    if (!res.ok) {
      if (showValidation) {
        lastUnemp = null;
        unempBody.hidden = true;
        unempError.hidden = false;
        unempError.textContent = '입력값을 확인해 주세요: ' + res.errors.map(function (e) { return e.message; }).join(' ');
        CH.showErrors(res.errors, focusFirst);
      } else { unempBody.hidden = true; unempError.hidden = true; }
      updateTotal();
      return;
    }
    CH.clearErrors(unempForm);
    renderUnemp(res);
    updateTotal();
  }

  var unempDebounced = CH.debounce(function () { runUnemp(true, false); }, 220);
  unempForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    runUnemp(true, true);
    if (lastUnemp) document.getElementById('unemp-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  unempForm.addEventListener('input', function () { unempDebounced(); });
  unempForm.addEventListener('change', function () { runUnemp(true, false); });

  CH.$$('[data-insured]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      uInsured.value = chip.getAttribute('data-insured');
      runUnemp(true);
    });
  });
  CH.$$('[data-avgwage]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      uWage.value = CH.fmt(Number(chip.getAttribute('data-avgwage')));
      runUnemp(true);
    });
  });
  CH.formatInputOnBlur(uAge);
  CH.formatInputOnBlur(uInsured);
  CH.formatInputOnBlur(uWage);

  CH.bindCopyButton(document.getElementById('btn-unemp-copy'), buildUnempText);
  CH.bindShareButton(document.getElementById('btn-unemp-share'), function () { return '실업급여 모의계산 결과'; }, buildUnempText);

  // ═══════════════════════════════════════════════════════════
  // 3) 퇴직금 + 실업급여 합산·비교 요약
  // ═══════════════════════════════════════════════════════════
  var totBody = document.getElementById('total-body');
  var totHint = document.getElementById('total-hint');
  var totHero = document.getElementById('tot-hero');
  var totTbody = document.getElementById('tot-tbody');
  var totCompareWrap = document.getElementById('tot-compare-wrap');
  var totCompareTbody = document.getElementById('tot-compare-tbody');
  var totNotes = document.getElementById('tot-notes');
  var lastTotal = null;

  function signWon(n) { return (n > 0 ? '+' : n < 0 ? '−' : '') + CH.fmt(Math.abs(n)) + '원'; }

  function addCompareRow(tbody, label, beforeText, afterText, diffText, highlight) {
    var tr = document.createElement('tr');
    if (highlight) tr.className = 'highlight';
    tr.appendChild(cell(label, 'th'));
    [beforeText, afterText, diffText].forEach(function (t) {
      var td = cell(t);
      td.className = 'num';
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  }

  function renderTotal(res) {
    lastTotal = res;
    totHint.hidden = true;
    totBody.hidden = false;

    var sev = res.severance;
    var un = res.unemployment;
    var before = res.severanceBefore;
    var bothOk = res.hasSeverance && res.hasUnemployment;

    totHero.className = 'result-hero' + (bothOk ? '' : ' warn');
    document.getElementById('tot-label').textContent = bothOk
      ? '퇴직금 + 실업급여 합계 (세전 참고)'
      : '퇴직·이직 예상 수령액 (일부 입력 전)';
    document.getElementById('tot-total').innerHTML = CH.fmt(res.total) + '<small>원</small>';
    document.getElementById('tot-sev').textContent = res.hasSeverance ? CH.fmtWon(res.severanceAmount) : '미계산';
    document.getElementById('tot-unemp').textContent = res.hasUnemployment ? CH.fmtWon(res.unempAmount) : '미계산';
    document.getElementById('tot-allowance').textContent = res.hasSeverance ? signWon(res.allowanceEffect) : '-';

    totTbody.textContent = '';
    addKvRow(totTbody, '퇴직금 (세전)', res.hasSeverance ? CH.fmtWon(res.severanceAmount) : '-',
      res.hasSeverance ? ('재직 ' + sev.tenureDays + '일 · 1일 평균임금 ' + CH.fmtWon(sev.dailyAvg) + (sev.eligible ? '' : ' · 1년 미만 지급 대상 아님')) : '퇴직금 입력을 확인해 주세요', false);
    addKvRow(totTbody, '실업급여 (예상)', res.hasUnemployment ? CH.fmtWon(res.unempAmount) : '-',
      res.hasUnemployment ? (res.unemployment.year + '년 기준 · 1일 ' + CH.fmtWon(un.benefitDaily) + ' × ' + un.benefitDays + '일 · 비과세') : '실업급여 입력을 확인해 주세요', false);
    addKvRow(totTbody, '상여·연차수당 반영 효과', res.hasSeverance ? signWon(res.allowanceEffect) : '-', '상여금·연차수당을 평균임금에 포함했을 때 퇴직금 증가분', false);
    addKvRow(totTbody, '합계 (세전 참고)', CH.fmtWon(res.total), '퇴직금(세전) + 실업급여(비과세) 단순 합산 · 퇴직소득세·지급 시점 차이 미반영', true);

    if (res.hasSeverance && before) {
      totCompareWrap.hidden = false;
      totCompareTbody.textContent = '';
      addCompareRow(totCompareTbody, '3개월 임금총액', CH.fmtWon(before.wages3m), CH.fmtWon(sev.wages3m), signWon(sev.wages3m - before.wages3m), false);
      addCompareRow(totCompareTbody, '1일 평균임금', CH.fmtWon(before.dailyAvg), CH.fmtWon(sev.dailyAvg), signWon(Math.round(sev.dailyAvg - before.dailyAvg)), false);
      addCompareRow(totCompareTbody, '퇴직금', CH.fmtWon(before.severance), CH.fmtWon(sev.severance), signWon(sev.severance - before.severance), true);
    } else {
      totCompareWrap.hidden = true;
    }

    totNotes.textContent = '';
    var notes = [
      '퇴직금은 세전 금액이며 퇴직소득세·지방소득세는 별도로 공제됩니다. 실업급여(구직급여)는 비과세 소득입니다.',
      '합계는 퇴직금(퇴직 시 지급)과 실업급여(이직 후 120~270일간 분할 지급)를 지급 시점·세금 없이 단순 합산한 참고치입니다.',
      '실업급여는 이직 사유, 피보험단위기간 180일 이상, 고용센터 심사에 따라 실제 수급 여부와 금액이 달라집니다.',
      '상여·연차수당 반영 전/후 비교는 같은 입사·퇴사일·월 급여에서 체크박스만 바꿔 계산한 값입니다.',
      '실업급여 예상액은 2027년 상한액 미고시 등 미확정 항목을 포함할 수 있습니다(실업급여 탭의 경고 확인).'
    ];
    notes.forEach(function (n) {
      var li = document.createElement('li');
      li.textContent = n;
      totNotes.appendChild(li);
    });
  }

  function updateTotal() {
    var res = VC.calcTotalSummary({ severance: readSev(), unemployment: readUnemp() });
    if (!res.ok) {
      lastTotal = null;
      totBody.hidden = true;
      totHint.hidden = false;
      totHint.textContent = '퇴직금과 실업급여 입력을 완료하면 합산 결과가 표시됩니다.';
      return;
    }
    renderTotal(res);
  }

  function buildTotalText() {
    var r = lastTotal;
    if (!r) return null;
    var lines = [];
    lines.push('[퇴직·이직 총 예상 수령액 비교 요약]');
    lines.push('· 퇴직금(세전) ' + (r.hasSeverance ? CH.fmtWon(r.severanceAmount) : '미계산'));
    lines.push('· 실업급여(예상, 비과세) ' + (r.hasUnemployment ? CH.fmtWon(r.unempAmount) : '미계산'));
    lines.push('· 합계(참고) ' + CH.fmtWon(r.total));
    if (r.hasSeverance) {
      lines.push('· 상여·연차수당 반영 전 ' + CH.fmtWon(r.beforeAmount) + ' → 반영 후 ' + CH.fmtWon(r.severanceAmount) + ' (차이 ' + signWon(r.allowanceEffect) + ')');
    }
    lines.push('');
    lines.push('※ 참고용 모의계산 결과 (기준 확인일 2026-12-25)');
    return lines.join('\n');
  }

  CH.bindCopyButton(document.getElementById('btn-total-copy'), buildTotalText);
  CH.bindShareButton(document.getElementById('btn-total-share'), function () { return '퇴직금·실업급여 합산 요약'; }, buildTotalText);

  updateTotal();
})();
