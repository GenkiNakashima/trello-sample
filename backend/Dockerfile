# Build stage
FROM golang:alpine AS builder

WORKDIR /app

# Copy dependency files
COPY go.mod go.sum ./
RUN go mod download

# Copy source code
COPY . .

# Build statically linked binary
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-w -s" -o main ./cmd/main.go

# Run stage
FROM alpine:latest

# Install ca-certificates in case the app makes external HTTPS queries
RUN apk --no-cache add ca-certificates

WORKDIR /app

# Copy compiled binary
COPY --from=builder /app/main .

# Pre-create uploads directory
RUN mkdir -p uploads/thumbnails

EXPOSE 8080

CMD ["./main"]
