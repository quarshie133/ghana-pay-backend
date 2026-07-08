import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

export enum BillCategory {
  UTILITIES = 'utilities',
  INTERNET = 'internet',
  TV = 'tv',
  AIRTIME = 'airtime',
  INSURANCE = 'insurance',
  SCHOOL = 'school',
}

@Entity('bill_payments')
export class BillPayment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: BillCategory })
  category: BillCategory;

  @Column({ length: 100 })
  provider: string;

  @Column({ name: 'account_number', length: 50 })
  accountNumber: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  amount: number;

  @Column({ name: 'transaction_id', nullable: true })
  transactionId: string;

  @Column({ default: 'completed', length: 20 })
  status: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'user_id' })
  userId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
