// Live Groq check using synthetic reports, never real company data or admin credentials.
import {createChat} from './chat.mjs';
const chat = createChat({apiKey:process.env.GROQ_API_KEY, model:process.env.GROQ_MODEL, businessUrl:'https://fixture.invalid/api',
  fetcher: async (url, options) => url.startsWith('https://fixture.invalid/')
    ? {ok:true,status:200,json:async()=>({from:'2026-11-01',to:'2026-11-01',totals:{sales:8500,purchases:2000,profit:6500,delivery:100,orders:12},rows:[]})}
    : fetch(url,options),
});
try {
  const result = await chat({question:'This is a synthetic integration test. Retrieve the business summary for 2026-11-01 and state sales, purchases and profit.'},'Bearer synthetic-fixture-only');
  console.log(JSON.stringify({test:'Live Groq with synthetic data (not company data)',...result}));
} catch(error) { console.error(error.message); process.exitCode=1; }
