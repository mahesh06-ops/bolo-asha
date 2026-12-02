FROM node:22-bookworm-slim
WORKDIR /app
ENV PORT=4173 HOST=0.0.0.0 DATA_DIR=/app/data
COPY package.json server.js index.html app.js style.css ./
RUN mkdir -p /app/data && chown -R node:node /app
USER node
EXPOSE 4173
CMD ["npm", "start"]
