#!/usr/bin/env bash
# Postgres 16 de desenvolvimento, sem Docker. Pode ser chamado quantas vezes quiser.
#
#   scripts/dev-db.sh            sobe o servidor e garante os bancos ap_dev e ap_test
#   scripts/dev-db.sh 28 demo    também garante ap_28 e ap_demo
#   scripts/dev-db.sh --stop     desliga
#
# Só atende em 127.0.0.1:5433. As senhas são públicas de propósito: aqui só entra dado fictício.
set -euo pipefail

PORT=5433
DATA=/tmp/ap-pg
OWNER=agenda_peso
APP=agenda_peso_app

for dir in /usr/lib/postgresql/16/bin "$(pg_config --bindir 2>/dev/null || true)" /opt/homebrew/opt/postgresql@16/bin; do
  [ -x "$dir/initdb" ] && BIN=$dir && break
done
if [ -z "${BIN:-}" ]; then
  echo "Não achei o Postgres 16. Instale-o ou use: docker compose up -d" >&2
  exit 1
fi

# O Postgres se recusa a rodar como root. Nesse caso, quem roda é o usuário postgres.
as_server() {
  if [ "$(id -u)" = 0 ]; then
    (cd / && runuser -u postgres -- "$@")
  else
    "$@"
  fi
}
admin() { as_server "$BIN/psql" -X -q -A -t -v ON_ERROR_STOP=1 -h "$DATA" -p "$PORT" -U postgres "$@"; }
running() { as_server "$BIN/pg_ctl" -D "$DATA" status >/dev/null 2>&1; }

if [ "${1:-}" = --stop ]; then
  if running; then as_server "$BIN/pg_ctl" -D "$DATA" -m fast -w stop >/dev/null; fi
  echo "Postgres desligado."
  exit 0
fi

for name in "$@"; do
  if [[ ! $name =~ ^[a-z0-9_]{1,40}$ ]]; then
    echo "Nome de banco inválido: $name. Use só letras minúsculas, números e _." >&2
    exit 2
  fi
done

# Duas chamadas ao mesmo tempo criariam a mesma pasta. O servidor não pode herdar a trava (9>&-),
# senão ela só se soltaria quando ele desligasse.
exec 9>"$DATA.lock"
if command -v flock >/dev/null; then flock -w 60 9; fi

if [ ! -f "$DATA/PG_VERSION" ]; then
  mkdir -p "$DATA"
  if [ "$(id -u)" = 0 ]; then chown postgres "$DATA"; fi
  as_server "$BIN/initdb" -D "$DATA" -U postgres -E UTF8 --locale=C.UTF-8 --auth-local=trust --auth-host=scram-sha-256 \
    >/dev/null 9>&-
fi

if ! running; then
  # Sem fsync os testes ficam bem mais rápidos, e uma queda de energia só custa dado fictício.
  as_server "$BIN/pg_ctl" -D "$DATA" -l "$DATA/server.log" -w -o "-p $PORT -h 127.0.0.1 -k $DATA -c max_connections=300 -c fsync=off" \
    start >/dev/null 9>&-
fi

# O dono faz as migrações. A aplicação só lê e grava; quem dá as permissões dela é scripts/migrate.ts.
admin -d postgres <<SQL
do \$\$ begin
  if not exists (select from pg_roles where rolname = '$OWNER') then
    create role $OWNER login createdb password '$OWNER';
  end if;
  if not exists (select from pg_roles where rolname = '$APP') then
    create role $APP login password '$APP';
  end if;
end \$\$;
-- Na hospedagem o dono também cria o papel da aplicação. Aqui ele precisa poder o mesmo.
alter role $OWNER createrole;
SQL

for name in dev test "$@"; do
  if [ -z "$(admin -d postgres -c "select 1 from pg_database where datname = 'ap_$name'")" ]; then
    admin -d postgres -c "create database ap_$name owner $OWNER"
  fi
done
last=dev
if [ $# -gt 0 ]; then last=${!#}; fi

cat <<TEXT
Postgres em 127.0.0.1:$PORT. Bancos: $(admin -d postgres -c "select string_agg(datname, ', ' order by datname) from pg_database where datname like 'ap\_%'")
DATABASE_OWNER_URL=postgres://$OWNER:$OWNER@127.0.0.1:$PORT/ap_$last
DATABASE_URL=postgres://$APP:$APP@127.0.0.1:$PORT/ap_$last
TEXT
