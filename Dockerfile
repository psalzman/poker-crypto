# Stage 1: Build the React frontend
FROM node:20-alpine AS client-build
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# Stage 2: Production server
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY server/ ./server/
COPY db/ ./db/

# Copy built frontend from stage 1
COPY --from=client-build /app/client/dist ./client/dist

EXPOSE 3000

CMD ["node", "server/index.js"]