// 115 年度（2026 所得／2027 年 5 月申報）台灣綜合所得稅＆股利 8.5%／28% 二擇一計算引擎
// 100% 純瀏覽器本機運作，零上傳，MIT License

export const TW_TAX_115 = {
  rocYear: 115,
  adIncomeYear: 2026,
  adFilingYear: 2027,
  exemptionGeneral: 101000,
  exemptionSenior70: 151500,
  stdDeductionSingle: 136000,
  stdDeductionMarried: 272000,
  salarySpecialCap: 227000,
  disabilityDeduction: 227000,
  rentSpecialCap: 180000,
  basicLivingPerPerson: 220000,
  dividendCreditRate: 0.085,
  dividendCreditCap: 80000,
  dividendSeparateRate: 0.28,
  brackets: [
    { cap: 610000, rate: 0.05, diff: 0 },
    { cap: 1380000, rate: 0.12, diff: 42700 },
    { cap: 2770000, rate: 0.20, diff: 153100 },
    { cap: 5190000, rate: 0.30, diff: 430100 },
    { cap: Infinity, rate: 0.40, diff: 949100 },
  ],
};

function pos(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function computeTwBracketTax(netIncome) {
  const n = Math.max(0, Math.round(netIncome));
  for (const b of TW_TAX_115.brackets) {
    if (n <= b.cap) {
      return {
        tax: Math.max(0, Math.round(n * b.rate - b.diff)),
        rate: b.rate,
        ratePct: Math.round(b.rate * 100),
        diff: b.diff,
      };
    }
  }
  const last = TW_TAX_115.brackets[TW_TAX_115.brackets.length - 1];
  return {
    tax: Math.max(0, Math.round(n * last.rate - last.diff)),
    rate: last.rate,
    ratePct: Math.round(last.rate * 100),
    diff: last.diff,
  };
}

/**
 * 計算單一方案（合併計稅 或 28% 分開計稅），自動處理：
 * - 免稅額（一般 101,000 / 70 歲以上 151,500）
 * - 標準或列舉扣除額（擇優）
 * - 薪資特別扣除額（每人上限 227,000，不超過本人薪資）
 * - 房屋租金特別扣除額（上限 180,000，含 20% 級距排富與 28% 股利分開計稅排富）
 * - 納保法基本生活費差額（每人 220,000）
 */
function evaluateMode(input, mode) {
  const isMarried = Boolean(input.isMarried);
  const salarySelf = pos(input.salarySelf);
  const salarySpouse = isMarried ? pos(input.salarySpouse) : 0;
  const freelanceNetIncome = pos(input.freelanceNetIncome); // 執行業務扣除費用後淨所得或其他應稅所得
  const dividendIncome = pos(input.dividendIncome);
  const pensionSelfContrib = pos(input.pensionSelfContrib); // 勞退自提 6%（不計入薪資所得總額，若輸入為未扣除前薪資則減除）
  const alreadySubtractedPension = Boolean(input.alreadySubtractedPension);

  const generalDependents = Math.max(0, Math.floor(pos(input.generalDependents)));
  const seniorDependents = Math.max(0, Math.floor(pos(input.seniorDependents)));
  const disabilityCount = Math.max(0, Math.floor(pos(input.disabilityCount)));
  const itemizedDeduction = pos(input.itemizedDeduction);
  const annualRentPaid = pos(input.annualRentPaid);
  const savingsInterestDeduction = Math.min(270000, pos(input.savingsInterestDeduction));
  const otherSpecialForBasicLiving = pos(input.otherSpecialForBasicLiving); // 幼兒學前／長照／教育學費等

  const selfCount = isMarried ? 2 : 1;
  const householdCount = selfCount + generalDependents + seniorDependents;

  const effectiveSalarySelf = alreadySubtractedPension
    ? salarySelf
    : Math.max(0, salarySelf - pensionSelfContrib);
  const totalSalary = effectiveSalarySelf + salarySpouse;

  const exemptionTotal =
    (selfCount + generalDependents) * TW_TAX_115.exemptionGeneral +
    seniorDependents * TW_TAX_115.exemptionSenior70;

  const stdDeduction = isMarried ? TW_TAX_115.stdDeductionMarried : TW_TAX_115.stdDeductionSingle;
  const generalDeduction = Math.max(stdDeduction, itemizedDeduction);
  const usedItemized = itemizedDeduction > stdDeduction;

  const salaryDedSelf = Math.min(effectiveSalarySelf, TW_TAX_115.salarySpecialCap);
  const salaryDedSpouse = isMarried ? Math.min(salarySpouse, TW_TAX_115.salarySpecialCap) : 0;
  const salaryDeductionTotal = salaryDedSelf + salaryDedSpouse;
  const disabilityTotal = disabilityCount * TW_TAX_115.disabilityDeduction;

  // 綜合所得總額（合併計稅含股利；28% 分開計稅不含股利）
  const grossNonDividend = totalSalary + freelanceNetIncome;
  const grossForProgressive = mode === 'combined' ? grossNonDividend + dividendIncome : grossNonDividend;

  // 計算租金特別扣除額（含排富檢核）
  // 排富條件：1) 選股利 28% 分開計稅 → 排除；2) 不含租金扣除時邊際稅率已達 20% 以上 → 排除（實務亦檢核含租金後適用稅率，依所得稅法第 17 條以減除後適用稅率 < 20% 為準）
  const rawRentCap = Math.min(annualRentPaid, TW_TAX_115.rentSpecialCap);

  function computeWithRent(rentAllowed) {
    const basicLivingTotal = householdCount * TW_TAX_115.basicLivingPerPerson;
    // 納保法基本生活費比較基礎 = 免稅額 + 一般扣除額 + 儲蓄投資 + 身障 + 幼兒/教育/長照 + 房屋租金特別扣除額（不含薪資特別扣除額）
    const basicCompareBase =
      exemptionTotal +
      generalDeduction +
      savingsInterestDeduction +
      disabilityTotal +
      otherSpecialForBasicLiving +
      rentAllowed;
    const basicLivingDiff = Math.max(0, basicLivingTotal - basicCompareBase);

    const totalDeductions =
      exemptionTotal +
      generalDeduction +
      salaryDeductionTotal +
      disabilityTotal +
      savingsInterestDeduction +
      otherSpecialForBasicLiving +
      rentAllowed +
      basicLivingDiff;

    const netIncome = Math.max(0, grossForProgressive - totalDeductions);
    const bracket = computeTwBracketTax(netIncome);
    return { basicLivingTotal, basicLivingDiff, totalDeductions, netIncome, bracket };
  }

  let rentDeduction = 0;
  let rentExcludedReason = '';

  if (rawRentCap > 0) {
    if (mode === 'separate28') {
      rentDeduction = 0;
      rentExcludedReason = '選股利 28% 分開計稅依規定不適用租金特別扣除額';
    } else {
      const trial = computeWithRent(rawRentCap);
      if (trial.bracket.rate >= 0.20) {
        rentDeduction = 0;
        rentExcludedReason = `適用稅率達 ${trial.bracket.ratePct}%（觸及 20% 排富條款）`;
      } else {
        rentDeduction = rawRentCap;
      }
    }
  }

  const fin = computeWithRent(rentDeduction);

  let dividendCredit = 0;
  let separateDividendTax = 0;
  let finalTaxPayable = 0; // 正數為應補繳稅額；負數代表可退稅！

  if (mode === 'combined') {
    dividendCredit = Math.min(
      TW_TAX_115.dividendCreditCap,
      Math.round(dividendIncome * TW_TAX_115.dividendCreditRate)
    );
    finalTaxPayable = fin.bracket.tax - dividendCredit;
  } else {
    separateDividendTax = Math.round(dividendIncome * TW_TAX_115.dividendSeparateRate);
    finalTaxPayable = fin.bracket.tax + separateDividendTax;
  }

  const totalHouseholdIncome = grossNonDividend + dividendIncome;
  const effectiveRatePct = totalHouseholdIncome > 0
    ? (finalTaxPayable / totalHouseholdIncome) * 100
    : 0;

  return {
    mode,
    householdCount,
    totalHouseholdIncome,
    grossForProgressive,
    exemptionTotal,
    generalDeduction,
    usedItemized,
    salaryDeductionTotal,
    disabilityTotal,
    rentDeduction,
    rentExcludedReason,
    basicLivingTotal: fin.basicLivingTotal,
    basicLivingDiff: fin.basicLivingDiff,
    totalDeductions: fin.totalDeductions,
    netIncome: fin.netIncome,
    marginalRatePct: fin.bracket.ratePct,
    progressiveTax: fin.bracket.tax,
    dividendCredit,
    separateDividendTax,
    finalTaxPayable,
    effectiveRatePct,
  };
}

export function calculateTaiwanIncomeTax(input) {
  const combined = evaluateMode(input, 'combined');
  const separate28 = evaluateMode(input, 'separate28');

  const dividendIncome = pos(input.dividendIncome);
  let recommendedMode = 'combined';
  if (dividendIncome > 0 && separate28.finalTaxPayable < combined.finalTaxPayable) {
    recommendedMode = 'separate28';
  }
  const best = recommendedMode === 'combined' ? combined : separate28;
  const alt = recommendedMode === 'combined' ? separate28 : combined;
  const dividendStrategySavings = Math.max(0, alt.finalTaxPayable - best.finalTaxPayable);

  // 計算勞退自提 6% 節稅額（與 0 自提比較）
  const pensionContrib = pos(input.pensionSelfContrib);
  let pensionTaxSavings = 0;
  if (pensionContrib > 0 && !input.alreadySubtractedPension) {
    const noPension = evaluateMode({ ...input, pensionSelfContrib: 0 }, recommendedMode);
    pensionTaxSavings = Math.max(0, noPension.finalTaxPayable - best.finalTaxPayable);
  }

  return {
    combined,
    separate28,
    recommendedMode,
    best,
    dividendStrategySavings,
    pensionTaxSavings,
    taxFreeThresholdSingle: TW_TAX_115.exemptionGeneral + TW_TAX_115.stdDeductionSingle + TW_TAX_115.salarySpecialCap,
    taxFreeThresholdSingleWithRent:
      TW_TAX_115.exemptionGeneral + TW_TAX_115.stdDeductionSingle + TW_TAX_115.salarySpecialCap + TW_TAX_115.rentSpecialCap,
  };
}

export function buildTaxSummaryText(res) {
  const fmt = (n) => `NT$${Math.round(n).toLocaleString('zh-TW')}`;
  const b = res.best;
  const label = b.finalTaxPayable < 0
    ? `預估可退稅 ${fmt(Math.abs(b.finalTaxPayable))}`
    : `預估應納稅額 ${fmt(b.finalTaxPayable)}`;
  const modeName = res.recommendedMode === 'combined' ? '股利合併計稅（8.5% 抵減）' : '股利 28% 分開計稅';
  return [
    `【115 年度（2027 年 5 月報稅）台灣綜所稅試算摘要】`,
    `家戶總所得：${fmt(b.totalHouseholdIncome)}（申報人數 ${b.householdCount} 人）`,
    `最佳申報方式：${modeName}（較另一方案省 ${fmt(res.dividendStrategySavings)}）`,
    `免稅額：${fmt(b.exemptionTotal)}｜一般扣除額：${fmt(b.generalDeduction)}｜薪資特扣：${fmt(b.salaryDeductionTotal)}`,
    `租金特扣：${fmt(b.rentDeduction)}${b.rentExcludedReason ? `（${b.rentExcludedReason}）` : ''}｜基本生活費差額：${fmt(b.basicLivingDiff)}`,
    `綜合所得淨額：${fmt(b.netIncome)}（適用級距 ${b.marginalRatePct}%）`,
    `試算結果：${label}（實質稅率 ${b.effectiveRatePct.toFixed(2)}%）`,
    `免費純本機計算機：https://wei1212wei.github.io/tw-income-tax-calc/`,
  ].join('\n');
}
