FROM python:3.12-slim
WORKDIR /app
COPY server/requirements.txt server/requirements.txt
RUN pip install --no-cache-dir -r server/requirements.txt
COPY server server
COPY web web
ENV DATA_DIR=/data WEB_DIR=/app/web
VOLUME /data
EXPOSE 8088
CMD ["uvicorn", "server.main:app", "--host", "0.0.0.0", "--port", "8088", "--proxy-headers"]
