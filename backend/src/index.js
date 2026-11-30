import express from 'express';
import cors from 'cors';
import { pool, withTransaction, initDb } from './db.js';

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 4000;

function mapWorkerRow(r) {
  return {
    id: r.id,
    user_id: r.user_id,
    phone: r.phone,
    name: r.name,
    nameRoman: r.name_roman,
    trade: r.trade,
    tradeHindi: r.trade_hindi,
    city: r.city,
    area: r.area,
    daily_rate: r.daily_rate,
    language: r.language,
    available_today: r.available_today,
    voice_profile_text: r.voice_profile_text,
    jobs_done: r.jobs_done,
    jobs_on_time: r.jobs_on_time,
    created_at: r.created_at,
  };
}

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, db: 'postgres' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── Auth: Fake Phone + OTP (000) ───────────────────────────────────────────
app.post('/api/auth/send-otp', async (req, res) => {
  const { phone } = req.body || {};
  if (!phone || String(phone).replace(/\D/g, '').length < 6) {
    return res.status(400).json({ error: 'Valid phone number required' });
  }
  // Demo: always OTP 000
  res.json({ sent: true, demo_otp: '000' });
});

app.post('/api/auth/verify-otp', async (req, res) => {
  const { phone, otp, role = 'worker' } = req.body || {};
  const cleanPhone = String(phone || '').replace(/\D/g, '');
  if (!cleanPhone || cleanPhone.length < 6) {
    return res.status(400).json({ error: 'Invalid phone number' });
  }
  if (String(otp).trim() !== '000') {
    return res.status(401).json({ error: 'Invalid OTP. Demo OTP is 000' });
  }

  try {
    const result = await withTransaction(async (client) => {
      const existing = await client.query('SELECT * FROM users WHERE phone = $1', [cleanPhone]);
      let user;
      let isNew = false;

      if (existing.rows.length > 0) {
        user = existing.rows[0];
        if (role && user.role !== role) {
          const upd = await client.query(
            'UPDATE users SET role = $1 WHERE id = $2 RETURNING *',
            [role, user.id]
          );
          user = upd.rows[0];
        }
      } else {
        isNew = true;
        const id = `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const ins = await client.query(
          'INSERT INTO users (id, phone, role) VALUES ($1, $2, $3) RETURNING *',
          [id, cleanPhone, role]
        );
        user = ins.rows[0];
      }

      // Check if worker or employer profile already exists for this phone/user_id
      const workerRes = await client.query(
        'SELECT * FROM workers WHERE user_id = $1 OR phone = $2 LIMIT 1',
        [user.id, cleanPhone]
      );
      const employerRes = await client.query(
        'SELECT * FROM employers WHERE user_id = $1 OR phone = $2 LIMIT 1',
        [user.id, cleanPhone]
      );

      return {
        user,
        isNew,
        worker: workerRes.rows[0] ? mapWorkerRow(workerRes.rows[0]) : null,
        employer: employerRes.rows[0] || null,
      };
    });

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Full state hydration ───────────────────────────────────────────────────
app.get('/api/state', async (_req, res) => {
  try {
    const [workers, employers, jobs, agreements, payments, reviews, disputes] = await Promise.all([
      pool.query('SELECT * FROM workers ORDER BY created_at DESC'),
      pool.query('SELECT * FROM employers ORDER BY created_at DESC'),
      pool.query('SELECT * FROM jobs ORDER BY created_at DESC'),
      pool.query('SELECT * FROM agreements ORDER BY created_at DESC'),
      pool.query('SELECT * FROM payments ORDER BY created_at DESC'),
      pool.query('SELECT * FROM reviews ORDER BY created_at DESC'),
      pool.query('SELECT * FROM disputes ORDER BY created_at DESC'),
    ]);

    res.json({
      workers: workers.rows.map(mapWorkerRow),
      employers: employers.rows.map(r => ({
        id: r.id,
        user_id: r.user_id,
        phone: r.phone,
        name: r.name,
        nameRoman: r.name_roman,
        city: r.city,
      })),
      jobs: jobs.rows,
      agreements: agreements.rows,
      payments: payments.rows,
      reviews: reviews.rows,
      disputes: disputes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Workers ────────────────────────────────────────────────────────────────
app.post('/api/workers', async (req, res) => {
  const w = req.body;
  try {
    const saved = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO workers (id, user_id, phone, name, name_roman, trade, trade_hindi, city, area, daily_rate, language, available_today, voice_profile_text, jobs_done, jobs_on_time)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           trade = EXCLUDED.trade,
           trade_hindi = EXCLUDED.trade_hindi,
           city = EXCLUDED.city,
           area = EXCLUDED.area,
           daily_rate = EXCLUDED.daily_rate,
           available_today = EXCLUDED.available_today,
           voice_profile_text = EXCLUDED.voice_profile_text,
           jobs_done = EXCLUDED.jobs_done,
           jobs_on_time = EXCLUDED.jobs_on_time
         RETURNING *`,
        [
          w.id, w.user_id || null, w.phone || null, w.name, w.nameRoman || null,
          w.trade, w.tradeHindi || null, w.city, w.area || null, w.daily_rate,
          w.language || 'hi-IN', w.available_today ?? true, w.voice_profile_text || null,
          w.jobs_done || 0, w.jobs_on_time || 0,
        ]
      );
      return mapWorkerRow(rows[0]);
    });
    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Jobs ───────────────────────────────────────────────────────────────────
app.post('/api/jobs', async (req, res) => {
  const j = req.body;
  try {
    const { rows } = await pool.query(
      `INSERT INTO jobs (id, employer_id, trade, date_time, place, pay, workers_needed, status, description)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status
       RETURNING *`,
      [j.id, j.employer_id, j.trade, j.date_time || null, j.place, j.pay, j.workers_needed || 1, j.status || 'open', j.description || null]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/jobs/:id', async (req, res) => {
  const { status } = req.body;
  try {
    const { rows } = await pool.query(
      'UPDATE jobs SET status = $1 WHERE id = $2 RETURNING *',
      [status, req.params.id]
    );
    res.json(rows[0] || null);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Agreements + Hold Payment (Transactional) ──────────────────────────────
app.post('/api/agreements', async (req, res) => {
  const { agreement, payment } = req.body;
  try {
    const result = await withTransaction(async (client) => {
      const agrRes = await client.query(
        `INSERT INTO agreements (id, job_id, worker_id, terms, worker_confirmed_at, employer_confirmed_at, recording_consent, recording_transcript)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO UPDATE SET
           worker_confirmed_at = EXCLUDED.worker_confirmed_at,
           employer_confirmed_at = EXCLUDED.employer_confirmed_at
         RETURNING *`,
        [
          agreement.id, agreement.job_id, agreement.worker_id, JSON.stringify(agreement.terms),
          agreement.worker_confirmed_at, agreement.employer_confirmed_at,
          !!agreement.recording_consent, agreement.recording_transcript || null,
        ]
      );

      let pmtRow = null;
      if (payment) {
        const pmtRes = await client.query(
          `INSERT INTO payments (id, job_id, amount, state)
           VALUES ($1,$2,$3,$4)
           ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()
           RETURNING *`,
          [payment.id, payment.job_id, payment.amount, payment.state || 'hold']
        );
        pmtRow = pmtRes.rows[0];
      }

      await client.query(`UPDATE jobs SET status = 'in_progress' WHERE id = $1`, [agreement.job_id]);

      return { agreement: agrRes.rows[0], payment: pmtRow };
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Payment Hold / Release (Transactional) ─────────────────────────────────
app.post('/api/payments', async (req, res) => {
  const p = req.body;
  try {
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO payments (id, job_id, amount, state)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()
         RETURNING *`,
        [p.id, p.job_id, p.amount, p.state || 'hold']
      );
      if (p.state === 'hold') {
        await client.query(`UPDATE jobs SET status = 'in_progress' WHERE id = $1`, [p.job_id]);
      }
      return rows[0];
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/payments/:id/release', async (req, res) => {
  try {
    const result = await withTransaction(async (client) => {
      const pmtRes = await client.query(
        `UPDATE payments SET state = 'released', updated_at = NOW() WHERE id = $1 RETURNING *`,
        [req.params.id]
      );
      const pmt = pmtRes.rows[0];
      if (!pmt) throw new Error('Payment not found');

      await client.query(`UPDATE jobs SET status = 'paid' WHERE id = $1`, [pmt.job_id]);

      const agrRes = await client.query('SELECT worker_id FROM agreements WHERE job_id = $1 LIMIT 1', [pmt.job_id]);
      if (agrRes.rows[0]?.worker_id) {
        await client.query(
          'UPDATE workers SET jobs_done = jobs_done + 1, jobs_on_time = jobs_on_time + 1 WHERE id = $1',
          [agrRes.rows[0].worker_id]
        );
      }
      return pmt;
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Disputes (Transactional) ───────────────────────────────────────────────
app.post('/api/disputes', async (req, res) => {
  const d = req.body;
  try {
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO disputes (id, job_id, employer_note, status, resolution)
         VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [d.id, d.job_id, d.employer_note, 'open', null]
      );
      await client.query(`UPDATE jobs SET status = 'disputed' WHERE id = $1`, [d.job_id]);
      return rows[0];
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/disputes/:id/resolve', async (req, res) => {
  const { resolution } = req.body; // 'released' | 'refunded'
  try {
    const result = await withTransaction(async (client) => {
      const dispRes = await client.query(
        `UPDATE disputes SET status = 'resolved', resolution = $1 WHERE id = $2 RETURNING *`,
        [resolution, req.params.id]
      );
      const dispute = dispRes.rows[0];
      if (!dispute) throw new Error('Dispute not found');

      await client.query(
        `UPDATE payments SET state = $1, updated_at = NOW() WHERE job_id = $2`,
        [resolution === 'released' ? 'released' : 'refunded', dispute.job_id]
      );
      await client.query(
        `UPDATE jobs SET status = $1 WHERE id = $2`,
        [resolution === 'released' ? 'paid' : 'cancelled', dispute.job_id]
      );
      return dispute;
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Reviews & Callbacks ────────────────────────────────────────────────────
app.post('/api/reviews', async (req, res) => {
  const r = req.body;
  try {
    const { rows } = await pool.query(
      'INSERT INTO reviews (id, job_id, worker_id, text) VALUES ($1,$2,$3,$4) RETURNING *',
      [r.id, r.job_id, r.worker_id || null, r.text]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/callbacks', async (req, res) => {
  const c = req.body;
  try {
    const { rows } = await pool.query(
      'INSERT INTO callback_requests (id, user_id, reason) VALUES ($1,$2,$3) RETURNING *',
      [c.id, c.user_id || null, c.reason || 'repeated_failure']
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Groq Conversational Call Proxy ─────────────────────────────────────────
app.post('/api/ai/chat', async (req, res) => {
  const { messages = [], systemPrompt = '', apiKey } = req.body || {};
  const key = process.env.GROQ_API_KEY || apiKey;
  if (!key) {
    return res.status(400).json({ error: 'No Groq API key configured' });
  }
  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages,
        ],
      }),
    });
    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: errText });
    }
    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content || '{}';
    let parsed = {};
    try { parsed = JSON.parse(content); } catch { parsed = { reply: content }; }
    res.json(parsed);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start server with retry for Postgres readiness in Docker
async function start() {
  for (let i = 0; i < 15; i++) {
    try {
      await initDb();
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`Kaam Pukar backend listening on port ${PORT}`);
      });
      return;
    } catch (err) {
      console.log(`Waiting for Postgres (${i + 1}/15):`, err.message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  console.error('Failed to connect to Postgres after 15 attempts.');
  process.exit(1);
}

start();
