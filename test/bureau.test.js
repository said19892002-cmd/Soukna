// Tests du Bureau virtuel : TOTP (RFC 6238), setup et verrouillage, décisions sur brouillons.
// Pas d'appel réseau à Groq : on simule un run en insérant directement les lignes et en vérifiant les décisions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toBase32, fromBase32, totp, verifyTotp, newSecretB32, newBackupCodes, hashBackup, otpauthUrl } from '../src/totp.js';

test('TOTP base32 round-trip', () => {
  const buf = Buffer.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff, 0x12, 0x34, 0x56, 0x78]);
  const s = toBase32(buf);
  assert.match(s, /^[A-Z2-7]+$/);
  assert.deepEqual(fromBase32(s).toString('hex'), buf.toString('hex'));
  assert.deepEqual(fromBase32(s.toLowerCase().replace(/(.{4})/g, '$1 ')).toString('hex'), buf.toString('hex'));
});

test('TOTP vecteurs officiels RFC 6238 (SHA-1, 6 chiffres)', () => {
  // Secret RFC = ASCII "12345678901234567890" → base32.
  const secret = toBase32(Buffer.from('12345678901234567890'));
  const cases = [
    [59 * 1000, '287082'],
    [1111111109 * 1000, '081804'],
    [1111111111 * 1000, '050471'],
    [1234567890 * 1000, '005924'],
    [2000000000 * 1000, '279037'],
  ];
  for (const [t, expected] of cases) assert.equal(totp(secret, { t }), expected, `t=${t}`);
});

test('TOTP vérifie une fenêtre de ±1 pas', () => {
  const s = newSecretB32();
  const now = Date.now();
  const code = totp(s, { t: now });
  assert.ok(verifyTotp(s, code));
  // Un code du pas précédent reste valable (fenêtre 1).
  const past = totp(s, { t: now - 30 * 1000 });
  assert.ok(verifyTotp(s, past));
  // Un code 10 pas en arrière ne passe pas.
  const old = totp(s, { t: now - 300 * 1000 });
  assert.equal(verifyTotp(s, old), false);
  assert.equal(verifyTotp(s, '000000'), false);
  assert.equal(verifyTotp(s, 'abcdef'), false);
});

test('Codes de secours : format, unicité et hash stable', () => {
  const codes = newBackupCodes(8);
  assert.equal(codes.length, 8);
  for (const c of codes) assert.match(c, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  assert.equal(new Set(codes).size, 8);
  // Le hash est stable et insensible à la casse et au tiret.
  for (const c of codes) {
    assert.equal(hashBackup(c), hashBackup(c.toLowerCase()));
    assert.equal(hashBackup(c), hashBackup(c.replace('-', '')));
  }
});

test('otpauth URL contient le secret et l\'émetteur', () => {
  const s = newSecretB32();
  const u = otpauthUrl({ account: 'admin@test.tn', issuer: 'Swikna Bureau', secretB32: s });
  assert.match(u, /^otpauth:\/\/totp\//);
  assert.match(u, /secret=/);
  assert.ok(u.includes(s));
  assert.match(u, /issuer=Swikna/);
});

test('PERSONAS : 4 personas prévues (Leïla, Amira, Hichem, Walid), métier clair', async () => {
  const { PERSONAS } = await import('../src/bureau.js');
  assert.deepEqual(Object.keys(PERSONAS).sort(), ['amira', 'hichem', 'leila', 'walid']);
  for (const p of Object.values(PERSONAS)) assert.ok(p.name && p.title && p.system && p.role);
  // Amira produit du contenu vu par le public : la derja doit être TUNISIENNE, jamais marocaine.
  assert.ok(/tunisi|tounsi/i.test(PERSONAS.amira.system), 'Amira doit imposer la derja tunisienne');
  // Leïla parle derja aussi (constats pour le patron) et doit elle aussi rester tunisienne.
  assert.ok(/tunisi|tounsi/i.test(PERSONAS.leila.system), 'Leïla doit imposer la derja tunisienne');
});

test('suggestMissions : 3 chips par persona, chacune avec label + instruction', async () => {
  // La fonction fait des requêtes SQL ; en test sans base configurée, elle doit retomber sur les suggestions par défaut.
  const { suggestMissions } = await import('../src/bureau.js');
  const s = await suggestMissions().catch(() => null);
  assert.ok(s, 'suggestMissions doit renvoyer un objet même sans base');
  for (const k of ['leila', 'amira', 'hichem', 'walid']) {
    assert.ok(Array.isArray(s[k]) && s[k].length === 3, `${k} : 3 missions suggérées`);
    for (const c of s[k]) {
      assert.ok(c.label && c.instruction, `${k} : label + instruction`);
      assert.ok(c.instruction.length >= 20, `${k} : instruction suffisamment longue`);
    }
  }
});

test('runMission : refuse une instruction trop courte', async () => {
  const { runMission } = await import('../src/bureau.js');
  const r = await runMission({ persona: 'amira', instruction: 'ok' });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'empty_instruction');
});

test('runMission : refuse un persona inconnu', async () => {
  const { runMission } = await import('../src/bureau.js');
  const r = await runMission({ persona: 'yasmine', instruction: 'Prépare un post Facebook de test.' });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'bad_persona');
});
