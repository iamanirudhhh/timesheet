import type { OvertimePolicy, PayBreakdown } from "@shared/schema";

interface PolicyParams {
  policyId: string;
  policyName: string;
  ordinaryDailyHours: number;
  otBand1Hours: number;
  otBand1Multiplier: number;
  otBand2Multiplier: number;
  minShiftHours: number | null;
  roundingIncrement: number;
}

function parsePolicyParams(policy: OvertimePolicy): PolicyParams {
  return {
    policyId: policy.id,
    policyName: policy.policyName,
    ordinaryDailyHours: parseFloat(policy.ordinaryDailyHours),
    otBand1Hours: parseFloat(policy.otBand1Hours),
    otBand1Multiplier: parseFloat(policy.otBand1Multiplier),
    otBand2Multiplier: parseFloat(policy.otBand2Multiplier),
    minShiftHours: policy.minShiftHours ? parseFloat(policy.minShiftHours) : null,
    roundingIncrement: parseFloat(policy.roundingIncrement),
  };
}

function applyRounding(value: number, increment: number): number {
  if (increment <= 0) return value;
  return Math.round(value / increment) * increment;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function calculateDailyPayBreakdown(
  hoursWorked: number,
  baseRate: number,
  policy: OvertimePolicy
): PayBreakdown {
  const p = parsePolicyParams(policy);

  const recordedHours = hoursWorked;

  let payableHours = hoursWorked;
  if (p.minShiftHours !== null && hoursWorked > 0 && hoursWorked < p.minShiftHours) {
    payableHours = p.minShiftHours;
  }

  payableHours = applyRounding(payableHours, p.roundingIncrement);

  const ordinaryHours = round2(Math.min(payableHours, p.ordinaryDailyHours));
  const otHoursBand1 = round2(
    Math.min(Math.max(payableHours - p.ordinaryDailyHours, 0), p.otBand1Hours)
  );
  const otHoursBand2 = round2(
    Math.max(payableHours - (p.ordinaryDailyHours + p.otBand1Hours), 0)
  );

  const ordinaryPay = round2(ordinaryHours * baseRate);
  const otPayBand1 = round2(otHoursBand1 * baseRate * p.otBand1Multiplier);
  const otPayBand2 = round2(otHoursBand2 * baseRate * p.otBand2Multiplier);
  const totalPay = round2(ordinaryPay + otPayBand1 + otPayBand2);

  return {
    ordinaryHours,
    otHoursBand1,
    otHoursBand2,
    ordinaryPay,
    otPayBand1,
    otPayBand2,
    totalPay,
    payableHours: round2(payableHours),
    recordedHours: round2(recordedHours),
    policyApplied: {
      policyId: p.policyId,
      policyName: p.policyName,
      ordinaryDailyHours: p.ordinaryDailyHours,
      otBand1Hours: p.otBand1Hours,
      otBand1Multiplier: p.otBand1Multiplier,
      otBand2Multiplier: p.otBand2Multiplier,
      roundingIncrement: p.roundingIncrement,
    },
  };
}

export function calculateWeeklyPayBreakdown(
  dailyHours: number[],
  baseRate: number,
  policy: OvertimePolicy
): { daily: PayBreakdown[]; weekly: PayBreakdown } {
  const dailyBreakdowns = dailyHours.map((hours) =>
    calculateDailyPayBreakdown(hours, baseRate, policy)
  );

  const weekly: PayBreakdown = {
    ordinaryHours: round2(dailyBreakdowns.reduce((sum, d) => sum + d.ordinaryHours, 0)),
    otHoursBand1: round2(dailyBreakdowns.reduce((sum, d) => sum + d.otHoursBand1, 0)),
    otHoursBand2: round2(dailyBreakdowns.reduce((sum, d) => sum + d.otHoursBand2, 0)),
    ordinaryPay: round2(dailyBreakdowns.reduce((sum, d) => sum + d.ordinaryPay, 0)),
    otPayBand1: round2(dailyBreakdowns.reduce((sum, d) => sum + d.otPayBand1, 0)),
    otPayBand2: round2(dailyBreakdowns.reduce((sum, d) => sum + d.otPayBand2, 0)),
    totalPay: round2(dailyBreakdowns.reduce((sum, d) => sum + d.totalPay, 0)),
    payableHours: round2(dailyBreakdowns.reduce((sum, d) => sum + d.payableHours, 0)),
    recordedHours: round2(dailyBreakdowns.reduce((sum, d) => sum + d.recordedHours, 0)),
    policyApplied: dailyBreakdowns[0]?.policyApplied ?? parsePolicySnapshot(policy),
  };

  return { daily: dailyBreakdowns, weekly };
}

function parsePolicySnapshot(policy: OvertimePolicy) {
  const p = parsePolicyParams(policy);
  return {
    policyId: p.policyId,
    policyName: p.policyName,
    ordinaryDailyHours: p.ordinaryDailyHours,
    otBand1Hours: p.otBand1Hours,
    otBand1Multiplier: p.otBand1Multiplier,
    otBand2Multiplier: p.otBand2Multiplier,
    roundingIncrement: p.roundingIncrement,
  };
}
