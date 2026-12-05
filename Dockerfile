# Deloa: dependency-free Node server with a SQLite file. Mount a persistent volume at /data.
FROM node:24-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY public ./public
ENV NODE_ENV=production PORT=8080 DB_PATH=/data/deloa.sqlite TRUST_PROXY=true
VOLUME /data
EXPOSE 8080
USER node
CMD ["node", "src/server.mjs"]
