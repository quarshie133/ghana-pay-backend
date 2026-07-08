import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { LinkedAccount } from './linked-account.entity';

@Entity('wallets')
export class Wallet {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, name: 'account_number', length: 20 })
  accountNumber: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  balance: number;

  @Column({ type: 'int', default: 1 })
  tier: number;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @Column({ name: 'currency', default: 'GHS', length: 3 })
  currency: string;

  @Column({ name: 'daily_sent', type: 'decimal', precision: 15, scale: 2, default: 0 })
  dailySent: number;

  @Column({ name: 'weekly_sent', type: 'decimal', precision: 15, scale: 2, default: 0 })
  weeklySent: number;

  @Column({ name: 'monthly_sent', type: 'decimal', precision: 15, scale: 2, default: 0 })
  monthlySent: number;

  @Column({ name: 'daily_received', type: 'decimal', precision: 15, scale: 2, default: 0 })
  dailyReceived: number;

  @Column({ name: 'limit_reset_date', type: 'date', nullable: true })
  limitResetDate: Date;

  @OneToOne(() => User, (user) => user.wallet)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'user_id' })
  userId: string;

  @OneToMany(() => LinkedAccount, (la) => la.wallet, { cascade: true })
  linkedAccounts: LinkedAccount[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
