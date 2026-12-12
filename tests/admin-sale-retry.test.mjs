import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {adminSaleKey,readAdminSale,commitAdminSale,withAdminSaleLock} from '../lib/admin-sale-retry.ts';
const product='00000000-0000-4000-8000-000000000001';
const request='00000000-0000-4000-8000-000000000002';
const sale='00000000-0000-4000-8000-000000000003';
const draft={p_product_id:product,p_quantity:2,p_payment_method:'efectivo',productName:'Cera QA'};
const receipt={sale_id:sale,sale_total:160};
const key=adminSaleKey('owner-qa');
class MemoryStorage {
  values=new Map();
  getItem(k){return this.values.get(k) ?? null;}
  setItem(k,v){this.values.set(k,v);}
  removeItem(k){this.values.delete(k);}
}
const options=storage=>({storage,key,makeId:()=>request,lookup:async()=>null,send:async()=>[receipt]});

test('sale identity persists before sending and a confirmed sale clears it',async()=>{
  const storage=new MemoryStorage();
  const result=await commitAdminSale({...options(storage),draft,send:async payload=>{
    assert.deepEqual(readAdminSale(storage,key).payload,payload);
    assert.equal(payload.p_request_id,request);
    return [receipt];
  }});
  assert.deepEqual(result,receipt);
  assert.equal(readAdminSale(storage,key),null);
  assert.notEqual(key,adminSaleKey('another-owner'));
});

test('lost response then reload reconciles the original sale without another write',async()=>{
  const storage=new MemoryStorage();let stock=5,writes=0;
  await assert.rejects(commitAdminSale({...options(storage),draft,send:async()=>{
    stock-=2;writes++;throw new Error('response lost after commit');
  }}));
  // New invocation has no in-memory state from the first screen.
  const result=await commitAdminSale({...options(storage),lookup:async payload=>{
    assert.equal(payload.p_request_id,request);return receipt;
  },send:async()=>{writes++;throw new Error('must not send twice');}});
  assert.equal(result.sale_total,160);assert.equal(stock,3);assert.equal(writes,1);
});

test('timeout before commit retries the identical payload even if stock was refreshed',async()=>{
  const storage=new MemoryStorage();let first;
  await assert.rejects(commitAdminSale({...options(storage),draft,send:async payload=>{first=payload;throw new Error('offline');}}));
  await commitAdminSale({...options(storage),makeId:()=>{throw new Error('must reuse id');},send:async payload=>{
    assert.deepEqual(payload,first);return [receipt];
  }});
});

test('pending sale prevents replacing its payload with another draft',async()=>{
  const storage=new MemoryStorage();
  await assert.rejects(commitAdminSale({...options(storage),draft,send:async()=>{throw new Error('timeout');}}));
  await assert.rejects(commitAdminSale({...options(storage),draft:{...draft,p_quantity:3}}),/pendiente/);
  assert.equal(readAdminSale(storage,key).payload.p_quantity,2);
});

test('blocked or corrupted storage prevents a sale from being sent',async()=>{
  let writes=0;const storage=new MemoryStorage();
  storage.setItem(key,'not json');
  await assert.rejects(commitAdminSale({...options(storage),draft,send:async()=>{writes++;return [receipt];}}));
  storage.removeItem(key);storage.setItem=()=>{throw new Error('storage blocked');};
  await assert.rejects(commitAdminSale({...options(storage),draft,send:async()=>{writes++;return [receipt];}}));
  assert.equal(writes,0);
});

test('first explicit DB rejection releases the form; ambiguous and retry errors retain identity',async()=>{
  const storage=new MemoryStorage();
  const rejected=Object.assign(new Error('stock insufficient'),{code:'P0001',status:400});
  await assert.rejects(commitAdminSale({...options(storage),draft,send:async()=>{throw rejected;}}));
  assert.equal(readAdminSale(storage,key),null);
  const ambiguous=Object.assign(new Error('proxy response'),{code:'INVALID_RESPONSE',status:400});
  await assert.rejects(commitAdminSale({...options(storage),draft,send:async()=>{throw ambiguous;}}));
  assert.ok(readAdminSale(storage,key));
  await assert.rejects(commitAdminSale({...options(storage),send:async()=>{throw rejected;}}));
  assert.ok(readAdminSale(storage,key));
});

test('empty response and failed local cleanup remain recoverable',async()=>{
  const storage=new MemoryStorage();
  await assert.rejects(commitAdminSale({...options(storage),draft,send:async()=>[]}),/confirmación/);
  const remove=storage.removeItem.bind(storage);
  storage.removeItem=()=>{throw new Error('cannot clear storage');};
  await assert.rejects(commitAdminSale({...options(storage),lookup:async()=>receipt}),/clear storage/);
  assert.ok(readAdminSale(storage,key));
  storage.removeItem=remove;
  await commitAdminSale({...options(storage),lookup:async()=>receipt});
  assert.equal(readAdminSale(storage,key),null);
});

test('one browser lock rejects simultaneous tabs and unsupported browsers without sending',async()=>{
  let release,active=false,writes=0;
  const lockManager={request:async(name,opts,fn)=>{
    assert.equal(name,key);assert.equal(opts.ifAvailable,true);
    if(active)return fn(null);
    active=true;try{return await fn({name});}finally{active=false;}
  }};
  const first=withAdminSaleLock(lockManager,key,async()=>{writes++;await new Promise(r=>release=r);});
  await assert.rejects(withAdminSaleLock(lockManager,key,async()=>writes++),/otra pestaña/);
  release();await first;
  await assert.rejects(withAdminSaleLock(undefined,key,async()=>writes++),/navegador/);
  assert.equal(writes,1);
});

test('admin form uses only new RPC, has recovery action, and guards double submission',async()=>{
  const source=await readFile(new URL('../app/page.tsx',import.meta.url),'utf8');
  assert.match(source,/rpc\/record_admin_product_sale/);
  assert.doesNotMatch(source,/rpc\/record_product_sale["']/);
  assert.match(source,/Comprobar y reintentar venta/);
  assert.match(source,/request_id=eq\./);
  const fn=source.slice(source.indexOf('async function processAdminSale('),source.indexOf('function openNewBooking('));
  assert.ok(fn.indexOf('saleBusyRef.current = true') < fn.indexOf('await withAdminSaleLock'));
  assert.match(fn,/if \(!session .*saleBusyRef.current\) return/);
});
