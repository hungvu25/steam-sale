# Stage 1: Build the frontend React app
FROM node:20-alpine AS frontend-builder
WORKDIR /app/frontend

# Install frontend dependencies
COPY frontend/package*.json ./
RUN npm install

# Build frontend static files
COPY frontend/ ./
RUN npm run build

# Stage 2: Build the backend server
FROM node:20-alpine
WORKDIR /app

# Install production backend dependencies
COPY package*.json ./
RUN npm install --only=production

# Copy backend source files
COPY server.js ./

# Copy compiled frontend build assets from stage 1
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

# Expose port and start
EXPOSE 5000
ENV PORT=5000
CMD ["npm", "start"]
