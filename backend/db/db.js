import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

// TLS is verified by default (Neon and other hosts use publicly trusted certs).
// DATABASE_CA_CERT: PEM text for a provider with its own CA.
// DATABASE_SSL=disable: plain connection, for a local Postgres only.
const ssl = process.env.DATABASE_SSL === 'disable'
    ? false
    : { rejectUnauthorized: true, ...(process.env.DATABASE_CA_CERT ? { ca: process.env.DATABASE_CA_CERT } : {}) };

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl
});

export default pool;