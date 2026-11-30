-- Kaam Pukar PostgreSQL Schema

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  phone TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('worker', 'employer', 'mediator')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workers (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  phone TEXT,
  name TEXT NOT NULL,
  name_roman TEXT,
  trade TEXT NOT NULL,
  trade_hindi TEXT,
  city TEXT NOT NULL,
  area TEXT,
  daily_rate INTEGER NOT NULL,
  language TEXT DEFAULT 'hi-IN',
  available_today BOOLEAN DEFAULT TRUE,
  voice_profile_text TEXT,
  jobs_done INTEGER DEFAULT 0,
  jobs_on_time INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS employers (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  phone TEXT,
  name TEXT NOT NULL,
  name_roman TEXT,
  city TEXT DEFAULT 'Chandigarh',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  employer_id TEXT NOT NULL,
  trade TEXT NOT NULL,
  date_time TIMESTAMPTZ,
  place TEXT NOT NULL,
  pay INTEGER NOT NULL,
  workers_needed INTEGER DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'open',
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agreements (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  worker_id TEXT NOT NULL,
  terms JSONB NOT NULL,
  worker_confirmed_at TIMESTAMPTZ,
  employer_confirmed_at TIMESTAMPTZ,
  recording_consent BOOLEAN DEFAULT FALSE,
  recording_transcript TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'hold' CHECK (state IN ('hold', 'released', 'refunded')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  worker_id TEXT,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS disputes (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  employer_note TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  resolution TEXT CHECK (resolution IN ('released', 'refunded') OR resolution IS NULL),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS callback_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
