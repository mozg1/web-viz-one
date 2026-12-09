FROM node:22-alpine

WORKDIR /app

# Copy only runtime files needed to serve the visualizer
COPY package.json server.js ./
COPY SoundVisualizer ./SoundVisualizer

# Remove IDE metadata if present inside SoundVisualizer
RUN rm -rf ./SoundVisualizer/.idea

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080

EXPOSE 8080

USER node

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1

CMD ["node", "server.js"]
