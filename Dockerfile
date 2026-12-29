FROM node:22-alpine
WORKDIR /app
COPY package.json server.js index.html styles.css app.js byok.js generator.js backend.js README.md ./
ENV NODE_ENV=production PORT=8787 DATA_FILE=/data/db.json
VOLUME ["/data"]
EXPOSE 8787
USER node
CMD ["node", "server.js"]
