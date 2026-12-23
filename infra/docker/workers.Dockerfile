# syntax=docker/dockerfile:1.7
# DentaCarve Python workers (mesh previews, DICOM de-identification). Build context = repo root:
#   docker build -f infra/docker/workers.Dockerfile -t dentaforge-workers .
# Same handler as the Vercel functions (dd_workers.service.WorkerHandler) behind
# the threaded HTTP server; the API calls it at WORKER_URL with x-worker-secret.
FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 \
    WORKER_HOST=0.0.0.0 WORKER_PORT=4100
WORKDIR /app
COPY workers/python/requirements.txt ./requirements.txt
RUN pip install --upgrade pip && pip install -r requirements.txt
COPY workers/python/dd_workers ./dd_workers
COPY workers/python/api ./api
RUN useradd --create-home --uid 10001 worker
USER worker
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:4100/api/health',timeout=4).status==200 else 1)"
CMD ["python", "-m", "dd_workers.devserver"]
