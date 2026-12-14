// Envoi des codes de connexion par e-mail. MAIL_PROVIDER=console (test : code dans les journaux), smtp (SMTP_USER, SMTP_PASS)
// ou brevo (gratuit jusqu'à 300 e-mails/jour) avec BREVO_API_KEY et MAIL_FROM (adresse validée chez Brevo).
let transport;
export async function sendMail(to, subject, text) {
  const provider = process.env.MAIL_PROVIDER || 'console';
  if (provider === 'console') { console.log(`[E-MAIL → ${to}] ${subject} : ${text}`); return; }
  if (provider === 'brevo') {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY || '', 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'Swikna', email: process.env.MAIL_FROM },
        to: [{ email: to }], subject, textContent: text,
        htmlContent: `<div style="font-family:sans-serif;font-size:16px">${text.replace(/\n/g, '<br>').replace(/(\d{6})/, '<b style="font-size:28px;letter-spacing:4px">$1</b>')}</div>`,
      }),
    });
    if (res.ok) return;
    const why = (await res.text().catch(() => '')).slice(0, 300);
    console.error('Brevo API refusé', res.status, why);
    if (!process.env.SMTP_PASS) throw new Error('E-mail non envoyé : ' + res.status);
    // Plan B : relais SMTP de Brevo.
  }
  if (provider === 'smtp' || process.env.SMTP_PASS) {
    // Relais SMTP (Brevo : smtp-relay.brevo.com:587, identifiant SMTP + clé SMTP).
    const nodemailer = (await import('nodemailer')).default;
    transport ||= nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp-relay.brevo.com', port: Number(process.env.SMTP_PORT || 587), secure: false,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    await transport.sendMail({ from: `Swikna <${process.env.MAIL_FROM}>`, to, subject, text,
      html: `<div style="font-family:sans-serif;font-size:16px">${text.replace(/\n/g, '<br>').replace(/(\d{6})/, '<b style="font-size:28px;letter-spacing:4px">$1</b>')}</div>` });
    return;
  }
  throw new Error('MAIL_PROVIDER inconnu');
}
export const normalizeEmail = (e) => {
  const s = String(e || '').trim().toLowerCase();
  return /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/.test(s) ? s : null;
};
