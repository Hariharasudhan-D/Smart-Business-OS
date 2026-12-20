"""Real Groq model, synthetic business data. Does not use a real admin token."""
import asyncio
import json
import os
import sys
from pathlib import Path
import httpx
from dotenv import load_dotenv
from agent import ChatAgent, ChatRequest

async def main():
    load_dotenv(Path(__file__).with_name('.env'))
    async def fixture(request):
        return httpx.Response(200, json={'totals': {'sales':8500,'purchases':2000,'profit':6500,'orders':12,'delivery':100}, 'items': [], 'total':0, 'hasMore':False})
    async with httpx.AsyncClient(transport=httpx.MockTransport(fixture)) as client:
        agent = ChatAgent(os.getenv('GROQ_API_KEY',''),os.getenv('GROQ_MODEL','openai/gpt-oss-20b'),'https://fixture.invalid/api',client=client)
        tamil = '--tamil' in sys.argv
        questions = ['எப்படி இருக்கீங்க?', 'என் பெயர் என்ன?', '2026 நவம்பர் ஒன்றாம் தேதி விற்பனையும் கொள்முதலும் எவ்வளவு?'] if tamil else ['How are you?', 'What is my name?', 'What were sales and purchases on 1 November 2026?']
        for question in questions:
            result = await agent.chat(ChatRequest(question=question,displayName='பிரியா' if tamil else 'Priya', voice=tamil, language='ta' if tamil else 'en'), 'Bearer synthetic-only')
            if tamil:
                assert any('\u0b80' <= c <= '\u0bff' for c in result['answer']), 'Expected a Tamil answer'
                if question == 'என் பெயர் என்ன?':
                    assert 'பிரியா' in result['answer'], 'The supplied display name must be preserved'
                if 'கொள்முதல்' in question:
                    digits = result['answer'].replace(',', '')
                    assert '8500' in digits and '2000' in digits, 'Keep the exact report amounts as digits'
            print(json.dumps({'test':'synthetic data, live Groq','question':question,**result},ensure_ascii=True))

if __name__ == '__main__':
    asyncio.run(main())
