-- Roda uma vez, quando o volume nasce. Os mesmos papéis e bancos de scripts/dev-db.sh.
CREATE ROLE agenda_peso_app LOGIN PASSWORD 'agenda_peso_app';
CREATE DATABASE ap_test OWNER agenda_peso;
