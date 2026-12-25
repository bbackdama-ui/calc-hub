/*!
 * 연봉·월급 실수령액 계산 로직 (순수 함수 모듈, 브라우저/테스트 공용)
 * 기준: 2026년(현행) / 2027년(확정·의결 반영)
 * 출처와 가정은 각 페이지 하단의 "계산 기준 및 출처"에 표기.
 */
(function (root) {
  'use strict';

  // ── 요율 상수 ─────────────────────────────────────────────
  var RATES = {
    2026: {
      year: 2026,
      label: '2026년 기준',
      pensionEmployee: 0.0475,          // 국민연금 총 9.5% (근로자 4.75%)
      pensionMinBase: 410000,            // 기준소득월액 하한 (2026.7.1~2027.6.30)
      pensionMaxBase: 6590000,           // 기준소득월액 상한 (2026.7.1~2027.6.30)
      healthEmployee: 0.03595,           // 건강보험 총 7.19% (근로자 3.595%)
      healthMin: 10080,                  // 보수월액보험료 하한 근로자분 (노사합산 20,160원)
      healthMax: 4591740,                // 보수월액보험료 상한 근로자분 (노사합산 9,183,480원)
      ltcRate: 0.9448 / 7.19,            // 장기요양보험료 = 건강보험료 × 13.1446...%
      ltcLabel: '건강보험료의 13.14% (0.9448% ÷ 7.19%)',
      employmentEmployee: 0.009,         // 고용보험 실업급여 1.8% 중 근로자 0.9%
      minWage: 10320
    },
    2027: {
      year: 2027,
      label: '2027년 기준(확정분 반영)',
      pensionEmployee: 0.05,             // 국민연금 총 10.0% (근로자 5.0%) — 연금개혁 법정 일정
      pensionMinBase: 410000,            // 2027.1~6월은 2026.7 고시 그대로 적용
      pensionMaxBase: 6590000,
      healthEmployee: 0.03595,           // 건강보험 7.19% 동결 (2026.9.8 건정심 의결)
      healthMin: 10080,
      healthMax: 4591740,                // 2027년 보수월액보험료 상·하한 고시 전 → 2026년 기준 준용
      ltcRate: 0.9994 / 7.19,            // 장기요양보험료율 0.9994% (건강보험료의 13.90%)
      ltcLabel: '건강보험료의 13.90% (0.9994% ÷ 7.19%)',
      employmentEmployee: 0.009,         // 실업급여 1.8% 현행 유지(2.0% 인상안은 미확정)
      minWage: 10700
    }
  };

  var LIMITS = {
    annualMax: 5000000000,   // 연 50억 원
    monthlyMax: 500000000,   // 월 5억 원
    familyMax: 20
  };

  // ── 공통 수치 유틸 ─────────────────────────────────────────
  function floor10(x) {
    return Math.floor(x / 10 + 1e-9) * 10;
  }
  function floor1000(x) {
    return Math.floor(x / 1000 + 1e-9) * 1000;
  }
  function clamp(x, lo, hi) {
    return Math.min(Math.max(x, lo), hi);
  }
  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
  }

  // ── 간이세액표 조회 ────────────────────────────────────────
  // table = WITHHOLDING_TABLE (withholding-table.js)
  function familyTaxFromRow(row, familyCount) {
    // row: [from, 가족1, ..., 가족11]
    var n = Math.floor(familyCount);
    if (n <= 1) return row[1];
    if (n <= 11) return row[n];
    // 비고 4: 11명 초과 → 11명 세액 − (10명 세액 − 11명 세액) × (가족수 − 11)
    var over = row[11] - (row[10] - row[11]) * (n - 11);
    return Math.max(0, over);
  }

  function lookupTable(taxableWon, familyCount, table) {
    var t = table || (typeof root !== 'undefined' ? root.WITHHOLDING_TABLE : null);
    if (!t) throw new Error('WITHHOLDING_TABLE is not loaded');
    var thousand = Math.floor(taxableWon / 1000 + 1e-9);

    if (thousand < t.minThousand) {
      return { value: 0, band: '770천원 미만 (세액 없음)' };
    }

    if (thousand < t.maxThousand) {
      // rows 오름차순 → from ≤ thousand 인 마지막 행
      var lo = 0, hi = t.rows.length - 1, found = 0;
      while (lo <= hi) {
        var mid = (lo + hi) >> 1;
        if (t.rows[mid][0] <= thousand) { found = mid; lo = mid + 1; }
        else { hi = mid - 1; }
      }
      var row = t.rows[found];
      return { value: familyTaxFromRow(row, familyCount), band: row[0] + '천원~' + (row[0] + 20) + '천원 구간' };
    }

    // 10,000천원 구간(10,000,000~10,000,999원)은 별표 2의 10,000천원 행 세액
    if (thousand === t.maxThousand) {
      return { value: familyTaxFromRow([0].concat(t.row10000), familyCount), band: '10,000천원 구간' };
    }

    // 10,000천원 초과: 별표 2 비고 6의 표 끝 계산식
    var base = familyTaxFromRow([0].concat(t.row10000), familyCount);
    var over = taxableWon - 10000000;
    var add;
    if (taxableWon <= 14000000) {
      add = 25000 + over * 0.98 * 0.35;
    } else if (taxableWon <= 28000000) {
      add = 1397000 + (taxableWon - 14000000) * 0.98 * 0.38;
    } else if (taxableWon <= 30000000) {
      add = 6610600 + (taxableWon - 28000000) * 0.98 * 0.40;
    } else if (taxableWon <= 45000000) {
      add = 7394600 + (taxableWon - 30000000) * 0.40;
    } else if (taxableWon <= 87000000) {
      add = 13394600 + (taxableWon - 45000000) * 0.42;
    } else {
      add = 31034600 + (taxableWon - 87000000) * 0.45;
    }
    return { value: base + add, band: '10,000천원 초과 계산식' };
  }

  function childCreditFor(childCount, table) {
    var t = table || (typeof root !== 'undefined' ? root.WITHHOLDING_TABLE : null);
    var cc = t ? t.childCredit : { 1: 20830, 2: 45830, over2Base: 45830, over2PerChild: 33330 };
    var n = Math.floor(childCount);
    if (n <= 0) return 0;
    if (n === 1) return cc[1];
    if (n === 2) return cc[2];
    return cc.over2Base + (n - 2) * cc.over2PerChild;
  }

  // ── 실수령액 계산 ─────────────────────────────────────────
  /**
   * @param {Object} input
   *   year: 2026 | 2027
   *   payType: 'annual' | 'monthly'
   *   amount: 연봉 또는 월급 (세전, 원)
   *   nonTaxable: 월 비과세액 (원)
   *   familyCount: 공제대상 가족 수 (본인 포함, 1~20)
   *   childCount: 공제대상 가족 중 8~20세 자녀 수
   *   withholdingRate: 0.8 | 1.0 | 1.2
   */
  function computeSalary(input) {
    var errors = [];
    var year = (input && input.year) === 2027 ? 2027 : 2026;
    var R = RATES[year];
    var payType = input && input.payType === 'monthly' ? 'monthly' : 'annual';
    var amount = input ? Number(input.amount) : NaN;
    var nonTaxable = input && input.nonTaxable !== undefined && input.nonTaxable !== null && input.nonTaxable !== ''
      ? Number(input.nonTaxable) : 0;
    var familyCount = input ? Number(input.familyCount) : NaN;
    var childCount = input ? Number(input.childCount) : 0;
    var rate = input ? Number(input.withholdingRate) : 1;
    if (!(rate === 0.8 || rate === 1 || rate === 1.2)) rate = 1;

    // 입력 검증
    if (!isFiniteNumber(amount)) {
      errors.push({ field: 'amount', message: '급여액을 숫자로 입력해 주세요.' });
    } else if (amount <= 0) {
      errors.push({ field: 'amount', message: '급여액은 0보다 커야 합니다.' });
    } else if (payType === 'annual' && amount > LIMITS.annualMax) {
      errors.push({ field: 'amount', message: '연봉은 50억 원 이하로 입력해 주세요.' });
    } else if (payType === 'monthly' && amount > LIMITS.monthlyMax) {
      errors.push({ field: 'amount', message: '월급은 5억 원 이하로 입력해 주세요.' });
    }

    if (!isFiniteNumber(nonTaxable)) {
      errors.push({ field: 'nonTaxable', message: '비과세액을 숫자로 입력해 주세요.' });
    } else if (nonTaxable < 0) {
      errors.push({ field: 'nonTaxable', message: '비과세액은 0원 이상이어야 합니다.' });
    }

    if (!isFiniteNumber(familyCount) || Math.floor(familyCount) !== familyCount) {
      errors.push({ field: 'familyCount', message: '공제대상 가족 수를 선택해 주세요.' });
    } else if (familyCount < 1 || familyCount > LIMITS.familyMax) {
      errors.push({ field: 'familyCount', message: '공제대상 가족 수는 1~20명 사이여야 합니다.' });
    }

    if (!isFiniteNumber(childCount) || Math.floor(childCount) !== childCount) {
      errors.push({ field: 'childCount', message: '자녀 수를 숫자로 입력해 주세요.' });
    } else if (childCount < 0) {
      errors.push({ field: 'childCount', message: '자녀 수는 0명 이상이어야 합니다.' });
    } else if (isFiniteNumber(familyCount) && childCount > familyCount - 1) {
      errors.push({ field: 'childCount', message: '자녀 수는 공제대상 가족 수(본인 포함)에서 본인을 뺀 수 이하여야 합니다.' });
    }

    if (errors.length) {
      return { ok: false, errors: errors, year: year, rates: R };
    }

    var monthlyGross = payType === 'annual' ? Math.round(amount / 12) : Math.round(amount);
    if (nonTaxable > monthlyGross) {
      return {
        ok: false,
        errors: [{ field: 'nonTaxable', message: '비과세액은 월 급여(' + monthlyGross.toLocaleString('ko-KR') + '원)보다 클 수 없습니다.' }],
        year: year, rates: R
      };
    }

    var taxable = monthlyGross - nonTaxable;

    // 4대보험 (근로자 부담분, 각각 10원 미만 절사)
    var pensionBase = clamp(floor1000(taxable), R.pensionMinBase, R.pensionMaxBase);
    var pension = floor10(pensionBase * R.pensionEmployee);

    var healthRaw = floor10(taxable * R.healthEmployee);
    var health = clamp(healthRaw, R.healthMin, R.healthMax);

    var ltc = floor10(health * R.ltcRate);
    var employment = floor10(taxable * R.employmentEmployee);

    // 근로소득세 (간이세액표 → 자녀세액공제 → 원천징수 비율 → 10원 미만 절사)
    var tableLookup = lookupTable(taxable, familyCount);
    var childCredit = childCreditFor(childCount);
    var taxAfterChild = Math.max(0, tableLookup.value - childCredit);
    var incomeTax = floor10(taxAfterChild * rate);
    var localTax = floor10(incomeTax * 0.1);

    var items = [
      {
        key: 'pension', label: '국민연금', monthly: pension,
        basis: '기준소득월액 ' + pensionBase.toLocaleString('ko-KR') + '원 × ' + (R.pensionEmployee * 100).toFixed(2) + '%'
      },
      {
        key: 'health', label: '건강보험', monthly: health,
        basis: '보수월액(과세) ' + taxable.toLocaleString('ko-KR') + '원 × ' + (R.healthEmployee * 100).toFixed(3) + '%'
      },
      {
        key: 'ltc', label: '장기요양보험', monthly: ltc,
        basis: '건강보험료 ' + health.toLocaleString('ko-KR') + '원 × ' + R.ltcLabel
      },
      {
        key: 'employment', label: '고용보험', monthly: employment,
        basis: '보수월액(과세) ' + taxable.toLocaleString('ko-KR') + '원 × ' + (R.employmentEmployee * 100).toFixed(1) + '% (실업급여분)'
      },
      {
        key: 'incomeTax', label: '근로소득세', monthly: incomeTax,
        basis: '간이세액표 ' + tableLookup.value.toLocaleString('ko-KR') + '원' +
          (childCredit > 0 ? ' − 자녀세액공제 ' + childCredit.toLocaleString('ko-KR') + '원' : '') +
          (rate !== 1 ? ' × 원천징수 ' + Math.round(rate * 100) + '%' : '')
      },
      {
        key: 'localTax', label: '지방소득세', monthly: localTax,
        basis: '근로소득세의 10%'
      }
    ];

    var totalDeduction = items.reduce(function (s, it) { return s + it.monthly; }, 0);
    var monthlyNet = monthlyGross - totalDeduction;
    var annualNet = monthlyNet * 12;

    return {
      ok: true,
      errors: [],
      year: year,
      rates: R,
      payType: payType,
      amount: amount,
      monthlyGross: monthlyGross,
      monthlyNonTaxable: nonTaxable,
      monthlyTaxable: taxable,
      items: items,
      totalDeduction: totalDeduction,
      totalDeductionAnnual: totalDeduction * 12,
      monthlyNet: monthlyNet,
      annualNet: annualNet,
      annualGross: monthlyGross * 12,
      effectiveDeductionRate: monthlyGross > 0 ? (totalDeduction / monthlyGross) : 0,
      taxDetail: {
        familyCount: familyCount,
        childCount: childCount,
        withholdingRate: rate,
        tableBand: tableLookup.band,
        tableTax: tableLookup.value,
        childCredit: childCredit,
        taxAfterChild: taxAfterChild,
        incomeTax: incomeTax,
        localTax: localTax
      },
      notes: (function () {
        var n = [
          '매월 같은 급여를 받는다고 가정한 월 원천징수 기준이며, 상여·성과급 지급월에는 원천세가 달라집니다.',
          '근로소득세는 「소득세법 시행령」 별표 2 근로소득 간이세액표(2026.2.27. 개정)를 그대로 조회했습니다.',
          '연간 금액은 월 금액 × 12의 단순 합산입니다.'
        ];
        if (year === 2027) {
          n.unshift('2027년 기준은 확정·의결된 요율만 반영했습니다. 고용보험 실업급여 인상안(근로자 1.0%)은 법령 개정 전(미확정)이라 0.9%를 적용했고, 국민연금 기준소득월액 상·하한과 건강보험료 상·하한은 2026년 고시분을 준용했습니다.');
        } else {
          n.unshift('2026년 기준 4대보험 요율·국민연금 기준소득월액 상·하한(2026.7.1~2027.6.30)을 적용했습니다.');
        }
        return n;
      })()
    };
  }

  // ── 연봉 비교 (현재 vs 목표) ─────────────────────────────────
  function sumItems(res, keys) {
    return keys.reduce(function (s, k) {
      for (var i = 0; i < res.items.length; i++) if (res.items[i].key === k) return s + res.items[i].monthly;
      return s;
    }, 0);
  }

  /**
   * 현재 연봉과 목표 연봉의 세후 비교
   * - 같은 부양가족·자녀 수·원천징수 비율·기준 연도를 적용합니다.
   */
  function compareSalary(baseInput, targetInput) {
    var base = computeSalary(baseInput);
    var target = computeSalary(targetInput);
    if (!base.ok || !target.ok) {
      return {
        ok: false,
        errors: (base.errors || []).concat(target.errors || []),
        base: base, target: target
      };
    }
    var insKeys = ['pension', 'health', 'ltc', 'employment'];
    var bIns = sumItems(base, insKeys), tIns = sumItems(target, insKeys);
    var bTax = base.taxDetail.incomeTax + base.taxDetail.localTax;
    var tTax = target.taxDetail.incomeTax + target.taxDetail.localTax;
    var dMonthlyGross = target.monthlyGross - base.monthlyGross;
    var dMonthlyNet = target.monthlyNet - base.monthlyNet;
    return {
      ok: true,
      errors: [],
      base: base,
      target: target,
      delta: {
        monthlyGross: dMonthlyGross,
        annualGross: dMonthlyGross * 12,
        monthlyNet: dMonthlyNet,
        annualNet: dMonthlyNet * 12,
        insurance: tIns - bIns,
        tax: tTax - bTax,
        totalDeduction: target.totalDeduction - base.totalDeduction,
        netRetentionRate: dMonthlyGross > 0 ? dMonthlyNet / dMonthlyGross : null,
        baseInsurance: bIns,
        targetInsurance: tIns,
        baseTax: bTax,
        targetTax: tTax
      }
    };
  }

  /**
   * 같은 목표 연봉에서 월 비과세액만 바꿨을 때의 세후 효과
   */
  function nonTaxableScenario(baseInput, newNonTaxable) {
    var base = computeSalary(baseInput);
    var altInput = {};
    for (var k in baseInput) altInput[k] = baseInput[k];
    altInput.nonTaxable = newNonTaxable;
    var alt = computeSalary(altInput);
    if (!base.ok || !alt.ok) return { ok: false, errors: (base.errors || []).concat(alt.errors || []) };
    return {
      ok: true,
      base: base, alt: alt,
      deltaMonthlyNet: alt.monthlyNet - base.monthlyNet,
      deltaAnnualNet: (alt.monthlyNet - base.monthlyNet) * 12,
      deltaMonthlyDeduction: alt.totalDeduction - base.totalDeduction
    };
  }

  root.SalaryCalc = {
    RATES: RATES,
    LIMITS: LIMITS,
    floor10: floor10,
    floor1000: floor1000,
    lookupTable: lookupTable,
    childCreditFor: childCreditFor,
    computeSalary: computeSalary,
    compareSalary: compareSalary,
    nonTaxableScenario: nonTaxableScenario
  };
})(typeof window !== 'undefined' ? window : globalThis);
