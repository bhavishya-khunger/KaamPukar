import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    'postgresql://kaampukar:kaampukar@localhost:5432/kaampukar',
});

export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function initDb() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
  await pool.query(schemaSql);

  // Seed initial demo data if workers table is empty
  const { rows } = await pool.query('SELECT COUNT(*)::int AS cnt FROM workers');
  if (rows[0].cnt === 0) {
    await seedDatabase();
  }
}

async function seedDatabase() {
  await withTransaction(async (client) => {
    const workers = [
      ['w1', 'सत्येंद्र', 'Satyendra', 'Painter', 'पेंटर', 'Chandigarh', 'Sector 22', 700, true, 'मेरा नाम सत्येंद्र है। मैं पेंटर हूँ। चंडीगढ़ में काम करता हूँ। सात सौ रुपये रोज़।', 42, 38],
      ['w2', 'रमेश', 'Ramesh', 'Plumber', 'प्लंबर', 'Chandigarh', 'Sector 35', 650, true, 'मेरा नाम रमेश है। मैं प्लंबर हूँ। चंडीगढ़, सेक्टर 35। छह सौ पचास रुपये रोज़।', 28, 25],
      ['w3', 'सुनील', 'Sunil', 'Electrician', 'इलेक्ट्रीशियन', 'Chandigarh', 'Sector 11', 800, false, 'मेरा नाम सुनील है। मैं इलेक्ट्रीशियन हूँ। चंडीगढ़। आठ सौ रुपये रोज़।', 15, 14],
      ['w4', 'दीपक', 'Deepak', 'Mason', 'मिस्त्री', 'Chandigarh', 'Sector 40', 750, true, 'मेरा नाम दीपक है। मैं मिस्त्री हूँ। चंडीगढ़। साढ़े सात सौ रुपये रोज़।', 33, 30],
      ['w5', 'प्रिया', 'Priya', 'Domestic Worker', 'घरेलू कामगार', 'Chandigarh', 'Sector 15', 400, true, 'मेरा नाम प्रिया है। मैं घर का काम करती हूँ। चंडीगढ़। चार सौ रुपये रोज़।', 61, 58],
      ['w6', 'मोहन', 'Mohan', 'Painter', 'पेंटर', 'Chandigarh', 'Sector 7', 600, true, 'मेरा नाम मोहन है। मैं पेंटर हूँ। चंडीगढ़। छह सौ रुपये रोज़।', 19, 17],
    ];

    for (const w of workers) {
      await client.query(
        `INSERT INTO workers (id, name, name_roman, trade, trade_hindi, city, area, daily_rate, available_today, voice_profile_text, jobs_done, jobs_on_time)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (id) DO NOTHING`,
        w
      );
    }

    await client.query(
      `INSERT INTO employers (id, name, name_roman, city) VALUES
       ('e1', 'मीना जी', 'Meena', 'Chandigarh'),
       ('e2', 'राजेश सिंह', 'Rajesh Singh', 'Chandigarh')
       ON CONFLICT (id) DO NOTHING`
    );

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(9, 0, 0, 0);

    await client.query(
      `INSERT INTO jobs (id, employer_id, trade, date_time, place, pay, workers_needed, status, description)
       VALUES ('j1', 'e1', 'Painter', $1, 'Sector 15, Chandigarh', 700, 1, 'open', 'दीवार की पुताई')
       ON CONFLICT (id) DO NOTHING`,
      [tomorrow.toISOString()]
    );

    await client.query(
      `INSERT INTO reviews (id, job_id, worker_id, text) VALUES
       ('r1', 'j_old_1', 'w1', 'बहुत अच्छा काम किया। समय पर आए।'),
       ('r2', 'j_old_2', 'w1', 'साफ़-सुथरा काम। दोबारा बुलाएंगे।')
       ON CONFLICT (id) DO NOTHING`
    );
  });
}
