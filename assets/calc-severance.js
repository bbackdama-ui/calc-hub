/*!
 * 퇴직금·실업급여(구직급여) 모의계산 로직 (순수 함수 모듈)
 * - 퇴직금: 근로자퇴직급여 보장법 제8조 — 1일 평균임금 × 30일 × (재직일수 ÷ 365)
 * - 실업급여: 고용보험법 제45조~제50조, 별표 1 — 기초일액의 60%, 상·하한 적용
 */
(function (root) {
  'use strict';

  var LIMITS = {
    monthlySalaryMax: 1000000000, // 월 10억 원
    insuredMonthsMax: 600         // 50년
  };

  // 이직일이 속한 해 기준 (2026.1.1 이후 이직자: 상한 68,100원, 기초일액 상한 113,500원)
  var UNEMPLOYMENT = {
    2026: {
      year: 2026,
      minWage: 10320,
      lower8h: 66048,   // 10,320 × 8시간 × 80%
      upper: 68100,     // 기초일액 상한 113,500원 × 60%
      upperBase: 113500,
      upperNote: '1일 상한 68,100원 (기초일액 상한 113,500원의 60%, 2026.1.1. 이후 이직자)'
    },
    2027: {
      year: 2027,
      minWage: 10700,
      lower8h: 68480,   // 10,700 × 8시간 × 80%
      upper: null,      // 2027년 상한액 미고시 (제도 개편 논의 중)
      upperBase: null,
      upperNote: '2027년 1일 상한액은 아직 고시되지 않았습니다(제도 개편 논의 중)'
    }
  };

  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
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
  function fmtDate(d) {
    var y = d.getUTCFullYear();
    var m = String(d.getUTCMonth() + 1).padStart(2, '0');
    var day = String(d.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }
  function addMonthsClamped(d, n) {
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth() + n;
    var day = d.getUTCDate();
    var lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m, Math.min(day, lastDay)));
  }
  function daysBetween(a, b) {
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  // ── 퇴직금 ─────────────────────────────────────────────────
  /**
   * @param {Object} input
   *   hireDate, leaveDate (YYYY-MM-DD)
   *   monthlySalary: 퇴직 전 3개월 월 급여(세전)
   *   bonus: 최근 3개월간 지급된 상여금 총액
   *   includeBonus: boolean
   *   annualLeaveAllowance: 최근 3개월간 지급된 연차수당
   *   includeLeave: boolean
   */
  function calcSeverance(input) {
    var errors = [];
    var hire = parseDate(input ? input.hireDate : '');
    var leave = parseDate(input ? input.leaveDate : '');
    var monthlySalary = input ? Number(input.monthlySalary) : NaN;
    var bonus = (input && input.bonus !== '' && input.bonus !== undefined && input.bonus !== null) ? Number(input.bonus) : 0;
    var leavePay = (input && input.annualLeaveAllowance !== '' && input.annualLeaveAllowance !== undefined && input.annualLeaveAllowance !== null) ? Number(input.annualLeaveAllowance) : 0;
    var includeBonus = !!(input && input.includeBonus);
    var includeLeave = !!(input && input.includeLeave);

    if (!hire) errors.push({ field: 'hireDate', message: '입사일을 올바른 날짜로 입력해 주세요.' });
    if (!leave) errors.push({ field: 'leaveDate', message: '퇴사일을 올바른 날짜로 입력해 주세요.' });
    if (!isFiniteNumber(monthlySalary)) errors.push({ field: 'monthlySalary', message: '월 급여를 숫자로 입력해 주세요.' });
    else if (monthlySalary <= 0) errors.push({ field: 'monthlySalary', message: '월 급여는 0원보다 커야 합니다.' });
    else if (monthlySalary > LIMITS.monthlySalaryMax) errors.push({ field: 'monthlySalary', message: '월 급여는 10억 원 이하로 입력해 주세요.' });

    if (!isFiniteNumber(bonus) || bonus < 0) errors.push({ field: 'bonus', message: '상여금은 0원 이상의 숫자로 입력해 주세요.' });
    if (!isFiniteNumber(leavePay) || leavePay < 0) errors.push({ field: 'annualLeaveAllowance', message: '연차수당은 0원 이상의 숫자로 입력해 주세요.' });

    if (errors.length) return { ok: false, errors: errors };

    if (leave.getTime() < hire.getTime()) {
      return { ok: false, errors: [{ field: 'leaveDate', message: '퇴사일은 입사일보다 빠를 수 없습니다.' }] };
    }

    var tenureDays = daysBetween(hire, leave) + 1;
    var threeMonthStart = addMonthsClamped(leave, -3);
    var totalDays3m = daysBetween(threeMonthStart, leave);
    if (totalDays3m <= 0) {
      return { ok: false, errors: [{ field: 'leaveDate', message: '퇴직 전 3개월 기간을 계산할 수 없습니다.' }] };
    }

    var baseWages = monthlySalary * 3;
    var bonusIncluded = includeBonus ? bonus : 0;
    var leaveIncluded = includeLeave ? leavePay : 0;
    var wages3m = baseWages + bonusIncluded + leaveIncluded;
    var dailyAvg = wages3m / totalDays3m;
    var thirtyDayAvg = dailyAvg * 30;
    var eligible = tenureDays >= 365;
    var severance = eligible ? Math.floor(thirtyDayAvg * (tenureDays / 365)) : 0;

    return {
      ok: true,
      errors: [],
      eligible: eligible,
      ineligibleReason: eligible ? '' : '계속근로기간이 1년(365일) 미만이면 법정 퇴직금 지급 의무가 없습니다.',
      hireDate: fmtDate(hire),
      leaveDate: fmtDate(leave),
      tenureDays: tenureDays,
      tenureYears: tenureDays / 365,
      period3mStart: fmtDate(threeMonthStart),
      period3mEnd: fmtDate(leave),
      totalDays3m: totalDays3m,
      baseWages: baseWages,
      bonusIncluded: bonusIncluded,
      leaveIncluded: leaveIncluded,
      wages3m: wages3m,
      dailyAvg: dailyAvg,
      thirtyDayAvg: thirtyDayAvg,
      severance: severance,
      includeBonus: includeBonus,
      includeLeave: includeLeave
    };
  }

  // ── 실업급여(구직급여) ──────────────────────────────────────
  /**
   * @param {Object} input
   *   year: 2026 | 2027
   *   age: 이직일 기준 만 나이
   *   insuredMonths: 고용보험 가입기간(개월)
   *   monthlyAvgWage: 퇴직 전 3개월 월평균 임금(세전)
   *   dailyHours: 1일 소정근로시간 (1~8, 기본 8)
   */
  function calcUnemployment(input) {
    var errors = [];
    var year = (input && input.year) === 2027 ? 2027 : 2026;
    var U = UNEMPLOYMENT[year];
    var age = input ? Number(input.age) : NaN;
    var insuredMonths = input ? Number(input.insuredMonths) : NaN;
    var monthlyAvgWage = input ? Number(input.monthlyAvgWage) : NaN;
    var dailyHours = (input && input.dailyHours !== undefined && input.dailyHours !== null && input.dailyHours !== '')
      ? Number(input.dailyHours) : 8;

    if (!isFiniteNumber(age) || Math.floor(age) !== age) errors.push({ field: 'age', message: '나이를 정수로 입력해 주세요.' });
    else if (age < 15 || age > 99) errors.push({ field: 'age', message: '나이는 15~99세 사이로 입력해 주세요.' });

    if (!isFiniteNumber(insuredMonths)) errors.push({ field: 'insuredMonths', message: '고용보험 가입기간을 개월 수로 입력해 주세요.' });
    else if (insuredMonths < 0) errors.push({ field: 'insuredMonths', message: '가입기간은 0개월 이상이어야 합니다.' });
    else if (insuredMonths > LIMITS.insuredMonthsMax) errors.push({ field: 'insuredMonths', message: '가입기간은 600개월(50년) 이하로 입력해 주세요.' });

    if (!isFiniteNumber(monthlyAvgWage)) errors.push({ field: 'monthlyAvgWage', message: '월 평균임금을 숫자로 입력해 주세요.' });
    else if (monthlyAvgWage <= 0) errors.push({ field: 'monthlyAvgWage', message: '월 평균임금은 0원보다 커야 합니다.' });
    else if (monthlyAvgWage > LIMITS.monthlySalaryMax) errors.push({ field: 'monthlyAvgWage', message: '월 평균임금은 10억 원 이하로 입력해 주세요.' });

    if (!isFiniteNumber(dailyHours)) errors.push({ field: 'dailyHours', message: '1일 소정근로시간을 숫자로 입력해 주세요.' });
    else if (dailyHours < 1 || dailyHours > 8) errors.push({ field: 'dailyHours', message: '1일 소정근로시간은 1~8시간 사이여야 합니다.' });

    if (errors.length) return { ok: false, errors: errors, year: year };

    // 1일 평균임금(기초일액) 근사: 월평균임금 × 12 ÷ 365 (3개월 총일수 91.25일 가정)
    var dailyBase = Math.floor(monthlyAvgWage * 12 / 365);
    var sixtyPct = Math.floor(dailyBase * 0.6);
    var hoursForLower = Math.min(dailyHours, 8);
    var lowerDaily = Math.floor(U.minWage * hoursForLower * 0.8);
    var upperDaily = U.upper; // 2027: null (미고시)

    var benefitDaily = sixtyPct;
    var appliedRule = '기초일액의 60%';
    if (benefitDaily < lowerDaily) { benefitDaily = lowerDaily; appliedRule = '하한액 적용'; }
    if (upperDaily !== null && benefitDaily > upperDaily) { benefitDaily = upperDaily; appliedRule = '상한액 적용'; }
    benefitDaily = Math.max(0, Math.floor(benefitDaily));

    var ageOver50 = age >= 50;
    var days;
    if (insuredMonths < 12) days = 120;
    else if (insuredMonths < 36) days = 150;
    else if (insuredMonths < 60) days = 180;
    else if (insuredMonths < 120) days = 210;
    else days = ageOver50 ? 270 : 240;

    var total = benefitDaily * days;
    var warnings = [];
    if (insuredMonths < 6) warnings.push('이직 전 18개월간 피보험단위기간이 180일(약 6개월) 미만이면 수급자격이 인정되지 않을 수 있습니다.');
    if (dayHoursNotice(dailyHours)) warnings.push('1일 소정근로시간이 8시간 미만이면 하한액은 근로시간에 비례해 낮아집니다(상한액은 8시간과 동일).');
    if (year === 2027) warnings.push('2027년 1일 상한액은 아직 고시되지 않았습니다(제도 개편 논의 중). 60% 금액을 그대로 표시하므로 실제 지급액은 상한액 확정 시 달라질 수 있습니다.');

    return {
      ok: true,
      errors: [],
      year: year,
      minWage: U.minWage,
      age: age,
      ageOver50: ageOver50,
      ageGroup: ageOver50 ? '50세 이상' : '50세 미만',
      insuredMonths: insuredMonths,
      insuredYears: insuredMonths / 12,
      monthlyAvgWage: monthlyAvgWage,
      dailyHours: dailyHours,
      dailyBase: dailyBase,
      sixtyPct: sixtyPct,
      lowerDaily: lowerDaily,
      upperDaily: upperDaily,
      upperPending: upperDaily === null,
      benefitDaily: benefitDaily,
      appliedRule: appliedRule,
      benefitDays: days,
      total: total,
      warnings: warnings
    };
  }

  function dayHoursNotice(h) { return h < 8; }

  // ── 퇴직금 + 실업급여 합산·비교 요약 ──────────────────────────
  /**
   * @param {Object} inputs { severance: {...} | null, unemployment: {...} | null }
   * - 퇴직금은 상여·연차수당 반영 전/후를 함께 계산해 차이를 비교합니다.
   */
  function calcTotalSummary(inputs) {
    var sevInput = inputs ? inputs.severance : null;
    var unempInput = inputs ? inputs.unemployment : null;
    var sev = sevInput ? calcSeverance(sevInput) : null;
    var unemp = unempInput ? calcUnemployment(unempInput) : null;
    var sevOk = !!(sev && sev.ok);
    var unempOk = !!(unemp && unemp.ok);
    if (!sevOk && !unempOk) {
      return {
        ok: false,
        errors: ((sev && sev.errors) || []).concat((unemp && unemp.errors) || [])
      };
    }

    var sevBefore = null;
    if (sevOk && sevInput) {
      var beforeInput = {};
      for (var k in sevInput) beforeInput[k] = sevInput[k];
      beforeInput.includeBonus = false;
      beforeInput.includeLeave = false;
      sevBefore = calcSeverance(beforeInput);
    }

    var severanceAmount = sevOk ? sev.severance : 0;
    var unempAmount = unempOk ? unemp.total : 0;
    var beforeAmount = (sevBefore && sevBefore.ok) ? sevBefore.severance : 0;

    return {
      ok: true,
      errors: [],
      severance: sevOk ? sev : null,
      severanceError: sevOk ? null : (sev || {}).errors,
      severanceBefore: (sevBefore && sevBefore.ok) ? sevBefore : null,
      unemployment: unempOk ? unemp : null,
      unemploymentError: unempOk ? null : (unemp || {}).errors,
      severanceAmount: severanceAmount,
      unempAmount: unempAmount,
      total: severanceAmount + unempAmount,
      beforeAmount: beforeAmount,
      allowanceEffect: severanceAmount - beforeAmount,
      hasSeverance: sevOk,
      hasUnemployment: unempOk
    };
  }

  root.SeveranceCalc = {
    LIMITS: LIMITS,
    UNEMPLOYMENT: UNEMPLOYMENT,
    calcSeverance: calcSeverance,
    calcUnemployment: calcUnemployment,
    calcTotalSummary: calcTotalSummary,
    parseDate: parseDate,
    addMonthsClamped: addMonthsClamped,
    daysBetween: daysBetween
  };
})(typeof window !== 'undefined' ? window : globalThis);
