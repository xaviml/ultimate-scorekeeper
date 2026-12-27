# Nightly pg_dump to S3-compatible object storage. Its version of Postgres must
# not be older than the database's.
FROM postgres:18-alpine
RUN apk add --no-cache rclone
# Where pg_dump finds the certificates for ?sslmode=verify-full.
ENV PGSSLROOTCERT=/etc/ssl/certs/ca-certificates.crt
# rclone is configured by the environment alone.
ENV RCLONE_CONFIG=/dev/null
COPY --chmod=755 backup.sh /usr/local/bin/backup
# Every night at 03:00 UTC, with its output in the container's log.
RUN echo '0 3 * * * backup > /proc/1/fd/1 2>&1' | crontab -
CMD ["crond", "-f"]
