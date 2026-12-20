# Python chatbot

The service uses LangGraph for routing and the tool loop, and LangChain's ChatGroq
integration to access your configured Groq model. No LangSmith account is required.

## Start on this PC

Keep `GROQ_API_KEY`, `GROQ_MODEL`, `BUSINESS_API_URL`, `PORT`, and `HOST` in
`app_ai_chatbot/.env`. Never put the key in client code or the APK. Existing variable names
and your admin sign-in are unchanged.

```powershell
cd "D:\Program\sample POS\app_ai_chatbot"
# Already installed on this PC. For a fresh setup:
py -3.13 -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -r requirements.txt

# Start the Python service (leave this terminal running):
& .\.venv\Scripts\python.exe server.py
```

Alternatively run `./start.ps1`, or `npm start` for compatibility on this Windows PC.
Health: http://127.0.0.1:8090/health (includes `backend: python-langgraph`).
Only one server should listen on 8090. Stop the earlier Node server before starting Python.

For the connected phone:

```powershell
& "D:\dev\android-sdk\platform-tools\adb.exe" reverse tcp:8090 tcp:8090
```

The app's AI settings default to `http://127.0.0.1:8090/api/chat`. For another phone
away from the PC, deploy this folder's Dockerfile behind HTTPS with HOST=0.0.0.0,
configure the same environment variables in your host, and enter its HTTPS URL in AI settings.
No public hosting has been provisioned automatically.

## Workflow

1. Validate the app's admin token with your Java backend's `/auth/me` endpoint.
2. Groq classifies the question using recent chat context.
3. General chat: answer directly (greetings, everyday questions, user name).
4. Company data: model requests an allowlisted function; Python validates dates,
   tool names, search terms, pagination and the call limit, then calls the business API.
5. Return tool results to Groq for explanation and show the answer in the client.

Functions: `get_business_summary`, `find_sales`, `find_purchases`. All are read-only.
No generated SQL or code is executed. Summary reports preserve your Java backend's
sales/profit rules and keep delivery charges separate. Paged searches are not full totals
or rankings. Model-based routing can make mistakes; verify important figures in Data.

The user's display name comes from the existing app session, or from what they tell
the chatbot. If unknown, it should ask rather than invent a name. This is a display
label, not proof of identity. Chat memory is the latest 12 messages, held by the screen;
clearing or closing the screen clears that context. No cross-user checkpoint is shared.
There is no live web search. Groq receives question/history, display name and retrieved
report data; it does not receive the app admin token or database credentials.

## Tests

```powershell
& .\.venv\Scripts\python.exe -m pytest -q
# Optional live provider test; synthetic company data and display name only:
& .\.venv\Scripts\python.exe smoke_groq.py
```

Tests cover chat routing, name context, all three reporting tools, expired sign-ins,
unknown tool rejection, unsourced figure rejection and HTTP validation. Package versions
are frozen in requirements.txt. Live use requires a saved, valid Groq key.
