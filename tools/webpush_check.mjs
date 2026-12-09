// Phase 3 tests only: plays the PHONE and the PUSH SERVICE side of web push with Node's own crypto, so the PHP code is
// checked by an independent implementation.
//   node tools/webpush_check.mjs keys     → {"d","public","auth"} a new phone key pair + auth secret (base64url)
//   node tools/webpush_check.mjs vapid    → {"d","public"} a new VAPID key pair (base64url)
//   node tools/webpush_check.mjs check    (stdin JSON {vapidPublic, phones:{<path>:{d,public,auth}}, received:[{path,
//                                         headers, body(base64)}]}) → [{path, ok, payload|error, aud, sub, exp}]
import crypto from 'node:crypto'

const b64u = (s) => Buffer.from(s, 'base64url')

function newKeys() {
  const ecdh = crypto.createECDH('prime256v1')
  ecdh.generateKeys()
  return { d: ecdh.getPrivateKey().toString('base64url'), public: ecdh.getPublicKey().toString('base64url') }
}

function decrypt(body, phone) {
  const salt = body.subarray(0, 16)
  const rs = body.readUInt32BE(16)
  const idlen = body[20]
  const asPub = body.subarray(21, 21 + idlen)
  const ct = body.subarray(21 + idlen)
  if (rs < 18 || idlen !== 65) throw new Error(`cabeçalho estranho rs=${rs} idlen=${idlen}`)
  const ecdh = crypto.createECDH('prime256v1')
  ecdh.setPrivateKey(b64u(phone.d))
  const secret = ecdh.computeSecret(asPub)
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), b64u(phone.public), asPub])
  const ikm = Buffer.from(crypto.hkdfSync('sha256', secret, b64u(phone.auth), info, 32))
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16))
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12))
  const dec = crypto.createDecipheriv('aes-128-gcm', cek, nonce)
  dec.setAuthTag(ct.subarray(ct.length - 16))
  const pt = Buffer.concat([dec.update(ct.subarray(0, ct.length - 16)), dec.final()])
  let i = pt.length - 1
  while (i >= 0 && pt[i] === 0) i--
  if (pt[i] !== 2) throw new Error('sem o delimitador 0x02 de último bloco')
  return pt.subarray(0, i).toString('utf8')
}

function vapid(header, vapidPublic) {
  const m = /^vapid t=([^,\s]+), k=([A-Za-z0-9_-]+)$/.exec(header || '')
  if (!m) throw new Error(`Authorization fora do formato VAPID: ${header}`)
  if (m[2] !== vapidPublic) throw new Error('k= não é a chave pública VAPID configurada')
  const [h, p, s] = m[1].split('.')
  const pub = b64u(vapidPublic)
  const key = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256',
    x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } })
  const good = crypto.verify('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }, b64u(s))
  if (!good) throw new Error('assinatura ES256 do JWT inválida')
  const head = JSON.parse(b64u(h))
  if (head.alg !== 'ES256') throw new Error(`alg ${head.alg}`)
  return JSON.parse(b64u(p))
}

const cmd = process.argv[2]
if (cmd === 'keys') {
  console.log(JSON.stringify({ ...newKeys(), auth: crypto.randomBytes(16).toString('base64url') }))
} else if (cmd === 'vapid') {
  console.log(JSON.stringify(newKeys()))
} else if (cmd === 'check') {
  let raw = ''
  for await (const chunk of process.stdin) raw += chunk
  const { vapidPublic, phones, received } = JSON.parse(raw)
  const out = received.map((r) => {
    try {
      const claims = vapid(r.headers.authorization, vapidPublic)
      const phone = phones[r.path]
      if (!phone) throw new Error(`nenhum aparelho em ${r.path}`)
      if (r.headers['content-encoding'] !== 'aes128gcm') throw new Error(`Content-Encoding ${r.headers['content-encoding']}`)
      return { path: r.path, ok: true, payload: JSON.parse(decrypt(Buffer.from(r.body, 'base64'), phone)), ...claims }
    } catch (e) {
      return { path: r.path, ok: false, error: e.message }
    }
  })
  console.log(JSON.stringify(out))
} else {
  console.error('uso: node tools/webpush_check.mjs keys|vapid|check')
  process.exit(2)
}
