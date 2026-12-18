# Single-stage image: the container also runs migrations and the CSV seed on start,
# which need the dev tools (tsx, drizzle). Simple beats small for a take-home.
FROM node:24-alpine

WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
# A Windows checkout may have turned the start-up script's line endings into CRLF; sh needs LF.
RUN sed -i 's/\r$//' docker/entrypoint.sh && npm run build

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATA_DIR=/app/data

EXPOSE 3000
CMD ["sh", "docker/entrypoint.sh"]
