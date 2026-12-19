"""
Aprovisiona a mano la cuenta de Chatwoot de un workspace de Twenty.

POR QUÉ EXISTE
El camino normal es `provision-workspace`, un hook post-instalación. Pero una app
sincronizada con `yarn twenty apply` queda registrada como LOCAL, y Twenty salta
la ruta de instalación y con ella los hooks — así que ese hook **nunca ha
corrido** (ver `docs/pendientes.md`). Hasta que la app se instale desde un
paquete, esto es lo que hace su trabajo.

Replica exactamente sus cinco pasos, en el mismo orden y con los mismos cuerpos:
cuenta, usuario agente, asociación como administrador, webhook de vuelta, y el
`register-account` firmado que guarda los cuatro valores en el key-value del
workspace.

NINGÚN SECRETO SE IMPRIME. El token del platform app se lee de Chatwoot en la
misma tubería, y el token del agente y el secreto del webhook viajan en memoria.

USO
  export CW=https://<chatwoot>.up.railway.app
  export TW=https://<twenty>.up.railway.app
  export OPS=$(grep '^OPS_SHARED_SECRET=' infra/.env.railway | cut -d= -f2)
  export PT=$(railway ssh --service chatwoot-rails \
      'bundle exec rails runner "print %Q(<<<) + PlatformApp.first.access_token.token + %Q(>>>)"' \
      2>/dev/null | tr -d '\r' | grep -o '<<<[^>]*>>>' | head -1 | sed 's/^<<<//; s/>>>$//')
  python3 infra/scripts/provision-workspace.py

Si Chatwoot no alcanza a Twenty por la misma URL que este script —en CI y en el
compose local va por la red de Docker—, `TW_WEBHOOK` es la base que se registra en
el webhook (por defecto, TW):
  export TW_WEBHOOK=http://twenty-server:3000

Sale con error si Chatwoot no devuelve el secreto del webhook o si
`register-account` no confirma el alta: sin eso, el receptor rechaza los eventos.

Es idempotente por el lado de Twenty —`register-account` sobrescribe— pero NO por
el de Chatwoot: cada pasada crea una cuenta nueva. Correr una sola vez por
workspace.
"""
import json, os, secrets, string, hmac, hashlib, urllib.request, urllib.error

CW, TW, PT, OPS = os.environ['CW'], os.environ['TW'], os.environ['PT'], os.environ['OPS']
TW_WEBHOOK = os.environ.get('TW_WEBHOOK') or TW

def call(base, token, method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base + path, data=data, method=method,
        headers={'content-type': 'application/json', 'api_access_token': token})
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            txt = r.read().decode()
    except urllib.error.HTTPError as e:
        raise SystemExit(f"FALLO {method} {path} -> {e.code}: {e.read().decode()[:300]}")
    return json.loads(txt) if txt.strip() else {}

acc = call(CW, PT, 'POST', '/platform/api/v1/accounts', {'name': 'Twenty workspace'})
print('1 · cuenta creada, id:', acc['id'])

suf = ''.join(secrets.choice(string.ascii_lowercase + string.digits) for _ in range(8))
usr = call(CW, PT, 'POST', '/platform/api/v1/users', {
    'name': 'Twenty Chat',
    'email': f'twenty-chat-{suf}@chat.local',
    'password': 'Aa1!' + secrets.token_urlsafe(12) + '#9',
})
print('2 · usuario agente creado, id:', usr['id'], '| email:', usr.get('email'))

call(CW, PT, 'POST', f"/platform/api/v1/accounts/{acc['id']}/account_users",
     {'user_id': usr['id'], 'role': 'administrator'})
print('3 · asociado a la cuenta como administrador')

agent = usr['access_token']
EV = ['conversation_created', 'conversation_updated', 'conversation_status_changed',
      'message_created', 'message_updated', 'contact_created', 'contact_updated']
wh = call(CW, agent, 'POST', f"/api/v1/accounts/{acc['id']}/webhooks",
          {'webhook': {'url': TW_WEBHOOK + '/s/chatwoot/webhook', 'subscriptions': EV}})
sec = ((wh.get('payload') or {}).get('webhook') or {}).get('secret')
print(f"4 · webhook creado hacia {TW_WEBHOOK}/s/chatwoot/webhook con {len(EV)} eventos | secreto: {'sí' if sec else 'NO DEVUELTO'}")
if not sec:
    raise SystemExit('4 · Chatwoot no devolvió el secreto del webhook: sin él, el receptor no puede verificar las firmas')

body = json.dumps({'chatwootAccountId': acc['id'], 'webhookSecret': sec,
                   'agentToken': agent, 'agentUserId': usr['id']})
sig = hmac.new(OPS.encode(), body.encode(), hashlib.sha256).hexdigest()
req = urllib.request.Request(TW + '/s/chatwoot/register-account', data=body.encode(),
    method='POST', headers={'content-type': 'application/json', 'x-ops-signature': sig})
try:
    with urllib.request.urlopen(req, timeout=90) as r:
        res = json.loads(r.read().decode() or '{}')
except urllib.error.HTTPError as e:
    raise SystemExit(f'5 · register-account FALLÓ {e.code}: {e.read().decode()[:250]}')

# Solo lo que dice si salió bien: la respuesta trae además un trozo del secreto releído.
matches = (res.get('roundTrip') or {}).get('matches')
print('5 · register-account → ok:', res.get('ok'), '| cuenta:', res.get('chatwootAccountId'), '| releído:', matches)
if res.get('ok') is not True or matches is not True:
    raise SystemExit(f"5 · register-account no confirmó el alta: {res.get('error') or 'el secreto releído no coincide'}")
