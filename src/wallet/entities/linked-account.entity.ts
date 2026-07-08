import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Wallet } from './wallet.entity';

export enum AccountType {
  MOMO = 'momo',
  BANK = 'bank',
}

@Entity('linked_accounts')
export class LinkedAccount {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: AccountType })
  type: AccountType;

  @Column({ name: 'account_name', length: 100 })
  accountName: string;

  @Column({ name: 'account_number', length: 50 })
  accountNumber: string;

  @Column({ name: 'masked_number', length: 20 })
  maskedNumber: string;

  @Column({ length: 100 })
  provider: string;

  @Column({ name: 'badge_label', length: 20, nullable: true })
  badgeLabel: string;

  @Column({ name: 'is_default', default: false })
  isDefault: boolean;

  @Column({ name: 'is_verified', default: false })
  isVerified: boolean;

  @ManyToOne(() => Wallet, (wallet) => wallet.linkedAccounts, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'wallet_id' })
  wallet: Wallet;

  @Column({ name: 'wallet_id' })
  walletId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
