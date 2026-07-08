import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

export enum TransactionType {
  SENT = 'sent',
  RECEIVED = 'received',
  BILL = 'bill',
  AIRTIME = 'airtime',
  TOPUP = 'topup',
  WITHDRAWAL = 'withdrawal',
  TRANSFER = 'transfer',
  BULK = 'bulk',
}

export enum TransactionStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REVERSED = 'reversed',
  FLAGGED = 'flagged',
}

export enum PaymentMethod {
  GHANAPAY = 'GhanaPay',
  MTN_MOMO = 'MTN MoMo',
  VODAFONE_CASH = 'Vodafone Cash',
  AIRTELTIGO_MONEY = 'AirtelTigo Money',
  BANK_TRANSFER = 'Bank Transfer',
  ECG = 'Electricity',
  GWCL = 'Water',
  TV = 'TV',
  INTERNET = 'Internet',
  INSURANCE = 'Insurance',
  SCHOOL = 'School',
  AIRTIME = 'Airtime',
}

@Entity('transactions')
@Index(['userId', 'createdAt'])
@Index(['type', 'status'])
export class Transaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 30 })
  ref: string;

  @Column({ type: 'enum', enum: TransactionType })
  type: TransactionType;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  amount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  fee: number;

  @Column({ type: 'enum', enum: TransactionStatus, default: TransactionStatus.PENDING })
  status: TransactionStatus;

  @Column({ type: 'enum', enum: PaymentMethod, nullable: true })
  method: PaymentMethod;

  @Column({ nullable: true, length: 200 })
  note: string;

  @Column({ name: 'recipient_name', nullable: true, length: 100 })
  recipientName: string;

  @Column({ name: 'recipient_phone', nullable: true, length: 20 })
  recipientPhone: string;

  @Column({ name: 'recipient_user_id', nullable: true })
  recipientUserId: string;

  @Column({ name: 'sender_user_id', nullable: true })
  senderUserId: string;

  @Column({ name: 'is_flagged', default: false })
  isFlagged: boolean;

  @Column({ name: 'flag_reason', nullable: true })
  flagReason: string;

  @Column({ name: 'idempotency_key', nullable: true, unique: true })
  idempotencyKey: string;

  @Column({ name: 'bulk_batch_id', nullable: true })
  bulkBatchId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'user_id', nullable: true })
  userId: string;

  @Column({ name: 'metadata', type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
