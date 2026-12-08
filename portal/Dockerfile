# ==============================================================================
# StarMeet Local Neo-Brutalism Portal & SQLite Backend (Zero npm Dependencies)
# Uses Node.js 22 built-in node:sqlite + node:http + node:crypto
# ==============================================================================
FROM node:22-alpine

WORKDIR /app

COPY server.js /app/server.js
COPY public /app/public

RUN printf '{"type":"module"}
' > /app/package.json && mkdir -p /data && chown -R node:node /app /data

USER node

ENV NODE_ENV=production
ENV PORTAL_PORT=3080
ENV STARMEET_DB_PATH=/data/starmeet.db

EXPOSE 3080

CMD ["node", "--experimental-sqlite", "/app/server.js"]
