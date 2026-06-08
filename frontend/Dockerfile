FROM node:20-alpine

WORKDIR /app

# Copy package configurations
COPY package.json package-lock.json ./

# Install dependencies cleanly
RUN npm ci

# Copy all source files
COPY . .

EXPOSE 5173

# Bind to 0.0.0.0 so Vite is accessible from outside the container
CMD ["npm", "run", "dev", "--", "--host"]
