-- Migration number: 0009 	 2026-12-04T03:15:58.139Z

ALTER TABLE guestbook DROP COLUMN country;
ALTER TABLE guestbook DROP COLUMN user_agent;
ALTER TABLE guestbook DROP COLUMN ip_address;
