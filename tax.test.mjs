import test from 'node:test';
import assert from 'node:assert/strict';
import { TW_TAX_115, calculateTaiwanIncomeTax, buildTaxSummaryText } from './tax.js';

test('single renter with ETF dividends in 5% bracket gets net tax REFUND from 8.5% dividend credit', () => {
  const res = calculateTaiwanIncomeTax({
    isMarried: false,
    salarySelf: 650000,
    dividendIncome: 120000,
    annualRentPaid: 144000,
  });
  // Total = 770,000; Deductions = 101,000 + 136,000 + 227,000 + 144,000 = 608,000
  // Net = 162,000 -> 5% tax = 8,100; 8.5% credit = 10,200 -> Refund NT$2,100!
  assert.equal(res.recommendedMode, 'combined');
  assert.equal(res.combined.rentDeduction, 144000);
  assert.equal(res.combined.netIncome, 162000);
  assert.equal(res.combined.progressiveTax, 8100);
  assert.equal(res.combined.dividendCredit, 10200);
  assert.equal(res.combined.finalTaxPayable, -2100);
  assert.ok(res.dividendStrategySavings > 30000);
});

test('high-income earner (40% bracket) wins with 28% separate dividend tax AND rent special deduction is excluded', () => {
  const res = calculateTaiwanIncomeTax({
    isMarried: false,
    salarySelf: 6200000,
    dividendIncome: 1500000,
    annualRentPaid: 180000,
  });
  assert.equal(res.recommendedMode, 'separate28');
  // Both modes exclude rent (combined is 40% >= 20%, separate28 excludes rent by rule)
  assert.equal(res.combined.rentDeduction, 0);
  assert.equal(res.separate28.rentDeduction, 0);
  // 28% on 1.5M = 420,000 vs 40% on 1.5M - 80k cap = 520,000 -> saves 100,000
  assert.equal(res.dividendStrategySavings, 100000);
});

test('household basic living expense difference applies cleanly for multi-dependent family', () => {
  const res = calculateTaiwanIncomeTax({
    isMarried: true,
    salarySelf: 1000000,
    salarySpouse: 0,
    generalDependents: 2, // 4 people total -> basic living = 4 * 220,000 = 880,000
    // Exemptions = 4 * 101,000 = 404,000; std ded = 272,000 -> compare base = 676,000 -> diff = 204,000
  });
  assert.equal(res.combined.basicLivingTotal, 880000);
  assert.equal(res.combined.basicLivingDiff, 204000);
  assert.equal(res.taxFreeThresholdSingle, 464000);
  assert.equal(res.taxFreeThresholdSingleWithRent, 644000);
  const txt = buildTaxSummaryText(res);
  assert.ok(txt.includes('115 年度'));
});
