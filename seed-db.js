const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

async function main() {
  const client = new Client({
    host: 'localhost',
    port: 5432,
    user: 'postgres',
    password: 'quarshie',
    database: 'ghana_pay',
  });

  try {
    await client.connect();
    console.log('Connected to ghana_pay database.');

    // 1. Password hash for '123456'
    const passwordHash = await bcrypt.hash('123456', 10);

    // 2. Ensure Admin User exists
    console.log('Ensuring admin user exists...');
    const adminEmail = 'admin@ghanapay.com';
    const adminCheck = await client.query('SELECT id FROM users WHERE email = $1', [adminEmail]);
    let adminId;
    if (adminCheck.rowCount === 0) {
      const insertAdmin = await client.query(
        `INSERT INTO users (id, name, phone, email, password_hash, role, status, tier, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW()) RETURNING id`,
        [uuidv4(), 'System Administrator', '0244000000', adminEmail, passwordHash, 'admin', 'active', 3]
      );
      adminId = insertAdmin.rows[0].id;
      console.log('Admin user created.');
    } else {
      adminId = adminCheck.rows[0].id;
      await client.query('UPDATE users SET role = $1, password_hash = $2 WHERE id = $3', ['admin', passwordHash, adminId]);
      console.log('Admin user updated with password.');
    }

    // Ensure Admin Wallet exists
    const walletCheck = await client.query('SELECT id FROM wallets WHERE user_id = $1', [adminId]);
    if (walletCheck.rowCount === 0) {
      await client.query(
        `INSERT INTO wallets (id, user_id, account_number, balance, tier, currency, daily_sent, weekly_sent, monthly_sent, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())`,
        [uuidv4(), adminId, '9000000000', '100000.00', 3, 'GHS', '0.00', '0.00', '0.00']
      );
      console.log('Admin wallet created.');
    }

    // 3. Update existing users with passwords and balances
    console.log('Updating user password hashes and wallet balances...');
    const usersRes = await client.query('SELECT id, email, phone FROM users');
    for (const u of usersRes.rows) {
      // Skip admin as it is already handled
      if (u.email === 'admin@ghanapay.com') continue;

      // Update password
      await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, u.id]);

      // Set realistic wallet balance
      let balance = '500.00';
      if (u.email === 'kwame@ghanapay.com') balance = '4250.00';
      else if (u.email === 'ama@ghanapay.com') balance = '1500.00';
      else if (u.email === 'diagtest@test.com') balance = '3000.00';
      else if (u.email === 'kofi.grocery@ghanapay.com') balance = '12500.00'; // merchant
      else if (u.email === 'accra.mall@ghanapay.com') balance = '58200.00';   // merchant

      const wCheck = await client.query('SELECT id FROM wallets WHERE user_id = $1', [u.id]);
      if (wCheck.rowCount > 0) {
        await client.query('UPDATE wallets SET balance = $1 WHERE user_id = $2', [balance, u.id]);
      } else {
        const accountNumber = '10000000' + Math.floor(10 + Math.random() * 90);
        await client.query(
          `INSERT INTO wallets (id, user_id, account_number, balance, tier, currency, daily_sent, weekly_sent, monthly_sent, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())`,
          [uuidv4(), u.id, accountNumber, balance, 1, 'GHS', '0.00', '0.00', '0.00']
        );
      }
    }
    console.log('User passwords and wallets configured.');

    // Get specific user ids for references
    const kwameRes = await client.query("SELECT id FROM users WHERE email = 'kwame@ghanapay.com'");
    const amaRes = await client.query("SELECT id FROM users WHERE email = 'ama@ghanapay.com'");
    const testUserRes = await client.query("SELECT id FROM users WHERE email = 'diagtest@test.com'");
    const kofiRes = await client.query("SELECT id FROM users WHERE email = 'kofi.grocery@ghanapay.com'");
    const mallRes = await client.query("SELECT id FROM users WHERE email = 'accra.mall@ghanapay.com'");

    const kwameId = kwameRes.rows[0]?.id;
    const amaId = amaRes.rows[0]?.id;
    const testUserId = testUserRes.rows[0]?.id;
    const kofiId = kofiRes.rows[0]?.id;
    const mallId = mallRes.rows[0]?.id;

    // Clear existing transactional tables to do fresh seed
    console.log('Cleaning existing tables...');
    await client.query('TRUNCATE TABLE transactions CASCADE');
    await client.query('TRUNCATE TABLE savings_goals CASCADE');
    await client.query('TRUNCATE TABLE kyc_applications CASCADE');
    await client.query('TRUNCATE TABLE fraud_alerts CASCADE');

    if (kwameId && amaId && testUserId && kofiId && mallId) {
      console.log('Seeding transactions history...');
      // We will seed transactions for Kwame Simple (kwameId) as the main user, and some for others.
      // Date helper
      const daysAgo = (n) => {
        const d = new Date();
        d.setDate(d.getDate() - n);
        return d;
      };

      const txs = [
        // Topups (received)
        { ref: 'TX-TOP-001', type: 'topup', amount: 5000, fee: 0, status: 'completed', method: 'Bank Transfer', note: 'Topup from GCB Bank', userId: kwameId, createdAt: daysAgo(25) },
        { ref: 'TX-TOP-002', type: 'topup', amount: 2000, fee: 0, status: 'completed', method: 'MTN MoMo', note: 'Topup from MoMo wallet', userId: kwameId, createdAt: daysAgo(10) },

        // Sent (transfers)
        { ref: 'TX-TRF-001', type: 'sent', amount: 500, fee: 0, status: 'completed', method: 'GhanaPay', note: 'School fees support', recipientName: 'Ama Asantewaa', recipientPhone: '0244987654', recipientUserId: amaId, userId: kwameId, createdAt: daysAgo(20) },
        { ref: 'TX-TRF-002', type: 'sent', amount: 200, fee: 2, status: 'completed', method: 'MTN MoMo', note: 'Pocket money', recipientName: 'Kofi Asante', recipientPhone: '0244999999', userId: kwameId, createdAt: daysAgo(18) },
        { ref: 'TX-TRF-003', type: 'sent', amount: 350, fee: 0, status: 'completed', method: 'GhanaPay', note: 'Shared dinner bill', recipientName: 'Ama Asantewaa', recipientPhone: '0244987654', recipientUserId: amaId, userId: kwameId, createdAt: daysAgo(14) },
        { ref: 'TX-TRF-004', type: 'sent', amount: 1500, fee: 15, status: 'completed', method: 'Bank Transfer', note: 'Rent sharing', recipientName: 'Prince Wrights', recipientPhone: '0244111222', recipientUserId: testUserId, userId: kwameId, createdAt: daysAgo(5) },

        // Received from others
        { ref: 'TX-TRF-005', type: 'received', amount: 800, fee: 0, status: 'completed', method: 'GhanaPay', note: 'Project reimbursement', recipientName: 'Kwame Simple', recipientPhone: '0244123456', senderUserId: amaId, userId: kwameId, createdAt: daysAgo(12) },
        { ref: 'TX-TRF-006', type: 'received', amount: 1200, fee: 0, status: 'completed', method: 'Bank Transfer', note: 'Freelance pay', recipientName: 'Kwame Simple', recipientPhone: '0244123456', senderUserId: testUserId, userId: kwameId, createdAt: daysAgo(3) },

        // Merchant Payments (sent)
        { ref: 'TX-MER-001', type: 'sent', amount: 120, fee: 0, status: 'completed', method: 'GhanaPay', note: 'Weekly Groceries', recipientName: "Kofi's Grocery Store", recipientPhone: '778899', recipientUserId: kofiId, userId: kwameId, createdAt: daysAgo(22) },
        { ref: 'TX-MER-002', type: 'sent', amount: 85, fee: 0, status: 'completed', method: 'GhanaPay', note: 'Vegetables & spices', recipientName: "Kofi's Grocery Store", recipientPhone: '778899', recipientUserId: kofiId, userId: kwameId, createdAt: daysAgo(15) },
        { ref: 'TX-MER-003', type: 'sent', amount: 320, fee: 0, status: 'completed', method: 'GhanaPay', note: 'Electronics shopping', recipientName: 'Accra Shopping Mall', recipientPhone: '112233', recipientUserId: mallId, userId: kwameId, createdAt: daysAgo(8) },
        { ref: 'TX-MER-004', type: 'sent', amount: 45, fee: 0, status: 'completed', method: 'GhanaPay', note: 'Milk and bread', recipientName: "Kofi's Grocery Store", recipientPhone: '778899', recipientUserId: kofiId, userId: kwameId, createdAt: daysAgo(1) },

        // Bills (sent)
        { ref: 'TX-BIL-001', type: 'bill', amount: 250, fee: 2.50, status: 'completed', method: 'Electricity', note: 'ECG Prepaid bill', userId: kwameId, createdAt: daysAgo(21) },
        { ref: 'TX-BIL-002', type: 'bill', amount: 80, fee: 0.80, status: 'completed', method: 'Water', note: 'GWCL Water bill', userId: kwameId, createdAt: daysAgo(19) },
        { ref: 'TX-BIL-003', type: 'bill', amount: 300, fee: 3.00, status: 'completed', method: 'Internet', note: 'MTN Fibre broadband', userId: kwameId, createdAt: daysAgo(7) },
        { ref: 'TX-BIL-004', type: 'bill', amount: 150, fee: 1.50, status: 'completed', method: 'TV', note: 'DSTV Compact subscription', userId: kwameId, createdAt: daysAgo(2) },

        // Airtime (sent)
        { ref: 'TX-AIR-001', type: 'airtime', amount: 50, fee: 0, status: 'completed', method: 'Airtime', note: 'Airtime purchase MTN', userId: kwameId, createdAt: daysAgo(24) },
        { ref: 'TX-AIR-002', type: 'airtime', amount: 20, fee: 0, status: 'completed', method: 'Airtime', note: 'Airtime purchase Telecel', userId: kwameId, createdAt: daysAgo(17) },
        { ref: 'TX-AIR-003', type: 'airtime', amount: 50, fee: 0, status: 'completed', method: 'Airtime', note: 'Airtime purchase MTN', userId: kwameId, createdAt: daysAgo(6) },

        // Withdrawal
        { ref: 'TX-WTH-001', type: 'withdrawal', amount: 1000, fee: 10, status: 'completed', method: 'Bank Transfer', note: 'Withdrawal to ATM', userId: kwameId, createdAt: daysAgo(13) },

        // Some pending or failed transactions for UI variety
        { ref: 'TX-TRF-007', type: 'sent', amount: 100, fee: 1, status: 'failed', method: 'MTN MoMo', note: 'Failed MoMo cashout', recipientName: 'Badu Bonsu', recipientPhone: '0244222333', userId: kwameId, createdAt: daysAgo(9) },
        { ref: 'TX-TRF-008', type: 'sent', amount: 150, fee: 0, status: 'pending', method: 'GhanaPay', note: 'Pending approval', recipientName: 'Ama Asantewaa', recipientPhone: '0244987654', recipientUserId: amaId, userId: kwameId, createdAt: daysAgo(0) },
      ];

      // Insert these transactions
      for (const t of txs) {
        const id = uuidv4();
        await client.query(
          `INSERT INTO transactions (id, ref, type, amount, fee, status, method, note, recipient_name, recipient_phone, recipient_user_id, sender_user_id, is_flagged, created_at, updated_at, user_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, false, $13, $14, $15)`,
          [id, t.ref, t.type, t.amount, t.fee, t.status, t.method, t.note, t.recipientName || null, t.recipientPhone || null, t.recipientUserId || null, t.senderUserId || null, t.createdAt, t.createdAt, t.userId]
        );

        // If transaction is between two registered users, insert the counterpart RECEIVED transaction for the recipient!
        if (t.recipientUserId && t.status === 'completed') {
          const recId = uuidv4();
          const counterpartType = 'received';
          await client.query(
            `INSERT INTO transactions (id, ref, type, amount, fee, status, method, note, recipient_name, recipient_phone, sender_user_id, is_flagged, created_at, updated_at, user_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, false, $12, $13, $14)`,
            [recId, t.ref + '-R', counterpartType, t.amount, 0, 'completed', t.method, t.note, 'Kwame Simple', '0244123456', t.userId, t.createdAt, t.createdAt, t.recipientUserId]
          );
        }
      }
      console.log('Transactions seeded successfully.');

      // 4. Seed Savings Goals
      console.log('Seeding savings goals...');
      await client.query(
        `INSERT INTO savings_goals (id, name, icon, target_amount, saved_amount, target_date, is_active, user_id, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, true, $7, NOW(), NOW())`,
        [uuidv4(), 'New Car Fund', 'directions_car', 50000.00, 12000.00, daysAgo(-180), kwameId]
      );
      await client.query(
        `INSERT INTO savings_goals (id, name, icon, target_amount, saved_amount, target_date, is_active, user_id, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, true, $7, NOW(), NOW())`,
        [uuidv4(), 'Emergency Fund', 'health_and_safety', 20000.00, 15200.00, daysAgo(-90), kwameId]
      );
      console.log('Savings goals seeded.');

      // 5. Seed KYC Applications (for admin console preview)
      console.log('Seeding KYC applications...');
      const kycApps = [
        { id: uuidv4(), userId: amaId, targetTier: 2, status: 'under_review', docScore: 92.50, faceScore: 88.00, docFrontPath: '/uploads/id1.jpg', submittedAt: daysAgo(1) },
        { id: uuidv4(), userId: testUserId, targetTier: 3, status: 'under_review', docScore: 78.40, faceScore: 94.10, docFrontPath: '/uploads/id2.jpg', submittedAt: daysAgo(2) },
      ];
      for (const k of kycApps) {
        await client.query(
          `INSERT INTO kyc_applications (id, user_id, target_tier, status, doc_score, face_score, doc_front_path, doc_step_status, selfie_step_status, address_step_status, bank_step_status, submitted_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'done', 'done', 'pending', 'pending', $8)`,
          [k.id, k.userId, k.targetTier, k.status, k.docScore, k.faceScore, k.docFrontPath, k.submittedAt]
        );
      }
      console.log('KYC Applications seeded.');

      // 6. Seed Fraud Alerts (for admin console preview)
      console.log('Seeding fraud alerts...');
      // Get a transaction of Kwame to flag
      const txToFlag = await client.query('SELECT id, amount FROM transactions WHERE ref = $1', ['TX-TRF-004']);
      if (txToFlag.rowCount > 0) {
        const tx = txToFlag.rows[0];
        await client.query(
          `INSERT INTO fraud_alerts (id, user_id, transaction_id, type, \"riskLevel\", status, description, transaction_amount, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())`,
          [uuidv4(), kwameId, tx.id, 'large_transaction', 'high', 'open', 'Transaction exceeds the safety threshold for user tier', tx.amount]
        );
        // Flag the transaction in database as well
        await client.query('UPDATE transactions SET is_flagged = true, flag_reason = $1, status = $2 WHERE id = $3', ['Large transaction safety flag', 'flagged', tx.id]);
      }
      console.log('Fraud alerts seeded.');
    }
  } catch (err) {
    console.error('Error during seeding:', err);
  } finally {
    await client.end();
  }
}

main();
