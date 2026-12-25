/*!
 * 대출 이자·상환 스케줄 / 중도상환수수료 계산 로직 (순수 함수 모듈)
 * - 상환방식: 원리금균등 / 원금균등 / 만기일시상환
 * - 중도상환수수료: 금융소비자보호법 제20조, 금융위원회 개편방안(2025.1.13 시행)
 */
(function (root) {
  'use strict';

  var LIMITS = {
    principalMax: 100000000000, // 1,000억 원
    rateMax: 30,                // 연 30%
    monthsMax: 600,             // 50년
    feeRateMax: 10              // 수수료율 10%
  };

  var METHODS = {
    equalPayment: '원리금균등상환',
    equalPrincipal: '원금균등상환',
    bullet: '만기일시상환'
  };

  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
  }
  function roundWon(x) {
    return Math.round(x);
  }
  function fmtDate(d) {
    var y = d.getUTCFullYear();
    var m = String(d.getUTCMonth() + 1).padStart(2, '0');
    var day = String(d.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }
  function parseDate(str) {
    if (typeof str !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str.trim());
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return dt;
  }
  function addYears(d, years) {
    var nd = new Date(d.getTime());
    var y = nd.getUTCFullYear() + years;
    nd.setUTCFullYear(y);
    return nd;
  }
  function daysBetween(a, b) {
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  // ── 대출 상환 스케줄 ────────────────────────────────────────
  /**
   * @param {Object} input { principal, annualRatePct, months, method }
   */
  function computeLoan(input) {
    var errors = [];
    var principal = input ? Number(input.principal) : NaN;
    var ratePct = input ? Number(input.annualRatePct) : NaN;
    var months = input ? Number(input.months) : NaN;
    var method = (input && METHODS[input.method]) ? input.method : 'equalPayment';

    if (!isFiniteNumber(principal)) errors.push({ field: 'principal', message: '대출금액을 숫자로 입력해 주세요.' });
    else if (principal <= 0) errors.push({ field: 'principal', message: '대출금액은 0원보다 커야 합니다.' });
    else if (principal > LIMITS.principalMax) errors.push({ field: 'principal', message: '대출금액은 1,000억 원 이하로 입력해 주세요.' });

    if (!isFiniteNumber(ratePct)) errors.push({ field: 'annualRatePct', message: '연 금리를 숫자로 입력해 주세요.' });
    else if (ratePct < 0) errors.push({ field: 'annualRatePct', message: '연 금리는 0% 이상이어야 합니다.' });
    else if (ratePct > LIMITS.rateMax) errors.push({ field: 'annualRatePct', message: '연 금리는 30% 이하로 입력해 주세요.' });

    if (!isFiniteNumber(months) || Math.floor(months) !== months) errors.push({ field: 'months', message: '대출기간을 개월 수로 입력해 주세요.' });
    else if (months < 1) errors.push({ field: 'months', message: '대출기간은 1개월 이상이어야 합니다.' });
    else if (months > LIMITS.monthsMax) errors.push({ field: 'months', message: '대출기간은 600개월(50년) 이하로 입력해 주세요.' });

    if (errors.length) return { ok: false, errors: errors, method: method };

    var r = ratePct / 100 / 12;
    var balance = principal;
    var schedule = [];
    var totalInterest = 0;
    var totalPayment = 0;
    var monthlyPrincipalFixed = Math.floor(principal / months);

    var levelPayment = 0;
    if (method === 'equalPayment') {
      if (r === 0) levelPayment = Math.round(principal / months);
      else {
        var pow = Math.pow(1 + r, months);
        levelPayment = Math.round(principal * r * pow / (pow - 1));
      }
    }

    for (var k = 1; k <= months; k++) {
      var interest = roundWon(balance * r);
      var princPay, payment;
      if (method === 'equalPayment') {
        if (k === months) { princPay = balance; payment = princPay + interest; }
        else {
          princPay = levelPayment - interest;
          if (princPay > balance) princPay = balance;
          if (princPay < 0) princPay = 0;
          payment = princPay + interest;
        }
      } else if (method === 'equalPrincipal') {
        princPay = (k === months) ? balance : monthlyPrincipalFixed;
        payment = princPay + interest;
      } else { // bullet
        if (k === months) { princPay = balance; payment = princPay + interest; }
        else { princPay = 0; payment = interest; }
      }
      balance = balance - princPay;
      if (k === months) balance = 0;
      totalInterest += interest;
      totalPayment += payment;
      schedule.push({ month: k, payment: payment, principal: princPay, interest: interest, balance: balance });
    }

    // 연차별 요약 (12개월 단위, 마지막 연도는 남은 개월 수)
    var yearly = [];
    for (var i = 0; i < schedule.length; i += 12) {
      var chunk = schedule.slice(i, i + 12);
      var yPay = 0, yPrin = 0, yInt = 0;
      for (var j = 0; j < chunk.length; j++) { yPay += chunk[j].payment; yPrin += chunk[j].principal; yInt += chunk[j].interest; }
      yearly.push({
        year: Math.floor(i / 12) + 1,
        months: chunk.length,
        payment: yPay,
        principal: yPrin,
        interest: yInt,
        balanceEnd: chunk[chunk.length - 1].balance,
        firstMonthPayment: chunk[0].payment,
        lastMonthPayment: chunk[chunk.length - 1].payment
      });
    }

    return {
      ok: true,
      errors: [],
      method: method,
      methodLabel: METHODS[method],
      principal: principal,
      annualRatePct: ratePct,
      monthlyRatePct: ratePct / 12,
      months: months,
      years: months / 12,
      firstPayment: schedule[0].payment,
      lastPayment: schedule[schedule.length - 1].payment,
      firstInterest: schedule[0].interest,
      firstPrincipal: schedule[0].principal,
      levelPayment: method === 'equalPayment' ? levelPayment : null,
      totalInterest: totalInterest,
      totalPayment: totalPayment,
      interestRatio: totalPayment > 0 ? totalInterest / principal : 0,
      yearly: yearly,
      schedule: schedule
    };
  }

  // ── 중도상환수수료 ─────────────────────────────────────────
  /**
   * 중도상환수수료 = 중도상환금액 × 수수료율 × (잔존일수 ÷ 대출기간)
   * - 대출기간이 3년을 초과하면 대출일로부터 3년째 되는 날을 만기일로 간주
   * - 대출일부터 3년 경과 후 상환은 면제(금소법 제20조)
   * @param {Object} input { amount, ratePct, startDate, endDate, repayDate }
   */
  function computePrepayment(input) {
    var errors = [];
    var amount = input ? Number(input.amount) : NaN;
    var ratePct = input ? Number(input.ratePct) : NaN;
    var start = parseDate(input ? input.startDate : '');
    var end = parseDate(input ? input.endDate : '');
    var repay = parseDate(input ? input.repayDate : '');

    if (!isFiniteNumber(amount)) errors.push({ field: 'amount', message: '중도상환금액을 숫자로 입력해 주세요.' });
    else if (amount <= 0) errors.push({ field: 'amount', message: '중도상환금액은 0원보다 커야 합니다.' });
    else if (amount > LIMITS.principalMax) errors.push({ field: 'amount', message: '중도상환금액은 1,000억 원 이하로 입력해 주세요.' });

    if (!isFiniteNumber(ratePct)) errors.push({ field: 'ratePct', message: '중도상환수수료율을 숫자로 입력해 주세요.' });
    else if (ratePct < 0) errors.push({ field: 'ratePct', message: '수수료율은 0% 이상이어야 합니다.' });
    else if (ratePct > LIMITS.feeRateMax) errors.push({ field: 'ratePct', message: '수수료율은 10% 이하로 입력해 주세요.' });

    if (!start) errors.push({ field: 'startDate', message: '대출 실행일을 올바른 날짜로 입력해 주세요.' });
    if (!end) errors.push({ field: 'endDate', message: '대출 만기일을 올바른 날짜로 입력해 주세요.' });
    if (!repay) errors.push({ field: 'repayDate', message: '중도상환 예정일을 올바른 날짜로 입력해 주세요.' });

    if (errors.length) return { ok: false, errors: errors };

    if (end.getTime() <= start.getTime()) {
      return { ok: false, errors: [{ field: 'endDate', message: '만기일은 대출 실행일보다 뒤여야 합니다.' }] };
    }
    if (repay.getTime() < start.getTime()) {
      return { ok: false, errors: [{ field: 'repayDate', message: '상환 예정일은 대출 실행일과 같거나 그 이후여야 합니다.' }] };
    }

    var threeYears = addYears(start, 3);

    // 이미 만기 지났거나 3년 경과 → 면제
    if (repay.getTime() >= end.getTime()) {
      return {
        ok: true, errors: [], fee: 0, exempt: true, exemptReason: '상환 예정일이 대출 만기일 이후여서 수수료가 없습니다.',
        amount: amount, ratePct: ratePct,
        startDate: fmtDate(start), endDate: fmtDate(end), repayDate: fmtDate(repay),
        periodStart: fmtDate(start), periodEnd: fmtDate(end),
        totalDays: daysBetween(start, end), elapsedDays: daysBetween(start, repay), remainingDays: 0,
        threeYearPoint: fmtDate(threeYears), rateApplied: 0
      };
    }
    if (repay.getTime() >= threeYears.getTime()) {
      return {
        ok: true, errors: [], fee: 0, exempt: true, exemptReason: '대출 실행일부터 3년이 지나 중도상환수수료가 면제됩니다.',
        amount: amount, ratePct: ratePct,
        startDate: fmtDate(start), endDate: fmtDate(end), repayDate: fmtDate(repay),
        periodStart: fmtDate(start), periodEnd: fmtDate(threeYears),
        totalDays: daysBetween(start, threeYears), elapsedDays: daysBetween(start, repay), remainingDays: 0,
        threeYearPoint: fmtDate(threeYears), rateApplied: 0
      };
    }

    // 수수료 부과기간: 대출기간이 3년을 초과하면 3년째 되는 날을 만기로 간주
    var applyEnd = end.getTime() < threeYears.getTime() ? end : threeYears;
    var totalDays = daysBetween(start, applyEnd);
    var elapsedDays = daysBetween(start, repay);
    var remainingDays = totalDays - elapsedDays;
    if (remainingDays < 0) remainingDays = 0;

    var feeExact = amount * (ratePct / 100) * (remainingDays / totalDays);
    var fee = Math.floor(feeExact + 1e-6);

    return {
      ok: true,
      errors: [],
      fee: fee,
      exempt: false,
      exemptReason: '',
      amount: amount,
      ratePct: ratePct,
      startDate: fmtDate(start),
      endDate: fmtDate(end),
      repayDate: fmtDate(repay),
      periodStart: fmtDate(start),
      periodEnd: fmtDate(applyEnd),
      periodCappedTo3Years: end.getTime() > threeYears.getTime(),
      threeYearPoint: fmtDate(threeYears),
      totalDays: totalDays,
      elapsedDays: elapsedDays,
      remainingDays: remainingDays,
      rateApplied: remainingDays / totalDays
    };
  }

  // ── 금리 갈아타기(대환) 손익분기 ─────────────────────────────
  /**
   * 초기 비용을 월별 상환액 절감 누적으로 처음 회수하는 개월 수
   * - 초기 비용 0원이면 총 상환액이 줄어드는 경우 즉시(0개월) 회수
   * - 남은 기간 안에 회수하지 못하면 null
   */
  function refiBreakEven(cur, neu, initialCost, months) {
    if (initialCost <= 0) {
      return (cur.totalPayment > neu.totalPayment) ? 0 : null;
    }
    var cumulative = 0;
    for (var i = 0; i < months; i++) {
      cumulative += cur.schedule[i].payment - neu.schedule[i].payment;
      if (cumulative >= initialCost) return i + 1;
    }
    return null;
  }

  /**
   * 같은 잔액·같은 남은 기간으로 금리만 바꿀 때의 손익분기 계산
   * - 초기 비용 = 중도상환수수료 + 기타 대환비용(인지세·설정비 등)
   * - 월별 절감액을 누적해 초기 비용을 회수하는 시점(개월)을 찾습니다.
   * @param {Object} input { balance, currentRatePct, newRatePct, remainingMonths, prepaymentFee, otherCosts, method }
   */
  function computeRefinance(input) {
    var errors = [];
    var balance = input ? Number(input.balance) : NaN;
    var curRate = input ? Number(input.currentRatePct) : NaN;
    var newRate = input ? Number(input.newRatePct) : NaN;
    var months = input ? Number(input.remainingMonths) : NaN;
    var fee = (input && input.prepaymentFee !== '' && input.prepaymentFee !== undefined && input.prepaymentFee !== null)
      ? Number(input.prepaymentFee) : 0;
    var other = (input && input.otherCosts !== '' && input.otherCosts !== undefined && input.otherCosts !== null)
      ? Number(input.otherCosts) : 0;
    var method = (input && METHODS[input.method]) ? input.method : 'equalPayment';

    if (!isFiniteNumber(balance)) errors.push({ field: 'balance', message: '남은 대출 잔액을 숫자로 입력해 주세요.' });
    else if (balance <= 0) errors.push({ field: 'balance', message: '남은 대출 잔액은 0원보다 커야 합니다.' });
    else if (balance > LIMITS.principalMax) errors.push({ field: 'balance', message: '대출 잔액은 1,000억 원 이하로 입력해 주세요.' });

    if (!isFiniteNumber(curRate)) errors.push({ field: 'currentRatePct', message: '현재 금리를 숫자로 입력해 주세요.' });
    else if (curRate < 0 || curRate > LIMITS.rateMax) errors.push({ field: 'currentRatePct', message: '현재 금리는 0~30% 사이여야 합니다.' });

    if (!isFiniteNumber(newRate)) errors.push({ field: 'newRatePct', message: '새 대출 금리를 숫자로 입력해 주세요.' });
    else if (newRate < 0 || newRate > LIMITS.rateMax) errors.push({ field: 'newRatePct', message: '새 대출 금리는 0~30% 사이여야 합니다.' });

    if (!isFiniteNumber(months) || Math.floor(months) !== months) errors.push({ field: 'remainingMonths', message: '남은 대출기간을 개월 수로 입력해 주세요.' });
    else if (months < 1) errors.push({ field: 'remainingMonths', message: '남은 대출기간은 1개월 이상이어야 합니다.' });
    else if (months > LIMITS.monthsMax) errors.push({ field: 'remainingMonths', message: '남은 대출기간은 600개월(50년) 이하로 입력해 주세요.' });

    if (!isFiniteNumber(fee)) errors.push({ field: 'prepaymentFee', message: '중도상환수수료를 숫자로 입력해 주세요.' });
    else if (fee < 0) errors.push({ field: 'prepaymentFee', message: '중도상환수수료는 0원 이상이어야 합니다.' });
    else if (fee > LIMITS.principalMax) errors.push({ field: 'prepaymentFee', message: '중도상환수수료가 너무 큽니다.' });

    if (!isFiniteNumber(other)) errors.push({ field: 'otherCosts', message: '기타 비용을 숫자로 입력해 주세요.' });
    else if (other < 0) errors.push({ field: 'otherCosts', message: '기타 비용은 0원 이상이어야 합니다.' });
    else if (other > LIMITS.principalMax) errors.push({ field: 'otherCosts', message: '기타 비용이 너무 큽니다.' });

    if (errors.length) return { ok: false, errors: errors };

    var cur = computeLoan({ principal: balance, annualRatePct: curRate, months: months, method: method });
    var neu = computeLoan({ principal: balance, annualRatePct: newRate, months: months, method: method });
    if (!cur.ok) return { ok: false, errors: cur.errors };
    if (!neu.ok) return { ok: false, errors: neu.errors };

    var initialCost = fee + other;
    var breakEven = refiBreakEven(cur, neu, initialCost, months);

    var totalPaymentSaving = cur.totalPayment - neu.totalPayment;
    var totalInterestSaving = cur.totalInterest - neu.totalInterest;
    var netSaving = totalPaymentSaving - initialCost;

    return {
      ok: true,
      errors: [],
      method: method,
      methodLabel: METHODS[method],
      balance: balance,
      currentRatePct: curRate,
      newRatePct: newRate,
      rateDiffPct: curRate - newRate,
      remainingMonths: months,
      prepaymentFee: fee,
      otherCosts: other,
      initialCost: initialCost,
      current: cur,
      newLoan: neu,
      monthlyPaymentSaving: cur.firstPayment - neu.firstPayment,
      monthlyPaymentSavingPct: cur.firstPayment > 0 ? (cur.firstPayment - neu.firstPayment) / cur.firstPayment * 100 : 0,
      monthlyInterestSaving: cur.firstInterest - neu.firstInterest,
      totalPaymentSaving: totalPaymentSaving,
      totalInterestSaving: totalInterestSaving,
      netSaving: netSaving,
      breakEvenMonths: breakEven,
      breakEvenWithinTerm: breakEven !== null && breakEven <= months,
      worthwhile: netSaving > 0 && newRate < curRate,
      rateNotLower: newRate >= curRate
    };
  }

  /**
   * 추가 부대비용별 손익분기 민감도
   * - 현재 입력된 금리·잔액·남은 기간·중도상환수수료는 고정하고, 기타 대환 비용(부대비용)만
   *   0원·50만·100만·200만·300만 원(현재 입력값이 다르면 그 값도 한 행 추가)으로 바꿔 비교합니다.
   * - 총 전환 비용 = 중도상환수수료 + 해당 부대비용
   * - 회수 개월 수는 computeRefinance와 같은 누적 상환액 절감 기준(refiBreakEven)
   * - 3년(남은 기간이 36개월보다 짧으면 남은 기간) 순절감액 = 그 기간 누적 상환액 절감 − 총 전환 비용
   * @param {Object} input computeRefinance와 같은 입력
   */
  function computeRefiSensitivity(input) {
    var base = computeRefinance(input);
    if (!base.ok) return { ok: false, errors: base.errors };

    var presets = [0, 500000, 1000000, 2000000, 3000000];
    var currentOther = base.otherCosts;
    var extras = presets.slice();
    if (extras.indexOf(currentOther) === -1) extras.push(currentOther);
    extras.sort(function (a, b) { return a - b; });

    var horizon = Math.min(36, base.remainingMonths);
    var cumulative = 0;
    for (var i = 0; i < horizon; i++) {
      cumulative += base.current.schedule[i].payment - base.newLoan.schedule[i].payment;
    }

    var rows = extras.map(function (extra) {
      var totalCost = base.prepaymentFee + extra;
      return {
        extraCost: extra,
        totalCost: totalCost,
        breakEvenMonths: refiBreakEven(base.current, base.newLoan, totalCost, base.remainingMonths),
        horizonNetSaving: cumulative - totalCost,
        isCurrent: extra === currentOther
      };
    });

    return {
      ok: true,
      errors: [],
      horizonMonths: horizon,
      horizonIsPartialTerm: horizon < base.remainingMonths,
      currentOtherCosts: currentOther,
      prepaymentFee: base.prepaymentFee,
      rateNotLower: base.rateNotLower,
      rows: rows
    };
  }

  root.LoanCalc = {
    LIMITS: LIMITS,
    METHODS: METHODS,
    computeLoan: computeLoan,
    computePrepayment: computePrepayment,
    computeRefinance: computeRefinance,
    computeRefiSensitivity: computeRefiSensitivity,
    parseDate: parseDate,
    fmtDate: fmtDate,
    daysBetween: daysBetween,
    addYears: addYears
  };
})(typeof window !== 'undefined' ? window : globalThis);
