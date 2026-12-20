FROM python:3.13-slim
WORKDIR /app
ENV HOST=0.0.0.0 PORT=8090 PYTHONUNBUFFERED=1
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY agent.py server.py records.py presentation.py ./
RUN useradd --create-home chatbot
USER chatbot
EXPOSE 8090
CMD ["python", "server.py"]
