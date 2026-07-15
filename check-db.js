const { Client } = require('c:/Users/BLUEWAVE COMP/Documents/projects/Ghana Pay_Mobile Project/ghana-pay-backend/node_modules/pg');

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

    const tables = ['users', 'wallets', 'transactions', 'savings_goals', 'kyc_applications', 'fraud_alerts'];
    for (const table of tables) {
      try {
        const res = await client.query(`SELECT COUNT(*) FROM "${table}"`);
        console.log(`Table "${table}" has ${res.rows[0].count} records.`);
      } catch (e) {
        console.log(`Table "${table}" error or does not exist:`, e.message);
      }
    }

    // Check user profiles
    try {
      const usersRes = await client.query(`SELECT id, name, phone, email, role, status, tier FROM users`);
      console.log('Users in DB:');
      console.log(usersRes.rows);
    } catch (e) {
      console.log('Error listing users:', e.message);
    }
  } catch (err) {
    console.error('Database connection error:', err);
  } finally {
    await client.end();
  }
}

main();
