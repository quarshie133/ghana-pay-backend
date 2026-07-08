import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

export enum KycStepStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  DONE = 'done',
  FAILED = 'failed',
}

export enum KycApplicationStatus {
  IN_PROGRESS = 'in_progress',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  FLAGGED = 'flagged',
}

@Entity('kyc_applications')
export class KycApplication {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'target_tier', type: 'int', default: 2 })
  targetTier: number;

  @Column({
    type: 'enum',
    enum: KycApplicationStatus,
    default: KycApplicationStatus.IN_PROGRESS,
  })
  status: KycApplicationStatus;

  @Column({ name: 'doc_step_status', type: 'enum', enum: KycStepStatus, default: KycStepStatus.PENDING })
  docStepStatus: KycStepStatus;

  @Column({ name: 'selfie_step_status', type: 'enum', enum: KycStepStatus, default: KycStepStatus.PENDING })
  selfieStepStatus: KycStepStatus;

  @Column({ name: 'address_step_status', type: 'enum', enum: KycStepStatus, default: KycStepStatus.PENDING })
  addressStepStatus: KycStepStatus;

  @Column({ name: 'bank_step_status', type: 'enum', enum: KycStepStatus, default: KycStepStatus.PENDING })
  bankStepStatus: KycStepStatus;

  @Column({ name: 'doc_score', type: 'decimal', precision: 5, scale: 2, nullable: true })
  docScore: number;

  @Column({ name: 'face_score', type: 'decimal', precision: 5, scale: 2, nullable: true })
  faceScore: number;

  @Column({ name: 'liveness_pass', default: false })
  livenessPass: boolean;

  @Column({ name: 'doc_front_path', nullable: true })
  docFrontPath: string;

  @Column({ name: 'doc_back_path', nullable: true })
  docBackPath: string;

  @Column({ name: 'selfie_path', nullable: true })
  selfiePath: string;

  @Column({ name: 'address_proof_path', nullable: true })
  addressProofPath: string;

  @Column({ name: 'bank_account_number', nullable: true, length: 30 })
  bankAccountNumber: string;

  @Column({ name: 'bank_name', nullable: true, length: 100 })
  bankName: string;

  @Column({ name: 'rejection_reason', nullable: true })
  rejectionReason: string;

  @Column({ name: 'review_note', nullable: true })
  reviewNote: string;

  @Column({ name: 'reviewed_by', nullable: true })
  reviewedBy: string;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ name: 'user_id' })
  userId: string;

  @CreateDateColumn({ name: 'submitted_at' })
  submittedAt: Date;
}
