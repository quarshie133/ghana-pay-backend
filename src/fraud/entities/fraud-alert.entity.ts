import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

export enum FraudRiskLevel {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

export enum FraudAlertStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  FALSE_POSITIVE = 'false_positive',
  USER_BLOCKED = 'user_blocked',
}

export enum FraudAlertType {
  LARGE_TRANSACTION = 'large_transaction',
  RAPID_TRANSFERS = 'rapid_transfers',
  UNUSUAL_HOURS = 'unusual_hours',
  MULTIPLE_FAILED_AUTH = 'multiple_failed_auth',
  SUSPICIOUS_PATTERN = 'suspicious_pattern',
  VELOCITY_BREACH = 'velocity_breach',
}

@Entity('fraud_alerts')
export class FraudAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: FraudAlertType })
  type: FraudAlertType;

  @Column({ type: 'enum', enum: FraudRiskLevel })
  riskLevel: FraudRiskLevel;

  @Column({ type: 'enum', enum: FraudAlertStatus, default: FraudAlertStatus.OPEN })
  status: FraudAlertStatus;

  @Column({ nullable: true })
  description: string;

  @Column({ name: 'transaction_id', nullable: true })
  transactionId: string;

  @Column({ name: 'transaction_amount', type: 'decimal', precision: 15, scale: 2, nullable: true })
  transactionAmount: number;

  @Column({ name: 'resolution_note', nullable: true })
  resolutionNote: string;

  @Column({ name: 'resolved_by', nullable: true })
  resolvedBy: string;

  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt: Date;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'user_id', nullable: true })
  userId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
