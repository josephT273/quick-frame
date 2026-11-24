FROM node:22-slim

WORKDIR /app

# Install native runtime libs required by sharp
RUN apt-get update && apt-get install -y --no-install-recommends \
    libvips42 \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json ./
RUN npm install

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["npm", "run", "start"]
