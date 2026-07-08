const { Client } = require('pg');

async function checkAndCreateDatabase() {
  const client = new Client({
    host: 'localhost',
    port: 5432,
    user: 'postgres',
    password: 'quarshie',
    database: 'postgres' // Connect to default database first
  });

  try {
    await client.connect();
    console.log('Connected to default postgres database successfully.');
    
    const res = await client.query("SELECT datname FROM pg_catalog.pg_database WHERE datname = 'ghana_pay'");
    
    if (res.rowCount === 0) {
      console.log('Database "ghana_pay" does not exist. Creating...');
      await client.query('CREATE DATABASE "ghana_pay"');
      console.log('Database "ghana_pay" created successfully.');
    } else {
      console.log('Database "ghana_pay" already exists.');
    }
    
  } catch (err) {
    console.error('Error connecting or querying:', err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

checkAndCreateDatabase();
