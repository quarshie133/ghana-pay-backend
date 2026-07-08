import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

export enum BulkBatchStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  SCHEDULED = 'scheduled',
}

@Entity('bulk_batches')
export class BulkBatch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'total_amount', type: 'decimal', precision: 15, scale: 2 })
  totalAmount: number;

  @Column({ name: 'recipient_count', type: 'int' })
  recipientCount: number;

  @Column({ name: 'ready_count', type: 'int', default: 0 })
  readyCount: number;

  @Column({ name: 'processed_count', type: 'int', default: 0 })
  processedCount: number;

  @Column({ name: 'failed_count', type: 'int', default: 0 })
  failedCount: number;

  @Column({ type: 'enum', enum: BulkBatchStatus, default: BulkBatchStatus.PENDING })
  status: BulkBatchStatus;

  @Column({ name: 'scheduled_at', type: 'timestamptz', nullable: true })
  scheduledAt: Date;

  @Column({ name: 'file_path', nullable: true })
  filePath: string;

  @Column({ name: 'error_summary', nullable: true })
  errorSummary: string;

  @OneToMany(() => BulkBatchItem, (item) => item.batch, { cascade: true })
  items: BulkBatchItem[];

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'user_id' })
  userId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('bulk_batch_items')
export class BulkBatchItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'recipient_name', length: 100 })
  recipientName: string;

  @Column({ name: 'recipient_phone', length: 20 })
  recipientPhone: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  amount: number;

  @Column({ name: 'row_index', type: 'int' })
  rowIndex: number;

  @Column({ name: 'status', default: 'pending', length: 20 })
  status: string;

  @Column({ name: 'error_message', nullable: true })
  errorMessage: string;

  @Column({ name: 'transaction_id', nullable: true })
  transactionId: string;

  @ManyToOne(() => BulkBatch, (batch) => batch.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'batch_id' })
  batch: BulkBatch;

  @Column({ name: 'batch_id' })
  batchId: string;
}
