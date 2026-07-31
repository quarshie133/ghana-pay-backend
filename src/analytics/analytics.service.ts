import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In, MoreThanOrEqual } from 'typeorm';
import { Transaction, TransactionType, TransactionStatus } from '../transactions/entities/transaction.entity';
import { SavingsGoal } from './entities/savings-goal.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { CacheService } from '../redis/cache.service';
import { CACHE_KEYS, CACHE_TTL } from '../redis/redis.constants';

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(Transaction) private transactionRepo: Repository<Transaction>,
    @InjectRepository(SavingsGoal) private savingsGoalRepo: Repository<SavingsGoal>,
    @InjectRepository(Wallet) private walletRepo: Repository<Wallet>,
    private cacheService: CacheService,
  ) {}

  async getSummary(userId: string) {
    return this.cacheService.getOrSet(
      CACHE_KEYS.analyticsSummary(userId),
      async () => {
        const wallet = await this.walletRepo.findOne({ where: { userId } });
        const now = new Date();
        const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);

        const monthlySpent = await this.transactionRepo
          .createQueryBuilder('tx')
          .select('SUM(tx.amount)', 'total')
          .where('tx.userId = :userId', { userId })
          .andWhere('tx.status = :status', { status: TransactionStatus.COMPLETED })
          .andWhere('tx.type IN (:...types)', { types: [TransactionType.SENT, TransactionType.BILL, TransactionType.AIRTIME, TransactionType.WITHDRAWAL] })
          .andWhere('tx.createdAt >= :date', { date: firstDayOfMonth })
          .getRawOne();

        const monthlyReceived = await this.transactionRepo
          .createQueryBuilder('tx')
          .select('SUM(tx.amount)', 'total')
          .where('tx.userId = :userId', { userId })
          .andWhere('tx.status = :status', { status: TransactionStatus.COMPLETED })
          .andWhere('tx.type IN (:...types)', { types: [TransactionType.RECEIVED, TransactionType.TOPUP] })
          .andWhere('tx.createdAt >= :date', { date: firstDayOfMonth })
          .getRawOne();

        const sentToday = await this.transactionRepo
          .createQueryBuilder('tx')
          .select('SUM(tx.amount)', 'total')
          .where('tx.userId = :userId', { userId })
          .andWhere('tx.status = :status', { status: TransactionStatus.COMPLETED })
          .andWhere('tx.type IN (:...types)', { types: [TransactionType.SENT, TransactionType.BILL, TransactionType.AIRTIME, TransactionType.WITHDRAWAL] })
          .andWhere('tx.createdAt >= :date', { date: startOfToday })
          .getRawOne();

        const receivedToday = await this.transactionRepo
          .createQueryBuilder('tx')
          .select('SUM(tx.amount)', 'total')
          .where('tx.userId = :userId', { userId })
          .andWhere('tx.status = :status', { status: TransactionStatus.COMPLETED })
          .andWhere('tx.type IN (:...types)', { types: [TransactionType.RECEIVED, TransactionType.TOPUP] })
          .andWhere('tx.createdAt >= :date', { date: startOfToday })
          .getRawOne();

        const largestExpense = await this.transactionRepo
          .createQueryBuilder('tx')
          .select('MAX(tx.amount)', 'maxAmount')
          .where('tx.userId = :userId', { userId })
          .andWhere('tx.status = :status', { status: TransactionStatus.COMPLETED })
          .andWhere('tx.type IN (:...types)', { types: [TransactionType.SENT, TransactionType.BILL, TransactionType.AIRTIME, TransactionType.WITHDRAWAL] })
          .andWhere('tx.createdAt >= :date', { date: firstDayOfMonth })
          .getRawOne();

        const goalsSum = await this.savingsGoalRepo
          .createQueryBuilder('sg')
          .select('SUM(sg.savedAmount)', 'total')
          .where('sg.userId = :userId', { userId })
          .andWhere('sg.isActive = true')
          .getRawOne();

        const activeGoalsCount = await this.savingsGoalRepo.count({ where: { userId, isActive: true } });

        return {
          balance: wallet ? Number(wallet.balance) : 0,
          monthlySpent: Number(monthlySpent.total || 0),
          monthlyReceived: Number(monthlyReceived.total || 0),
          sentToday: Number(sentToday.total || 0),
          receivedToday: Number(receivedToday.total || 0),
          savedThisMonth: Number(goalsSum.total || 0),
          largestExpense: Number(largestExpense.maxAmount || 0),
          activeGoals: activeGoalsCount,
        };
      },
      CACHE_TTL.ANALYTICS_SUMMARY,
    );
  }

  async getWeeklyData(userId: string) {
    return this.cacheService.getOrSet(
      CACHE_KEYS.analyticsTrends(userId, 'weekly'),
      async () => {
        const now = new Date();
        const currentYear = now.getFullYear();
        const currentMonth = now.getMonth();

        const startOfCurrentMonth = new Date(currentYear, currentMonth, 1);
        const endOfCurrentMonth = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999);

        const startOfPrevMonth = new Date(currentYear, currentMonth - 1, 1);
        const endOfPrevMonth = new Date(currentYear, currentMonth, 0, 23, 59, 59, 999);

        const currentMonthTxs = await this.transactionRepo.find({
          where: {
            userId,
            status: TransactionStatus.COMPLETED,
            createdAt: Between(startOfCurrentMonth, endOfCurrentMonth),
            type: In([TransactionType.SENT, TransactionType.BILL, TransactionType.AIRTIME, TransactionType.WITHDRAWAL]),
          }
        });

        const prevMonthTxs = await this.transactionRepo.find({
          where: {
            userId,
            status: TransactionStatus.COMPLETED,
            createdAt: Between(startOfPrevMonth, endOfPrevMonth),
            type: In([TransactionType.SENT, TransactionType.BILL, TransactionType.AIRTIME, TransactionType.WITHDRAWAL]),
          }
        });

        const getWeekIndex = (date: Date) => {
          const day = date.getDate();
          if (day <= 7) return 0;
          if (day <= 14) return 1;
          if (day <= 21) return 2;
          return 3;
        };

        const monthName = now.toLocaleString('default', { month: 'short' });

        const weeks = [
          { name: `${monthName} 1-7`, amount: 0, prev: 0 },
          { name: `${monthName} 8-14`, amount: 0, prev: 0 },
          { name: `${monthName} 15-21`, amount: 0, prev: 0 },
          { name: `${monthName} 22-${endOfCurrentMonth.getDate()}`, amount: 0, prev: 0 },
        ];

        for (const tx of currentMonthTxs) {
          const idx = getWeekIndex(tx.createdAt);
          weeks[idx].amount += Number(tx.amount);
        }

        for (const tx of prevMonthTxs) {
          const idx = getWeekIndex(tx.createdAt);
          weeks[idx].prev += Number(tx.amount);
        }

        return weeks.map(w => ({
          week: w.name,
          amount: Math.round(w.amount),
          prev: Math.round(w.prev),
        }));
      },
      CACHE_TTL.ANALYTICS_TRENDS,
    );
  }

  async getCategories(userId: string) {
    return this.cacheService.getOrSet(
      CACHE_KEYS.analyticsCategory(userId, 'current-month'),
      async () => {
        const now = new Date();
        const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        const txs = await this.transactionRepo.find({
          where: {
            userId,
            status: TransactionStatus.COMPLETED,
            createdAt: MoreThanOrEqual(startOfCurrentMonth),
            type: In([TransactionType.SENT, TransactionType.BILL, TransactionType.AIRTIME, TransactionType.WITHDRAWAL]),
          }
        });

        const categorySums = {
          'Food & Dining': 0,
          'Utilities': 0,
          'Transport': 0,
          'Shopping': 0,
          'Other': 0,
        };

        let total = 0;
        for (const tx of txs) {
          const amount = Number(tx.amount);
          total += amount;

          if (tx.type === TransactionType.BILL) {
            categorySums['Utilities'] += amount;
          } else if (tx.type === TransactionType.AIRTIME) {
            categorySums['Transport'] += amount;
          } else if (tx.recipientName && tx.recipientName.toLowerCase().includes('grocery')) {
            categorySums['Food & Dining'] += amount;
          } else if (tx.recipientName && tx.recipientName.toLowerCase().includes('mall')) {
            categorySums['Shopping'] += amount;
          } else if (tx.note && tx.note.toLowerCase().includes('rent')) {
            categorySums['Utilities'] += amount;
          } else {
            categorySums['Other'] += amount;
          }
        }

        const colors = {
          'Food & Dining': '#E67E22',
          'Utilities': '#cea62c',
          'Transport': '#1E7B9E',
          'Shopping': '#8E44AD',
          'Other': '#777682',
        };

        return Object.keys(categorySums).map(name => {
          const val = categorySums[name];
          const pct = total > 0 ? Math.round((val / total) * 100) : 0;
          return {
            name,
            pct,
            amount: Math.round(val),
            color: colors[name],
          };
        });
      },
      CACHE_TTL.ANALYTICS_TRENDS,
    );
  }

  async getPaymentMethods(userId: string) {
    const now = new Date();
    const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const txs = await this.transactionRepo.find({
      where: {
        userId,
        status: TransactionStatus.COMPLETED,
        createdAt: MoreThanOrEqual(startOfCurrentMonth),
        type: In([TransactionType.SENT, TransactionType.BILL, TransactionType.AIRTIME, TransactionType.WITHDRAWAL]),
      }
    });

    const methodSums = {
      'GhanaPay': 0,
      'MTN MoMo': 0,
      'Vodafone Cash': 0,
      'Bank': 0,
    };

    let total = 0;
    for (const tx of txs) {
      const amount = Number(tx.amount);
      total += amount;

      const method = tx.method || '';
      if (method.includes('GhanaPay')) {
        methodSums['GhanaPay'] += amount;
      } else if (method.includes('MTN')) {
        methodSums['MTN MoMo'] += amount;
      } else if (method.includes('Vodafone') || method.includes('Telecel')) {
        methodSums['Vodafone Cash'] += amount;
      } else {
        methodSums['Bank'] += amount;
      }
    }

    const bgClasses = {
      'GhanaPay': 'bg-primary',
      'MTN MoMo': 'bg-tertiary-container',
      'Vodafone Cash': 'bg-surface-tint',
      'Bank': 'bg-outline',
    };

    return Object.keys(methodSums).map(label => {
      const val = methodSums[label];
      const pct = total > 0 ? Math.round((val / total) * 100) : 0;
      return {
        label,
        pct,
        amount: Math.round(val),
        bgClass: bgClasses[label],
      };
    });
  }

  async getSavingsGoals(userId: string) {
    return this.savingsGoalRepo.find({ where: { userId } });
  }

  async createSavingsGoal(userId: string, data: Partial<SavingsGoal>) {
    const goal = this.savingsGoalRepo.create({
      userId,
      name: data.name,
      targetAmount: data.targetAmount,
      targetDate: data.targetDate ? new Date(data.targetDate) : undefined,
      icon: data.icon,
      savedAmount: 0,
      isActive: true,
    });
    return this.savingsGoalRepo.save(goal);
  }

  // --- MERCHANT ANALYTICS ---
  async getMerchantSummary(userId: string) {
    const wallet = await this.walletRepo.findOne({ where: { userId } });
    const now = new Date();
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const totalSales = await this.transactionRepo
      .createQueryBuilder('tx')
      .select('SUM(tx.amount)', 'total')
      .where('tx.userId = :userId', { userId })
      .andWhere('tx.type = :type', { type: TransactionType.RECEIVED })
      .andWhere('tx.status = :status', { status: TransactionStatus.COMPLETED })
      .andWhere('tx.createdAt >= :date', { date: firstDayOfMonth })
      .getRawOne();

    const salesToday = await this.transactionRepo
      .createQueryBuilder('tx')
      .select('SUM(tx.amount)', 'total')
      .where('tx.userId = :userId', { userId })
      .andWhere('tx.type = :type', { type: TransactionType.RECEIVED })
      .andWhere('tx.status = :status', { status: TransactionStatus.COMPLETED })
      .andWhere('tx.createdAt >= :date', { date: startOfToday })
      .getRawOne();

    const txCount = await this.transactionRepo
      .createQueryBuilder('tx')
      .select('COUNT(tx.id)', 'count')
      .where('tx.userId = :userId', { userId })
      .andWhere('tx.type = :type', { type: TransactionType.RECEIVED })
      .andWhere('tx.status = :status', { status: TransactionStatus.COMPLETED })
      .andWhere('tx.createdAt >= :date', { date: firstDayOfMonth })
      .getRawOne();

    const count = Number(txCount.count || 0);
    const sales = Number(totalSales.total || 0);
    const avgValue = count > 0 ? sales / count : 0;

    return {
      balance: wallet ? Number(wallet.balance) : 0,
      totalSales: sales,
      salesToday: Number(salesToday.total || 0),
      transactionCount: count,
      avgTransactionValue: avgValue,
    };
  }

  async getMerchantWeekly(userId: string) {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const startOfCurrentMonth = new Date(currentYear, currentMonth, 1);
    const endOfCurrentMonth = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999);

    const startOfPrevMonth = new Date(currentYear, currentMonth - 1, 1);
    const endOfPrevMonth = new Date(currentYear, currentMonth, 0, 23, 59, 59, 999);

    const currentMonthSales = await this.transactionRepo.find({
      where: {
        userId,
        status: TransactionStatus.COMPLETED,
        createdAt: Between(startOfCurrentMonth, endOfCurrentMonth),
        type: TransactionType.RECEIVED,
      }
    });

    const prevMonthSales = await this.transactionRepo.find({
      where: {
        userId,
        status: TransactionStatus.COMPLETED,
        createdAt: Between(startOfPrevMonth, endOfPrevMonth),
        type: TransactionType.RECEIVED,
      }
    });

    const getWeekIndex = (date: Date) => {
      const day = date.getDate();
      if (day <= 7) return 0;
      if (day <= 14) return 1;
      if (day <= 21) return 2;
      return 3;
    };

    const monthName = now.toLocaleString('default', { month: 'short' });

    const weeks = [
      { name: `${monthName} 1-7`, amount: 0, prev: 0 },
      { name: `${monthName} 8-14`, amount: 0, prev: 0 },
      { name: `${monthName} 15-21`, amount: 0, prev: 0 },
      { name: `${monthName} 22-${endOfCurrentMonth.getDate()}`, amount: 0, prev: 0 },
    ];

    for (const tx of currentMonthSales) {
      const idx = getWeekIndex(tx.createdAt);
      weeks[idx].amount += Number(tx.amount);
    }

    for (const tx of prevMonthSales) {
      const idx = getWeekIndex(tx.createdAt);
      weeks[idx].prev += Number(tx.amount);
    }

    return weeks.map(w => ({
      week: w.name,
      amount: Math.round(w.amount),
      prev: Math.round(w.prev),
    }));
  }

  async getMerchantPaymentMethods(userId: string) {
    return this.getPaymentMethods(userId);
  }

  async getAiResponse(userId: string, message: string) {
    const summary = await this.getSummary(userId);
    const categories = await this.getCategories(userId);
    const goals = await this.getSavingsGoals(userId);
    const recent = await this.transactionRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 10,
    });

    const categoryText = categories.map(c => `- ${c.name}: ₵${c.amount} (${c.pct}%)`).join('\n');
    const goalsText = goals.map(g => `- ${g.name}: Saved ₵${g.savedAmount} / Target ₵${g.targetAmount} (Active: ${g.isActive})`).join('\n');
    const txText = recent.map(t => `- [${t.createdAt.toLocaleDateString()}] ${t.type.toUpperCase()} ₵${t.amount} to/from ${t.recipientName || 'N/A'} (Status: ${t.status}, Note: ${t.note || 'None'})`).join('\n');

    const prompt = `You are GhanaPay AI, an advanced personal financial assistant.
You are talking to Kwame Simple. Below is their financial data from the live database:
- Wallet Balance: ₵${summary.balance}
- Monthly Income (Received): ₵${summary.monthlyReceived}
- Monthly Expenses (Spent): ₵${summary.monthlySpent}
- Spending by Category:
${categoryText || 'No spending logged.'}
- Savings Goals:
${goalsText || 'No savings goals set.'}
- Recent Transaction History (up to 10):
${txText || 'No transaction records.'}

Answer the user's question or command accurately, concisely, and helpfully.
If they ask for a budget recommendation, propose a breakdown like 50/30/20 based on their actual monthly income.
If they ask for spending summaries, provide a clear, categorized view and highlight any unusual or high expenses.
Always use Ghana Cedis (₵) as the currency. Keep your response engaging and formatted in clear markdown.

User question/command: "${message}"`;

    const apiKey = process.env.GEMINI_API_KEY || process.env.AI_API_KEY;
    if (apiKey) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
            }),
          }
        );
        const result = await response.json();
        const text = result?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          return { success: true, response: text };
        }
      } catch (err) {
        console.error('Gemini API call failed, falling back to local analysis...', err);
      }
    }

    const msg = message.toLowerCase();
    let reply = '';

    if (msg.includes('budget') || msg.includes('recommend') || msg.includes('plan')) {
      const income = summary.monthlyReceived || 1000;
      const needs = Math.round(income * 0.5);
      const wants = Math.round(income * 0.3);
      const savings = Math.round(income * 0.2);

      reply = `### GhanaPay AI Budget Plan Recommendation 📊
Based on your monthly income of **₵${summary.monthlyReceived.toLocaleString()}**, here is a recommended **50/30/20 budget plan**:

1. **Needs (50%)**: **₵${needs.toLocaleString()}**
   - Use this for essential bills, utilities, and grocery payments.
   - *Current status*: Your utilities and essential spending this month is **₵${summary.monthlySpent.toLocaleString()}**.
2. **Wants (30%)**: **₵${wants.toLocaleString()}**
   - Use this for shopping, dining, and other leisure expenses.
3. **Savings & Debt (20%)**: **₵${savings.toLocaleString()}**
   - Use this to fund your savings goals and pay down any loans.
   - *Recommendation*: Allocate **₵${savings.toLocaleString()}** into your active savings goals!`;
    } 
    else if (msg.includes('spending') || msg.includes('summarize') || msg.includes('expense') || msg.includes('spent')) {
      reply = `### Your Spending Summary This Month 💸
This month you spent **₵${summary.monthlySpent.toLocaleString()}** across various categories.

Here is the breakdown:
${categories.length > 0 ? categories.map(c => `- **${c.name}**: ₵${c.amount.toLocaleString()} (${c.pct}%)`).join('\n') : '- No categorizable spending logged.'}

- **Largest Single Expense**: ₵${summary.largestExpense.toLocaleString()}
- **Net Cash Flow**: ₵${(summary.monthlyReceived - summary.monthlySpent).toLocaleString()} ${(summary.monthlyReceived >= summary.monthlySpent ? '📈 (Positive)' : '📉 (Negative)')}`;
    }
    else if (msg.includes('saving') || msg.includes('goal') || msg.includes('insight')) {
      if (goals.length === 0) {
        reply = `### Savings Insights 💡
You do not have any active savings goals currently. Setting a goal is the best way to build financial security.
You can create a new savings goal directly from the dashboard! Let's get started on saving for emergency funds or future purchases.`;
      } else {
        const goalList = goals.map(g => {
          const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100)) : 0;
          return `- **${g.name}**: Saved **₵${g.savedAmount.toLocaleString()}** of **₵${g.targetAmount.toLocaleString()}** (${pct}% complete)`;
        }).join('\n');

        reply = `### Savings Goals & Insights 🎯
Here is your active savings goals status:
${goalList}

**GhanaPay Actionable Tips**:
- Set up automated transfers on your payday to consistently build your goal balances.
- Your wallet balance of **₵${summary.balance.toLocaleString()}** could be swept into your goals to boost your completion velocity!`;
      }
    }
    else {
      reply = `### Hello from GhanaPay AI Assistant! 👋
I am your transaction-aware financial assistant. Here is your current account status at a glance:

- **Wallet Balance**: ₵${summary.balance.toLocaleString()}
- **Monthly Income**: ₵${summary.monthlyReceived.toLocaleString()}
- **Monthly Expenses**: ₵${summary.monthlySpent.toLocaleString()}

*Try asking me questions like:*
- *"Suggest a budget plan"*
- *"Summarize my spending"*
- *"How are my savings goals doing?"*`;
    }

    return { success: true, response: reply };
  }

  /**
   * Invalidate all cached analytics data for a user.
   * Called by the AnalyticsProcessor after a transaction is completed.
   */
  async invalidateCache(userId: string): Promise<void> {
    await Promise.all([
      this.cacheService.del(CACHE_KEYS.analyticsSummary(userId)),
      this.cacheService.invalidatePattern(`ghanapay:analytics:trends:${userId}:*`),
      this.cacheService.invalidatePattern(`ghanapay:analytics:category:${userId}:*`),
    ]);
  }
}
