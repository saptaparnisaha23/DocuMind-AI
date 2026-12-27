FROM python:3.12-slim

WORKDIR /code

# Install system dependencies if any are needed
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY ./requirements.txt /code/requirements.txt
RUN pip install --no-cache-dir --upgrade -r /code/requirements.txt

COPY ./app /code/app
COPY ./services /code/services
COPY ./orjson.py /code/orjson.py

# Create necessary directories
RUN mkdir -p /code/uploads /code/chroma_db

# Expose port (Hugging Face Spaces / Render / standard app port)
EXPOSE 7860

# Run FastAPI backend using Uvicorn (supports Render $PORT and HF Spaces 7860)
CMD ["sh", "-c", "uvicorn app.api:app --host 0.0.0.0 --port ${PORT:-7860}"]
