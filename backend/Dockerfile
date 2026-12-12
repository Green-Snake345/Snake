FROM python:3.11.14

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

RUN mkdir -p /data

ENV PORT=8000

EXPOSE 8000

CMD ["python", "main.py"]
