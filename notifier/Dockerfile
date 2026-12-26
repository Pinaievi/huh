FROM python:3.13-slim

ENV PYTHONUNBUFFERED=1
WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY *.py ./
COPY handlers ./handlers
COPY messengers ./messengers

RUN useradd --system --uid 1001 notifier
USER notifier

ENV NOTIFIER_API_HOST=0.0.0.0
EXPOSE 8080

CMD ["python", "main.py"]
