FROM node:22.22.1-bookworm-slim AS ui
WORKDIR /ui
COPY redesign/package*.json ./
RUN npm ci --legacy-peer-deps --no-audit --no-fund
COPY redesign/ ./
RUN bash build.sh

FROM python:3.14.4-slim-bookworm
WORKDIR /studio
COPY app/ app/
COPY adapters/ adapters/
COPY workers/ workers/
COPY models/registry.json models/
COPY config/platform.json config/
COPY workflows/ workflows/
COPY --from=ui /ui/dist/ redesign/dist/
RUN mkdir /data && chown 10001:10001 /data
ENV STUDIO_DATA=/data PYTHONDONTWRITEBYTECODE=1
USER 10001:10001
CMD ["python","-m","app"]
