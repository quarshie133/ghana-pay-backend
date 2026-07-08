import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transaction, TransactionType } from '../transactions/entities/transaction.entity';
import { SavingsGoal } from './entities/savings-goal.entity';
import { Wallet } from '../wallet/entities/wallet.entity';

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(Transaction) private transactionRepo: Repository<Transaction>,
    @InjectRepository(SavingsGoal) private savingsGoalRepo: Repository<SavingsGoal>,
    @InjectRepository(Wallet) private walletRepo: Repository<Wallet>,
  ) {}

  async getSummary(userId: string) {
    const wallet = await this.walletRepo.findOne({ where: { userId } });
    const now = new Date();
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const monthlySpent = await this.transactionRepo
      .createQueryBuilder('tx')
      .select('SUM(tx.amount)', 'total')
      .where('tx.userId = :userId', { userId })
      .andWhere('tx.type IN (:...types)', { types: [TransactionType.SENT, TransactionType.BILL, TransactionType.AIRTIME, TransactionType.WITHDRAWAL] })
      .andWhere('tx.createdAt >= :date', { date: firstDayOfMonth })
      .getRawOne();

    const monthlyReceived = await this.transactionRepo
      .createQueryBuilder('tx')
      .select('SUM(tx.amount)', 'total')
      .where('tx.userId = :userId', { userId })
      .andWhere('tx.type IN (:...types)', { types: [TransactionType.RECEIVED, TransactionType.TOPUP] })
      .andWhere('tx.createdAt >= :date', { date: firstDayOfMonth })
      .getRawOne();

    return {
      balance: wallet ? Number(wallet.balance) : 0,
      monthlySpent: Number(monthlySpent.total || 0),
      monthlyReceived: Number(monthlyReceived.total || 0),
      activeGoals: await this.savingsGoalRepo.count({ where: { userId, isActive: true } }),
    };
  }

  async getWeeklyData(userId: string) {
    // Generate mock weekly data for the chart, a real app would aggregate via GROUP BY
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return days.map(day => ({
      name: day,
      in: Math.floor(Math.random() * 500),
      out: Math.floor(Math.random() * 300),
    }));
  }

  async getCategories(userId: string) {
    return [
      { name: 'Transfers', value: 45, color: '#3498DB' },
      { name: 'Airtime', value: 20, color: '#2ECC71' },
      { name: 'Utilities', value: 15, color: '#F1C40F' },
      { name: 'Shopping', value: 20, color: '#9B59B6' },
    ];
  }

  async getPaymentMethods(userId: string) {
    return [
      { name: 'GhanaPay Wallet', value: 60, color: '#1B1F6B' },
      { name: 'MTN MoMo', value: 30, color: '#FFCC00' },
      { name: 'Bank Card', value: 10, color: '#E74C3C' },
    ];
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
}
