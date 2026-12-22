"""Live availability/access smoke checks. GET, read-only RPCs and one denied sale probe.
Never creates clients, reservations, users, sales or payments. Never prints keys/rows.
"""
import concurrent.futures
import datetime
import json
import re
import urllib.request
import urllib.error
from pathlib import Path

source = (Path(__file__).resolve().parents[1] / 'lib/negocios/config.ts').read_text()
origin = re.search(r'const SUPABASE_URL = "([^"]+)"', source)[1]
key = re.search(r'const KEY =\s*"([^"]+)"', source)[1]

def request(path, payload=None):
    req = urllib.request.Request(origin + path,
        data=None if payload is None else json.dumps(payload).encode(),
        headers={'apikey':key, 'Authorization':'Bearer '+key, 'Content-Type':'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=25) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)

def check(name, path, payload=None, expected='public'):
    status, body = request(path, payload)
    passed = status == 200
    if expected == 'empty': passed = passed and body == []
    if expected == 'denied': passed = status in (401,403) and body.get('code') == '42501'
    result = {'check':name,'status':status,'passed':passed}
    if isinstance(body,list): result['rows']=len(body)
    return result, body

day = (datetime.date.today()+datetime.timedelta(days=2)).isoformat()
jobs = [('auth-health','/auth/v1/health',None,'public'),
        ('services','/rest/v1/services?select=id,duration_minutes&active=eq.true',None,'public'),
        ('barbers','/rest/v1/barbers?select=id&active=eq.true',None,'public'),
        ('public-settings','/rest/v1/rpc/get_public_shop_settings',{},'public')]
for table in ['clients','bookings','sales','closures','products','admin_profiles','client_visit_summary','monthly_income_summary']:
    jobs.append(('anon-'+table,'/rest/v1/'+table+'?select=*&limit=1',None,'denied'))
for rpc,payload in [('get_my_staff_profile',{}),('get_my_bookings',{'p_start_date':day,'p_end_date':day}),('get_report_summary',{'p_start_date':day,'p_end_date':day})]:
    jobs.append(('anon-'+rpc,'/rest/v1/rpc/'+rpc,payload,'denied'))
# Anonymous permission check with null identifiers and zero quantity: cannot create a sale.
jobs.append(('anon-admin-sale','/rest/v1/rpc/record_admin_product_sale',{
    'p_product_id':None,'p_quantity':0,'p_payment_method':'efectivo','p_request_id':None},'denied'))
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    results = list(pool.map(lambda args:check(*args), jobs))
by_name = {result['check']:body for result,body in results}
if by_name['services'] and by_name['barbers']:
    results.append(check('availability','/rest/v1/rpc/get_available_slots',{
        'p_barber_id':by_name['barbers'][0]['id'],'p_service_id':by_name['services'][0]['id'],'p_booking_date':day}))
for result,_ in results: print(json.dumps(result))
passed = sum(result['passed'] for result,_ in results)
print(json.dumps({'passed':passed,'total':len(results),'writes':0,'availability_date':day}))
raise SystemExit(0 if passed == len(results) else 1)
