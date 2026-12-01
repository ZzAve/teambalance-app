#!/bin/sh
set -e
pg_ctl -D /app/pgdata -l /tmp/postgres.log -w -t 60 start
exec java -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -XX:AOTCache=app.aot -Dspring.aot.enabled=true -jar app.jar
