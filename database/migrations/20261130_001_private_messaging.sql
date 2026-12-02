-- BẢN CHUẨN BỊ. Chỉ chạy trên Supabase sau khi chủ dự án phê duyệt.
-- Không sửa bảng, dữ liệu, quyền hoặc cách đăng nhập hiện có trong public/auth/storage.
-- Schema này chỉ dành cho backend PostgreSQL; KHÔNG thêm vào Exposed schemas của Data API.
BEGIN;

CREATE SCHEMA IF NOT EXISTS messaging;
REVOKE ALL ON SCHEMA messaging FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS messaging.threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_account_id text NOT NULL,
  customer_name text NOT NULL,
  building text NOT NULL CHECK (length(btrim(building)) > 0),
  room_id text NOT NULL,
  room_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz NOT NULL DEFAULT now(),
  last_message_id bigint,
  UNIQUE (customer_account_id, building)
);

CREATE TABLE IF NOT EXISTS messaging.messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  thread_id uuid NOT NULL REFERENCES messaging.threads(id) ON DELETE CASCADE,
  sender_account_id text NOT NULL,
  sender_name text NOT NULL,
  sender_role text NOT NULL CHECK (sender_role IN ('Admin', 'QuanLy', 'KhachThue')),
  client_id uuid NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000 AND body ~ '[^[:space:]]'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (thread_id, sender_account_id, client_id)
);

CREATE TABLE IF NOT EXISTS messaging.reads (
  thread_id uuid NOT NULL REFERENCES messaging.threads(id) ON DELETE CASCADE,
  account_id text NOT NULL,
  last_read_id bigint NOT NULL DEFAULT 0 CHECK (last_read_id >= 0),
  PRIMARY KEY (thread_id, account_id)
);

CREATE TABLE IF NOT EXISTS messaging.send_limits (
  account_id text PRIMARY KEY,
  attempts integer NOT NULL CHECK (attempts > 0),
  resets_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS messaging_threads_inbox ON messaging.threads(building, last_message_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS messaging_messages_history ON messaging.messages(thread_id, id DESC);
CREATE INDEX IF NOT EXISTS messaging_send_limits_expiry ON messaging.send_limits(resets_at);

ALTER TABLE messaging.threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE messaging.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE messaging.reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE messaging.send_limits ENABLE ROW LEVEL SECURITY;
-- Cố ý không cấp policy trực tiếp cho client. Mọi truy cập đi qua API xác thực của backend.
REVOKE ALL ON ALL TABLES IN SCHEMA messaging FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA messaging FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA messaging REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA messaging REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;

COMMIT;
