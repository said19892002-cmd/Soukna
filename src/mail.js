// Envoi des codes de connexion par e-mail. MAIL_PROVIDER=console (test : code dans les journaux)
// ou brevo (gratuit jusqu'à 300 e-mails/jour) avec BREVO_API_KEY et MAIL_FROM (adresse validée chez Brevo).
export async function sendMail(to, subject, text) {
  const provider = process.env.MAIL_PROVIDER || 'console';
  if (provider === 'console') { console.log(`[E-MAIL → ${to}] ${subject} : ${text}`); return; }
  if (provider === 'brevo') {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY || '', 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'Soukna', email: process.env.MAIL_FROM },
        to: [{ email: to }], subject, textContent: text,
        htmlContent: `<div style="font-family:sans-serif;font-size:16px">${text.replace(/\n/g, '<br>').replace(/(\d{6})/, '<b style="font-size:28px;letter-spacing:4px">$1</b>')}</div>`,
      }),
    });
    if (!res.ok) throw new Error('E-mail non envoyé : ' + res.status);
    return;
  }
  throw new Error('MAIL_PROVIDER inconnu');
}
export const normalizeEmail = (e) => {
  const s = String(e || '').trim().toLowerCase();
  return /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/.test(s) ? s : null;
};
