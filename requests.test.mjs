import {test} from 'node:test';
import assert from 'node:assert/strict';
import {POST} from './api/requests.js';
const origin='https://shapemania.vickand.com';
const submit=(data={},host=origin)=>POST(new Request(origin+'/api/requests',{method:'POST',
  headers:{origin:host,accept:'application/json'},body:new URLSearchParams({'form-name':'shape-account-deletion',confirm:'DELETE',...data})}));
const verified={'account-proof':'fake-test-only'};
test('signed handoff uses only Firebase, shows deadline and does not echo personal fields',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async(url,params)=>{
    assert.equal(url,'https://europe-west1-shapemania05.cloudfunctions.net/deletionProof');
    assert.deepEqual(JSON.parse(params.body),{proof:'fake-test-only',confirm:'DELETE'});
    return Response.json({state:'scheduled',dueMs:1900000000000,owner:'ignored',nonce:'hidden'});
  });
  const reply=await submit({...verified,email:'not-an-identifier',owner:'ignored'});
  assert.deepEqual(await reply.json(),{ok:true,state:'scheduled',dueMs:1900000000000});
  assert.equal(fetch.mock.callCount(),1);
});
test('refuse missing consent, unverified player tag alone, foreign origin and stale links',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:403}));
  assert.equal((await submit({...verified,confirm:'NO'})).status,400);
  assert.equal((await submit({'player-tag':'name'})).status,400);
  assert.equal((await submit(verified,'https://example.org')).status,403);
  assert.equal(fetch.mock.callCount(),0);
  assert.equal((await submit(verified)).status,403);
  assert.equal(fetch.mock.callCount(),1);
});
test('outage does not fall back to email or report success',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('offline');});
  assert.equal((await submit(verified)).status,503);
  assert.equal(fetch.mock.callCount(),1);
});
test('unverified request requires manual verification, no Firebase submission',async t=>{
  const key=process.env.RESEND_API_KEY;
  try {
    process.env.RESEND_API_KEY='mock';
    const fetch=t.mock.method(globalThis,'fetch',async(url,params)=>{
      assert.equal(url,'https://api.resend.com/emails');
      assert.match(JSON.parse(params.body).text,/Verify ownership/);
      return Response.json({id:'local-only'});
    });
    assert.equal((await submit({email:'test@example.com',platform:'ios'})).status,200);
    assert.equal(fetch.mock.callCount(),1);
  } finally { if(key===undefined)delete process.env.RESEND_API_KEY;else process.env.RESEND_API_KEY=key; }
});
