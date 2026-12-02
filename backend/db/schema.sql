-- Superseded: the schema lives in /001_init.sql (users.role, memories and
-- memories.type included). This file only forwards to it so old instructions
-- (psql ... -f backend/db/schema.sql) still build a complete database.
\ir ../../001_init.sql
