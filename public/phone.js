// Règles des numéros de mobile, partagées par le site (vérification pendant la saisie) et le serveur (src/auth.js).
// Renvoient { phone: '+216…' } ou { error: 'code' } (codes traduits dans i18n.js sous err_<code>).

// Mobile tunisien : 8 chiffres après +216.
// Mobiles : 2x Ooredoo, 4x Tunisie Telecom (Elissa) et Nessma (46), 5x Orange, 9x Tunisie Telecom. Les fixes (3x, 7x) sont refusés.
export function normalizeTnMobile(input) {
  let d = String(input || '').trim().replace(/[\s.\-()\/]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  if (d.startsWith('00')) d = d.slice(2);
  if (!/^\d+$/.test(d)) return { error: 'bad_phone' };
  if (d.startsWith('216') && d.length === 11) d = d.slice(3);
  if (d.length !== 8) return { error: 'phone_length' };
  if (/^[37]/.test(d)) return { error: 'phone_landline' };
  if (!/^[2459]/.test(d)) return { error: 'phone_prefix' };
  // Faux numéros évidents : 22222222, 20000000, 12345678, 98765432, 20202020…
  const rest = d.slice(1);
  if (/^(\d)\1{6}$/.test(rest) || '0123456789'.includes(d) || '9876543210'.includes(d) || /^(\d\d)\1{3}$/.test(d)) return { error: 'phone_fake' };
  return { phone: '+216' + d };
}

// Numéro de profil : mobile tunisien (règles ci-dessus) ou numéro étranger avec indicatif (+33…, 0033…).
export function normalizeMobile(input) {
  let d = String(input || '').trim().replace(/[\s.\-()\/]/g, '');
  const intl = d.startsWith('+') || d.startsWith('00');
  if (d.startsWith('+')) d = d.slice(1); else if (d.startsWith('00')) d = d.slice(2);
  if (!/^\d+$/.test(d)) return { error: 'bad_phone' };
  if (!intl || d.startsWith('216')) {
    if (!intl && d.length !== 8) return { error: d.length > 8 ? 'phone_intl_plus' : 'phone_length' };
    return normalizeTnMobile(d);
  }
  // Étranger : indicatif + numéro, 8 à 15 chiffres au total (norme E.164).
  if (d[0] === '0' || d.length < 8 || d.length > 15) return { error: 'phone_intl_length' };
  if (/^(\d)\1+$/.test(d.slice(2))) return { error: 'phone_fake' };
  return { phone: '+' + d };
}
