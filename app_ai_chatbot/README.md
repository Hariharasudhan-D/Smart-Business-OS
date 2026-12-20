# Shop AI chatbot

Follow [Deploy Shop AI on Vercel](VERCEL.md) to connect the web and mobile clients.

**The active backend is now Python + FastAPI + LangGraph + LangChain ChatGroq.**
Use [PYTHON_SETUP.md](PYTHON_SETUP.md) for current startup, tests and deployment.
The Node.js files and instructions below are retained as a reference to the earlier version;
they are not used by the Python server or the Docker image. `npm start` now starts Python.

## 1. Put the Groq key here

Open `D:\Program\sample POS\app_ai_chatbot\.env` and set:

```dotenv
GROQ_API_KEY=gsk_your_real_key_here
GROQ_MODEL=openai/gpt-oss-20b
BUSINESS_API_URL=https://smart-business-os-ivmf.onrender.com/api
PORT=8090
HOST=127.0.0.1
```

The `.env` file is ignored by Git. Keep it on the server; never copy it into a client.
Create a key at https://console.groq.com/keys. The model is configurable; use a model
available to your account that supports local function calling.

## 2. Start and test the service

Node.js 22+ is required. There are no npm packages to install.

```powershell
cd "D:\Program\sample POS\app_ai_chatbot"
npm test
npm start
```

Open http://127.0.0.1:8090/health to check that the service is running.
`configured: true` only means a key was supplied, not that Groq accepted it.

The endpoint is `POST /api/chat`. It requires the same Bearer admin token that your
mobile app already uses. Example request body:

```json
{"question":"What were sales and profit yesterday?","history":[]}
```

History accepts up to 12 user/assistant text messages. Responses contain `answer`,
`sources` (report function names and date ranges), and `asOf` (retrieval time).
The service validates the admin token against the business backend before contacting Groq.
It forwards the token only to the configured business backend, never to Groq.

## What this first version supports

- Sales, purchases, profit, delivery charges and order counts for a date range.
- Day/month/year breakdowns and comparisons between periods.
- Paginated sales searches by customer, cake text or invoice, using order dates.
- Follow-up questions using the current screen's in-memory conversation.

Rankings of best-selling cakes/top customers, future predictions, stock reports,
and record creation/deletion are not implemented. A page of orders is never a complete
ranking. The model is instructed to explain those limitations. Profit uses the current
business report's definition (sales minus purchases), not tax/accounting net profit.

Groq receives the question, supplied chat history and the retrieved reporting results
(which can include customer names and order details). Chat is not stored by this service.
Answers can still be mistaken; check the shown report dates and your Data screen.
Per-IP limits are conservative: behind a reverse proxy the shared proxy IP may apply
one quota to all users. Set proxy/edge limits appropriately before a wider rollout.

## Verification

`npm test` uses mock Groq/business responses and verifies authorization, tool validation,
the reporting tool loop and rejection of unsupported/unsourced output. It makes no paid
Groq calls. A real response requires your API key and an active shop admin sign-in.

References: https://console.groq.com/docs/tool-use/local-tool-calling and
https://console.groq.com/docs/models
