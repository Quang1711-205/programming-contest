# Stage 1: Build NestJS Application
FROM node:20-alpine AS builder

WORKDIR /usr/src/app

# Install native compilation dependencies for bcrypt and other C++ modules
RUN apk add --no-cache python3 make g++ openssl

COPY package*.json ./
RUN npm ci --legacy-peer-deps

COPY prisma ./prisma
RUN npx prisma generate

COPY . .
RUN npm run build

# Remove development dependencies to keep node_modules minimal for production
RUN npm prune --production --legacy-peer-deps
# Stage 2: Production Run
FROM node:20-alpine

# Install Docker CLI and OpenSSL to execute docker commands and resolve Prisma engine libraries
RUN apk add --no-cache docker-cli openssl

WORKDIR /usr/src/app

# Copy built application and pre-compiled node_modules directly from builder
COPY --from=builder /usr/src/app/dist ./dist
COPY --from=builder /usr/src/app/node_modules ./node_modules
COPY --from=builder /usr/src/app/prisma ./prisma
COPY --from=builder /usr/src/app/package*.json ./

# Expose backend port
EXPOSE 3008

# Start backend application
CMD ["node", "dist/src/main"]
