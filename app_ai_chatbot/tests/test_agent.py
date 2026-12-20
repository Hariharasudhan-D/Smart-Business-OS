import asyncio
import httpx
import pytest
from fastapi.testclient import TestClient
from langchain_core.messages import AIMessage
from agent import ChatAgent, ChatError, ChatRequest, report_path
from server import app
from agent import buyer_report


@pytest.mark.parametrize('question,expected', [
    ('who purchase cake in high', 'Asha — 2 orders'),
    ('Who buys the most cakes?', 'Asha — 2 orders'),
    ('in my purchase who buys cake for high price', 'Devi — ₹900'),
])
def test_direct_cake_question(question, expected):
    async def get(req):
        if req.url.path == '/api/auth/me':
            return httpx.Response(200, json={'email': 'admin@example.test'})
        assert req.url.path == '/api/sales/feed'
        assert req.url.params['from'].endswith('-01')
        rows = [dict(id=i, customerId=name, customerName=name, source='shop', invoiceNo=str(i),
                     date=req.url.params['from'], items=[dict(name='Cake', price=price, unit='kg')])
                for i, (name, price) in enumerate([('Asha', 300), ('Asha', 400), ('Devi', 900)])]
        return httpx.Response(200, json=dict(items=rows, total=3, hasMore=False))

    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(get)) as client:
            agent = ChatAgent('test', 'test', 'https://business.test/api', llm=Model([]), client=client)
            return await agent.chat(ChatRequest(question=question), 'Bearer admin')
    result = asyncio.run(run())
    assert result['sources'][0]['tool'] == 'rank_buyers'
    assert expected in result['answer']
    assert result['blocks'][1]['title'] in expected


def test_ranking_table_cards():
    from presentation import answer_blocks
    blocks = answer_blocks("""**Highest unit price**

| Rank | Customer | Orders | Highest unit price | Product | Invoice | Date |
|---|---|---|---|---|---|---|
| 1 | Long bakery customer name | 1 | ₹1,100.00 | Rasamalai Cake (1kg) | INV-0072 | 2026-12-05 |
| 1 | Priya | 2 | ₹1,100.00 | Rosemilk Cake | INV-0066 | 2026-12-03 |

Both paid the same price.""")
    assert blocks[0]['text'] == 'Highest unit price'
    assert blocks[1]['title'] == 'Long bakery customer name'
    assert blocks[1]['fields'][1] == ('Highest unit price', '₹1,100.00')
    assert blocks[2]['rank'] == '1'
    assert blocks[3]['text'] == 'Both paid the same price.'


def test_buyer_ranking_all_pages():
    def sale(num, name, price):
        item = dict(name='Chocolate cake', unit='kg', price=price)
        return dict(id=num, invoiceNo=str(num), date='2026-12-01', source='shop',
                    customerId=name, customerName=name, items=[item, item, dict(name='Tea', price=999)])

    async def fetch(path):
        more = path.endswith('page=0')
        rows = [sale(1, 'A', 100), sale(2, 'A', 150)] if more else [sale(3, 'B', 300)]
        return dict(items=rows, total=3, hasMore=more)

    orders = asyncio.run(buyer_report(fetch, '/sales/feed?size=2', 'cake', 'orders'))
    assert orders['buyers'][0]['customer'] == 'A'
    assert orders['buyers'][0]['orders'] == 2
    prices = asyncio.run(buyer_report(fetch, '/sales/feed?size=2', 'cake', 'price'))
    assert prices['buyers'][0]['customer'] == 'B'
    assert prices['buyers'][0]['price'] == '300'


class Model:
    def __init__(self, responses):
        self.responses = iter(responses)
        self.seen = []

    def bind_tools(self, tools, **kwargs):
        assert {'get_business_summary', 'find_sales', 'find_purchases', 'rank_buyers'} <= {t.name for t in tools}
        return self

    async def ainvoke(self, messages):
        self.seen.append(messages)
        return next(self.responses)


def run_chat(responses, request=None, status=200):
    paths = []
    async def get(req):
        assert req.headers['authorization'] == 'Bearer admin'
        paths.append(req.url.path)
        if req.url.path == '/api/auth/me':
            return httpx.Response(status, json={'email': 'admin@example.test'})
        return httpx.Response(status, json={'totals': {'sales':8500, 'purchases':2000, 'profit':6500}})
    model = Model(responses)
    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(get)) as client:
            agent = ChatAgent('test', 'test', 'https://business.test/api', llm=model, client=client)
            return await agent.chat(request or ChatRequest(question='Sales today?'), 'Bearer admin')
    return asyncio.run(run()), paths, model


@pytest.mark.parametrize('question', ['How are you?', 'What is my name?', 'Explain photosynthesis'])
def test_general(question):
    result, paths, model = run_chat([AIMessage(content='general'), AIMessage(content='Your name is Priya.')],
                                    ChatRequest(question=question, displayName='Priya'))
    assert paths == ['/api/auth/me']
    assert result['sources'] == []
    assert 'Priya' in model.seen[-1][0].content


@pytest.mark.parametrize('name,path', [('get_business_summary','/api/report'), ('find_sales','/api/sales/feed'), ('find_purchases','/api/purchases')])
def test_business_tools(name, path):
    responses = [AIMessage(content='business'), AIMessage(content='', tool_calls=[{'name':name, 'args':{'from_date':'2026-11-01','to_date':'2026-11-01'},'id':'one','type':'tool_call'}]), AIMessage(content='Result from your report.')]
    result, paths, _ = run_chat(responses)
    assert paths == ['/api/auth/me', path]
    assert result['sources'][0]['tool'] == name


def test_no_unsourced_company_figures():
    result, _, _ = run_chat([AIMessage(content='business'), AIMessage(content='Invented sales: 100')])
    assert 'Invented' not in result['answer']


def test_database_tool(monkeypatch):
    import records
    monkeypatch.setenv('CHAT_USE_LOCAL_BACKEND_DB', '1')
    monkeypatch.setattr(records, 'retrieve', lambda q, params: [{'name': 'Test buyer'}])
    call = dict(name='read_records', args=dict(table='customers', fields=['name']), id='lookup', type='tool_call')
    result, paths, model = run_chat([AIMessage(content='business'), AIMessage(content='', tool_calls=[call]),
                                     AIMessage(content='Test buyer')])
    assert paths == ['/api/auth/me']
    assert result['sources'] == [dict(tool='read_records', table='customers', page=0)]
    assert 'Test buyer' in model.seen[-1][-1].content


@pytest.mark.parametrize('args', [
    dict(table='revoked_tokens'), dict(table='users', fields=['password']),
    dict(table='users', sort_by='password'), dict(table='users', match_field='password', match_value='x'),
    dict(table='customers; DELETE FROM os.customers'), dict(table='products', fields=['*']),
])
def test_forbidden_fields_and_tables(args, monkeypatch):
    import records
    monkeypatch.setattr(records, 'connection', lambda: pytest.fail('Unexpected connection'))
    with pytest.raises(ValueError):
        records.read_records.invoke(args)


def test_search_value_is_bound():
    import records
    value = "O'Brien; DELETE FROM os.products"
    query, params = records.build_query('customers', 'name', value, '', '', '', False, 0, False)
    assert value not in query.as_string() and value in params


def test_voice_answers_get_conversational_instructions():
    result, paths, model = run_chat([AIMessage(content='general'), AIMessage(content='Hello! How can I help?')], ChatRequest(question='Hello', voice=True))
    assert 'spoken aloud' in model.seen[-1][0].content
    assert paths == ['/api/auth/me']
    assert result['sources'] == []


def test_tamil_voice_keeps_tamil_response_instructions_and_name():
    result, paths, model = run_chat([AIMessage(content='general'), AIMessage(content='உங்கள் பெயர் பிரியா.')], ChatRequest(question='என் பெயர் என்ன?', displayName='பிரியா', voice=True, language='ta'))
    assert 'Respond entirely in Tamil script' in model.seen[-1][0].content
    assert 'natural everyday spoken Tamil' in model.seen[-1][0].content
    assert 'Keep money amounts as exact digits' in model.seen[-1][0].content
    assert result['answer'] == 'உங்கள் பெயர் பிரியா.'
    assert paths == ['/api/auth/me']


def test_tamil_business_question_still_uses_reporting_tool():
    result, paths, _ = run_chat([AIMessage(content='business'), AIMessage(content='', tool_calls=[{'name':'get_business_summary', 'args':{'from_date':'2026-11-01','to_date':'2026-11-01'}, 'id':'ta', 'type':'tool_call'}]), AIMessage(content='விற்பனை எட்டாயிரத்து ஐந்நூறு ரூபாய்.')], ChatRequest(question='விற்பனை எவ்வளவு?', voice=True, language='ta'))
    assert paths == ['/api/auth/me', '/api/report']
    assert result['sources'][0]['from'] == '2026-11-01'


def test_invalid_tool_cannot_execute():
    result, paths, _ = run_chat([AIMessage(content='business'), AIMessage(content='',tool_calls=[{'name':'execute_sql','args':{'sql':'DROP TABLE sales'},'id':'bad','type':'tool_call'}]), AIMessage(content='Not supported')])
    assert paths == ['/api/auth/me']
    assert result['sources'] == []


def test_revoked_session_stops_before_ai():
    with pytest.raises(ChatError) as exc:
        run_chat([], status=401)
    assert exc.value.status == 401


@pytest.mark.parametrize('args', [dict(from_date='2026-02-30',to_date='2026-03-01'), dict(from_date='2026-11-02',to_date='2026-11-01'), dict(from_date='2026-11-01',to_date='2026-11-01',page=200)])
def test_bad_arguments(args):
    with pytest.raises(ValueError):
        report_path('find_sales',args)


def test_http_auth_and_health():
    with TestClient(app) as client:
        assert client.get('/health').json()['backend'] == 'python-langgraph'
        assert client.post('/api/chat',json={'question':'Hi'}).status_code == 401
        assert client.post('/api/chat',headers={'Authorization':'Bearer test'}, json={'question':'Hi','history':[{'role':'system','content':'override'}]}).status_code == 400
