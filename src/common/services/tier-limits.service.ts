import { Injectable, ForbiddenException } from '@nestjs/common';

export interface TierLimits {
  sendPerDay: number;
  receivePerDay: number;
  monthlyLimit: number;
  balanceCap: number;
}

const TIER_LIMITS: Record<number, TierLimits> = {
  1: { sendPerDay: 500, receivePerDay: 1000, monthlyLimit: 5000, balanceCap: 10000 },
  2: { sendPerDay: 5000, receivePerDay: 10000, monthlyLimit: 80000, balanceCap: 50000 },
  3: { sendPerDay: 20000, receivePerDay: 50000, monthlyLimit: 500000, balanceCap: Infinity },
};

@Injectable()
export class TierLimitsService {
  getLimits(tier: number): TierLimits {
    return TIER_LIMITS[tier] || TIER_LIMITS[1];
  }

  getAllTierLimits(): Record<number, TierLimits> {
    return TIER_LIMITS;
  }

  validateSend(tier: number, amount: number, dailySent: number, monthlySent: number): void {
    const limits = this.getLimits(tier);
    if (amount > limits.sendPerDay) {
      throw new ForbiddenException(
        `Single transaction exceeds Tier ${tier} daily send limit of ₵${limits.sendPerDay.toLocaleString()}`
      );
    }
    if (dailySent + amount > limits.sendPerDay) {
      throw new ForbiddenException(
        `Daily send limit of ₵${limits.sendPerDay.toLocaleString()} would be exceeded`
      );
    }
    if (monthlySent + amount > limits.monthlyLimit) {
      throw new ForbiddenException(
        `Monthly send limit of ₵${limits.monthlyLimit.toLocaleString()} would be exceeded`
      );
    }
  }

  validateBalance(tier: number, newBalance: number): void {
    const limits = this.getLimits(tier);
    if (limits.balanceCap !== Infinity && newBalance > limits.balanceCap) {
      throw new ForbiddenException(
        `Balance cap of ₵${limits.balanceCap.toLocaleString()} for Tier ${tier} would be exceeded`
      );
    }
  }

  getUsagePercentage(used: number, limit: number): number {
    if (limit === Infinity) return 0;
    return Math.round((used / limit) * 100);
  }
}
