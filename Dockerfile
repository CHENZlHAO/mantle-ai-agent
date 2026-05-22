FROM python:3.11-slim

WORKDIR /app

# Install system deps
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential curl && \
    rm -rf /var/lib/apt/lists/*

# Install Python deps
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && \
    pip install --no-cache-dir openclaw

# Copy backend code
COPY backend/ ./backend/
COPY contracts/ ./contracts/
COPY .env ./.env

# Create data directory
RUN mkdir -p /app/data

EXPOSE 8000

CMD ["python", "-m", "backend.main"]
