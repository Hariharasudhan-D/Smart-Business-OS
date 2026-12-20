import asyncio
import json
import os
import re
import time
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import ValidationError
from agent import ChatAgent, ChatError, ChatRequest
from presentation import answer_blocks

load_dotenv(Path(__file__).with_name('.env'))
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
origins = os.getenv('CHAT_ORIGINS', 'http://localhost:5173,http://localhost:8081')
app.add_middleware(CORSMiddleware,
                   allow_origins=[o.strip().rstrip('/') for o in origins.split(',') if o.strip()],
                   allow_methods=['POST'], allow_headers=['Authorization', 'Content-Type'])
active: set[str] = set()
limits: dict[str, tuple[float, int]] = {}


@app.middleware('http')
async def headers(request, call_next):
    response = await call_next(request)
    response.headers['Cache-Control'] = 'no-store'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    return response


@app.get('/health')
async def health():
    return {'status': 'ok', 'configured': bool(os.getenv('GROQ_API_KEY')), 'backend': 'python-langgraph'}


@app.post('/api/chat')
async def chat(request: Request):
    token = request.headers.get('authorization', '')
    if not re.fullmatch(r'Bearer [^\s]+', token):
        return JSONResponse({'message': 'Please sign in.'}, status_code=401)
    now, ip = time.monotonic(), request.client.host if request.client else 'unknown'
    for key in list(limits):
        if limits[key][0] < now:
            del limits[key]
    until, count = limits.get(ip, (now + 60, 0))
    if (len(limits) >= 10000 and ip not in limits) or count >= 12 or token in active or len(active) >= 20:
        return JSONResponse({'message': 'Please wait before asking again.'}, status_code=429)
    limits[ip] = (until, count + 1)
    active.add(token)
    try:
        if not request.headers.get('content-type', '').startswith('application/json'):
            raise ChatError(415, 'Send JSON.')
        raw = bytearray()
        async for chunk in request.stream():
            raw.extend(chunk)
            if len(raw) > 65536:
                raise ChatError(413, 'Question is too long.')
        data = ChatRequest.model_validate(json.loads(raw))
        agent = ChatAgent(os.getenv('GROQ_API_KEY', ''), os.getenv('GROQ_MODEL', 'openai/gpt-oss-20b'),
                          os.getenv('BUSINESS_API_URL', 'https://smart-business-os-ivmf.onrender.com/api'))
        async with asyncio.timeout(150):
            result = await agent.chat(data, token)
            if not data.voice and 'blocks' not in result:
                result['blocks'] = answer_blocks(result['answer'])
            return result
    except (ValidationError, ValueError):
        return JSONResponse({'message': 'Invalid question, display name or chat history.'}, status_code=400)
    except ChatError as error:
        return JSONResponse({'message': error.message}, status_code=error.status)
    except Exception:
        # Never echo SDK exceptions: they may contain provider responses or credentials.
        return JSONResponse({'message': 'Unable to get an answer. Check the AI service and retry.'}, status_code=502)
    finally:
        active.discard(token)


if __name__ == '__main__':
    import uvicorn
    uvicorn.run(app, host=os.getenv('HOST', '127.0.0.1'), port=int(os.getenv('PORT', '8090')), access_log=False)
