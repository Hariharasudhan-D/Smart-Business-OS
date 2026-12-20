# Deploy Shop AI

Groq hosts openai/gpt-oss-20b. Vercel runs the FastAPI service. Keep the Java API and its database running separately. The service verifies the admin session at /auth/me. Groq selects a read-only function and receives the retrieved report or matching records to generate an answer. This is structured RAG. Direct record lookup requires a database connection.

Questions, recent messages and retrieved data can reach Groq, including customer and supplier details. Review your data sharing requirements before enabling it. Use only trusted HTTPS service URLs because the clients send admin tokens to the chat service and it forwards them to the business API.

1. Commit the app_ai_chatbot folder and the changed client files to your repository. Keep .env and .venv out of Git.
2. In Vercel choose Add New Project, import the repository and set Root Directory to app_ai_chatbot. Select FastAPI and leave build, install and output overrides empty. The entry point is server.py with a top-level app. See [Vercel FastAPI deployment](https://vercel.com/docs/frameworks/backend/fastapi).
3. Add the production environment variables below. Replace the placeholders and confirm the business URL is the same API used for login. CHAT_ORIGINS accepts comma-separated browser origins without paths. Native clients do not require an origin.
   
   ```dotenv
   GROQ_API_KEY=<your private Groq key>
   GROQ_MODEL=openai/gpt-oss-20b
   BUSINESS_API_URL=https://smart-business-os-ivmf.onrender.com/api
   CHAT_ORIGINS=https://your-dashboard.example.com
   CHAT_DATABASE_URL=postgresql://readonly_user:encoded_password@host:5432/postgres
   ```

   For full record lookup use a dedicated PostgreSQL login with schema usage and SELECT on the business columns in records.py only. Use the same database as BUSINESS_API_URL. Keep this secret on the server. Without it only the existing API reports, ranking and transaction searches are available. For local development CHAT_USE_LOCAL_BACKEND_DB=1 reads the existing backend/.env connection settings and enforces read-only transactions. Never enable this local option in production.

4. Deploy and visit https://your-chat.vercel.app/health. Expect status ok and configured true. This checks key presence only. Use the production domain accessible to your clients.
5. Set VITE_CHAT_URL=https://your-chat.vercel.app in the frontend build environment and rebuild the web dashboard. Set EXPO_PUBLIC_CHAT_URL=https://your-chat.vercel.app in the mobile build environment and rebuild or publish an eligible Expo update. Both clients append /api/chat. Never add the Groq key to either client. Redeploy after environment changes.
6. Sign in and ask “What were sales and purchases yesterday?” Compare totals and dates with the same report in the dashboard. Try “Compare that with the day before.” Dates use Asia/Kolkata. Profit means sales minus purchases. Search results are paginated. A reply labelled “No shop report used” has no retrieved evidence.

For local development set GROQ_API_KEY, GROQ_MODEL and BUSINESS_API_URL in app_ai_chatbot/.env and run npm start there with the existing Windows virtual environment. The local web client defaults to http://localhost:8090. A physical phone needs a reachable service URL. Use the HTTPS deployment for real credentials.

For browser connection errors check CHAT_ORIGINS. For 401 or 403 verify the API URL, sign in again and check Vercel deployment protection. For 502 check the provider key, model access and Java API availability. The in-memory request limits apply per instance. Configure shared rate limits before wider rollout.
