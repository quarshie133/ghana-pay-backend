import { MigrationInterface, QueryRunner } from "typeorm";

export class InitSchema1783426558879 implements MigrationInterface {
    name = 'InitSchema1783426558879'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."linked_accounts_type_enum" AS ENUM('momo', 'bank')`);
        await queryRunner.query(`CREATE TABLE "linked_accounts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "type" "public"."linked_accounts_type_enum" NOT NULL, "account_name" character varying(100) NOT NULL, "account_number" character varying(50) NOT NULL, "masked_number" character varying(20) NOT NULL, "provider" character varying(100) NOT NULL, "badge_label" character varying(20), "is_default" boolean NOT NULL DEFAULT false, "is_verified" boolean NOT NULL DEFAULT false, "wallet_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_445bf7a50aeeb7f0084052935a6" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "wallets" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "account_number" character varying(20) NOT NULL, "balance" numeric(15,2) NOT NULL DEFAULT '0', "tier" integer NOT NULL DEFAULT '1', "is_active" boolean NOT NULL DEFAULT true, "currency" character varying(3) NOT NULL DEFAULT 'GHS', "daily_sent" numeric(15,2) NOT NULL DEFAULT '0', "weekly_sent" numeric(15,2) NOT NULL DEFAULT '0', "monthly_sent" numeric(15,2) NOT NULL DEFAULT '0', "daily_received" numeric(15,2) NOT NULL DEFAULT '0', "limit_reset_date" date, "user_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_8e20cc658de60b59dfce426ae7f" UNIQUE ("account_number"), CONSTRAINT "REL_92558c08091598f7a4439586cd" UNIQUE ("user_id"), CONSTRAINT "PK_8402e5df5a30a229380e83e4f7e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "refresh_token" character varying NOT NULL, "device_info" character varying(200), "ip_address" character varying(50), "user_agent" text, "is_active" boolean NOT NULL DEFAULT true, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "user_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_c862499023be8feec98129d4e96" UNIQUE ("refresh_token"), CONSTRAINT "PK_3238ef96f18b355b671619111bc" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_085d540d9f418cfbdc7bd55bb1" ON "sessions"  ("user_id") `);
        await queryRunner.query(`CREATE TYPE "public"."users_role_enum" AS ENUM('user', 'admin')`);
        await queryRunner.query(`CREATE TYPE "public"."users_status_enum" AS ENUM('active', 'suspended', 'pending')`);
        await queryRunner.query(`CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(100) NOT NULL, "phone" character varying(20) NOT NULL, "email" character varying(150), "password_hash" character varying NOT NULL, "role" "public"."users_role_enum" NOT NULL DEFAULT 'user', "status" "public"."users_status_enum" NOT NULL DEFAULT 'active', "tier" integer NOT NULL DEFAULT '1', "otp_code" character varying(6), "otp_expires_at" TIMESTAMP WITH TIME ZONE, "biometrics_enabled" boolean NOT NULL DEFAULT false, "two_factor_enabled" boolean NOT NULL DEFAULT false, "email_notifications" boolean NOT NULL DEFAULT true, "sms_notifications" boolean NOT NULL DEFAULT true, "push_notifications" boolean NOT NULL DEFAULT true, "weekly_reports" boolean NOT NULL DEFAULT false, "analytics_sharing" boolean NOT NULL DEFAULT false, "marketing_comms" boolean NOT NULL DEFAULT false, "public_directory" boolean NOT NULL DEFAULT false, "location" character varying(200), "avatar_url" character varying, "login_attempts" integer NOT NULL DEFAULT '0', "locked_until" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_a000cca60bcf04454e727699490" UNIQUE ("phone"), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "audit_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "action" character varying(100) NOT NULL, "target_type" character varying(50), "target_id" character varying, "details" jsonb, "ip_address" character varying(50), "admin_id" uuid, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "savings_goals" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(100) NOT NULL, "icon" character varying(50), "target_amount" numeric(15,2) NOT NULL, "saved_amount" numeric(15,2) NOT NULL DEFAULT '0', "target_date" date, "is_active" boolean NOT NULL DEFAULT true, "user_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_4f1e133521cfbf2b4252bd8f09d" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."bill_payments_category_enum" AS ENUM('utilities', 'internet', 'tv', 'airtime', 'insurance', 'school')`);
        await queryRunner.query(`CREATE TABLE "bill_payments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "category" "public"."bill_payments_category_enum" NOT NULL, "provider" character varying(100) NOT NULL, "account_number" character varying(50) NOT NULL, "amount" numeric(15,2) NOT NULL, "transaction_id" character varying, "status" character varying(20) NOT NULL DEFAULT 'completed', "user_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_e623f0872b8b5d875f6e3dd3af1" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."fraud_alerts_type_enum" AS ENUM('large_transaction', 'rapid_transfers', 'unusual_hours', 'multiple_failed_auth', 'suspicious_pattern', 'velocity_breach')`);
        await queryRunner.query(`CREATE TYPE "public"."fraud_alerts_risklevel_enum" AS ENUM('high', 'medium', 'low')`);
        await queryRunner.query(`CREATE TYPE "public"."fraud_alerts_status_enum" AS ENUM('open', 'investigating', 'resolved', 'false_positive', 'user_blocked')`);
        await queryRunner.query(`CREATE TABLE "fraud_alerts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "type" "public"."fraud_alerts_type_enum" NOT NULL, "riskLevel" "public"."fraud_alerts_risklevel_enum" NOT NULL, "status" "public"."fraud_alerts_status_enum" NOT NULL DEFAULT 'open', "description" character varying, "transaction_id" character varying, "transaction_amount" numeric(15,2), "resolution_note" character varying, "resolved_by" character varying, "resolved_at" TIMESTAMP WITH TIME ZONE, "user_id" uuid, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_d1e5b58078239461d43d906f08e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."kyc_applications_status_enum" AS ENUM('in_progress', 'submitted', 'under_review', 'approved', 'rejected', 'flagged')`);
        await queryRunner.query(`CREATE TYPE "public"."kyc_applications_doc_step_status_enum" AS ENUM('pending', 'active', 'done', 'failed')`);
        await queryRunner.query(`CREATE TYPE "public"."kyc_applications_selfie_step_status_enum" AS ENUM('pending', 'active', 'done', 'failed')`);
        await queryRunner.query(`CREATE TYPE "public"."kyc_applications_address_step_status_enum" AS ENUM('pending', 'active', 'done', 'failed')`);
        await queryRunner.query(`CREATE TYPE "public"."kyc_applications_bank_step_status_enum" AS ENUM('pending', 'active', 'done', 'failed')`);
        await queryRunner.query(`CREATE TABLE "kyc_applications" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "target_tier" integer NOT NULL DEFAULT '2', "status" "public"."kyc_applications_status_enum" NOT NULL DEFAULT 'in_progress', "doc_step_status" "public"."kyc_applications_doc_step_status_enum" NOT NULL DEFAULT 'pending', "selfie_step_status" "public"."kyc_applications_selfie_step_status_enum" NOT NULL DEFAULT 'pending', "address_step_status" "public"."kyc_applications_address_step_status_enum" NOT NULL DEFAULT 'pending', "bank_step_status" "public"."kyc_applications_bank_step_status_enum" NOT NULL DEFAULT 'pending', "doc_score" numeric(5,2), "face_score" numeric(5,2), "liveness_pass" boolean NOT NULL DEFAULT false, "doc_front_path" character varying, "doc_back_path" character varying, "selfie_path" character varying, "address_proof_path" character varying, "bank_account_number" character varying(30), "bank_name" character varying(100), "rejection_reason" character varying, "review_note" character varying, "reviewed_by" character varying, "reviewed_at" TIMESTAMP WITH TIME ZONE, "user_id" uuid NOT NULL, "submitted_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_71df628b27c9834924e0afaa26e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "notifications" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "title" character varying(200) NOT NULL, "body" text NOT NULL, "is_read" boolean NOT NULL DEFAULT false, "type" character varying(50), "reference_id" character varying, "icon" character varying(50), "user_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."scheduled_payments_frequency_enum" AS ENUM('daily', 'weekly', 'monthly', 'annually')`);
        await queryRunner.query(`CREATE TYPE "public"."scheduled_payments_type_enum" AS ENUM('transfer', 'bill', 'airtime')`);
        await queryRunner.query(`CREATE TYPE "public"."scheduled_payments_status_enum" AS ENUM('active', 'paused', 'deleted', 'completed')`);
        await queryRunner.query(`CREATE TABLE "scheduled_payments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "recipient_name" character varying(100) NOT NULL, "recipient_phone" character varying(20) NOT NULL, "amount" numeric(15,2) NOT NULL, "frequency" "public"."scheduled_payments_frequency_enum" NOT NULL, "type" "public"."scheduled_payments_type_enum" NOT NULL DEFAULT 'transfer', "status" "public"."scheduled_payments_status_enum" NOT NULL DEFAULT 'active', "next_run_at" TIMESTAMP WITH TIME ZONE NOT NULL, "last_run_at" TIMESTAMP WITH TIME ZONE, "run_count" integer NOT NULL DEFAULT '0', "note" character varying(200), "user_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_2e4f2560e1a39fae948cda9fdd8" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."bulk_batches_status_enum" AS ENUM('pending', 'processing', 'completed', 'failed', 'scheduled')`);
        await queryRunner.query(`CREATE TABLE "bulk_batches" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "total_amount" numeric(15,2) NOT NULL, "recipient_count" integer NOT NULL, "ready_count" integer NOT NULL DEFAULT '0', "processed_count" integer NOT NULL DEFAULT '0', "failed_count" integer NOT NULL DEFAULT '0', "status" "public"."bulk_batches_status_enum" NOT NULL DEFAULT 'pending', "scheduled_at" TIMESTAMP WITH TIME ZONE, "file_path" character varying, "error_summary" character varying, "user_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_1faa2e3cd00ca52edf8fc34b7ce" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "bulk_batch_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "recipient_name" character varying(100) NOT NULL, "recipient_phone" character varying(20) NOT NULL, "amount" numeric(15,2) NOT NULL, "row_index" integer NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'pending', "error_message" character varying, "transaction_id" character varying, "batch_id" uuid NOT NULL, CONSTRAINT "PK_58b929beafc8edc3572856a0bc8" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."transactions_type_enum" AS ENUM('sent', 'received', 'bill', 'airtime', 'topup', 'withdrawal', 'transfer', 'bulk')`);
        await queryRunner.query(`CREATE TYPE "public"."transactions_status_enum" AS ENUM('pending', 'completed', 'failed', 'reversed', 'flagged')`);
        await queryRunner.query(`CREATE TYPE "public"."transactions_method_enum" AS ENUM('GhanaPay', 'MTN MoMo', 'Vodafone Cash', 'AirtelTigo Money', 'Bank Transfer', 'Electricity', 'Water', 'TV', 'Internet', 'Insurance', 'School', 'Airtime')`);
        await queryRunner.query(`CREATE TABLE "transactions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "ref" character varying(30) NOT NULL, "type" "public"."transactions_type_enum" NOT NULL, "amount" numeric(15,2) NOT NULL, "fee" numeric(10,2) NOT NULL DEFAULT '0', "status" "public"."transactions_status_enum" NOT NULL DEFAULT 'pending', "method" "public"."transactions_method_enum", "note" character varying(200), "recipient_name" character varying(100), "recipient_phone" character varying(20), "recipient_user_id" character varying, "sender_user_id" character varying, "is_flagged" boolean NOT NULL DEFAULT false, "flag_reason" character varying, "idempotency_key" character varying, "bulk_batch_id" character varying, "user_id" uuid, "metadata" jsonb, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_edd2f70623061e40c3f67ce7f58" UNIQUE ("ref"), CONSTRAINT "UQ_11a02d187c87d3dc5b0b4949f20" UNIQUE ("idempotency_key"), CONSTRAINT "PK_a219afd8dd77ed80f5a862f1db9" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_35fc4b83a39ef23f08a4b5ac9c" ON "transactions"  ("type", "status") `);
        await queryRunner.query(`CREATE INDEX "IDX_843ef91438dec68148bec2df9d" ON "transactions"  ("user_id", "created_at") `);
        await queryRunner.query(`ALTER TABLE "linked_accounts" ADD CONSTRAINT "FK_580855e87d5aba9bffb748b8fc0" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "wallets" ADD CONSTRAINT "FK_92558c08091598f7a4439586cda" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sessions" ADD CONSTRAINT "FK_085d540d9f418cfbdc7bd55bb19" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "audit_logs" ADD CONSTRAINT "FK_b29de603374cbfa7d776d88e5b5" FOREIGN KEY ("admin_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "savings_goals" ADD CONSTRAINT "FK_acf18d62676b7b640f44cc6eba5" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "bill_payments" ADD CONSTRAINT "FK_28e334b6f478f744f74a5f8ad7d" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "fraud_alerts" ADD CONSTRAINT "FK_c72bbae371a8bc163f38745afdc" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "kyc_applications" ADD CONSTRAINT "FK_653c1e5204915418d6fd5bf2d63" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "notifications" ADD CONSTRAINT "FK_9a8a82462cab47c73d25f49261f" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "scheduled_payments" ADD CONSTRAINT "FK_82e39c3e7fc17463acbca90a2ca" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "bulk_batches" ADD CONSTRAINT "FK_5edb468c47c10ffbfe4f622b8ca" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "bulk_batch_items" ADD CONSTRAINT "FK_7ba073975d361019c49a5d04efd" FOREIGN KEY ("batch_id") REFERENCES "bulk_batches"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transactions" ADD CONSTRAINT "FK_e9acc6efa76de013e8c1553ed2b" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "transactions" DROP CONSTRAINT "FK_e9acc6efa76de013e8c1553ed2b"`);
        await queryRunner.query(`ALTER TABLE "bulk_batch_items" DROP CONSTRAINT "FK_7ba073975d361019c49a5d04efd"`);
        await queryRunner.query(`ALTER TABLE "bulk_batches" DROP CONSTRAINT "FK_5edb468c47c10ffbfe4f622b8ca"`);
        await queryRunner.query(`ALTER TABLE "scheduled_payments" DROP CONSTRAINT "FK_82e39c3e7fc17463acbca90a2ca"`);
        await queryRunner.query(`ALTER TABLE "notifications" DROP CONSTRAINT "FK_9a8a82462cab47c73d25f49261f"`);
        await queryRunner.query(`ALTER TABLE "kyc_applications" DROP CONSTRAINT "FK_653c1e5204915418d6fd5bf2d63"`);
        await queryRunner.query(`ALTER TABLE "fraud_alerts" DROP CONSTRAINT "FK_c72bbae371a8bc163f38745afdc"`);
        await queryRunner.query(`ALTER TABLE "bill_payments" DROP CONSTRAINT "FK_28e334b6f478f744f74a5f8ad7d"`);
        await queryRunner.query(`ALTER TABLE "savings_goals" DROP CONSTRAINT "FK_acf18d62676b7b640f44cc6eba5"`);
        await queryRunner.query(`ALTER TABLE "audit_logs" DROP CONSTRAINT "FK_b29de603374cbfa7d776d88e5b5"`);
        await queryRunner.query(`ALTER TABLE "sessions" DROP CONSTRAINT "FK_085d540d9f418cfbdc7bd55bb19"`);
        await queryRunner.query(`ALTER TABLE "wallets" DROP CONSTRAINT "FK_92558c08091598f7a4439586cda"`);
        await queryRunner.query(`ALTER TABLE "linked_accounts" DROP CONSTRAINT "FK_580855e87d5aba9bffb748b8fc0"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_843ef91438dec68148bec2df9d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_35fc4b83a39ef23f08a4b5ac9c"`);
        await queryRunner.query(`DROP TABLE "transactions"`);
        await queryRunner.query(`DROP TYPE "public"."transactions_method_enum"`);
        await queryRunner.query(`DROP TYPE "public"."transactions_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."transactions_type_enum"`);
        await queryRunner.query(`DROP TABLE "bulk_batch_items"`);
        await queryRunner.query(`DROP TABLE "bulk_batches"`);
        await queryRunner.query(`DROP TYPE "public"."bulk_batches_status_enum"`);
        await queryRunner.query(`DROP TABLE "scheduled_payments"`);
        await queryRunner.query(`DROP TYPE "public"."scheduled_payments_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."scheduled_payments_type_enum"`);
        await queryRunner.query(`DROP TYPE "public"."scheduled_payments_frequency_enum"`);
        await queryRunner.query(`DROP TABLE "notifications"`);
        await queryRunner.query(`DROP TABLE "kyc_applications"`);
        await queryRunner.query(`DROP TYPE "public"."kyc_applications_bank_step_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."kyc_applications_address_step_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."kyc_applications_selfie_step_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."kyc_applications_doc_step_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."kyc_applications_status_enum"`);
        await queryRunner.query(`DROP TABLE "fraud_alerts"`);
        await queryRunner.query(`DROP TYPE "public"."fraud_alerts_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."fraud_alerts_risklevel_enum"`);
        await queryRunner.query(`DROP TYPE "public"."fraud_alerts_type_enum"`);
        await queryRunner.query(`DROP TABLE "bill_payments"`);
        await queryRunner.query(`DROP TYPE "public"."bill_payments_category_enum"`);
        await queryRunner.query(`DROP TABLE "savings_goals"`);
        await queryRunner.query(`DROP TABLE "audit_logs"`);
        await queryRunner.query(`DROP TABLE "users"`);
        await queryRunner.query(`DROP TYPE "public"."users_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."users_role_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_085d540d9f418cfbdc7bd55bb1"`);
        await queryRunner.query(`DROP TABLE "sessions"`);
        await queryRunner.query(`DROP TABLE "wallets"`);
        await queryRunner.query(`DROP TABLE "linked_accounts"`);
        await queryRunner.query(`DROP TYPE "public"."linked_accounts_type_enum"`);
    }

}
