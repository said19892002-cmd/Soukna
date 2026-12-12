// Envoi des codes SMS. En test (SMS_PROVIDER=console), le code s'affiche dans les journaux du serveur
// et, si DEMO_SHOW_CODE=true, directement à l'écran pour pouvoir tester sans vrai SMS.
export async function sendSms(phone, text) {
  const provider = process.env.SMS_PROVIDER || 'console';
  if (provider === 'console') {
    console.log(`[SMS → ${phone}] ${text}`);
    return;
  }
  if (provider === 'twilio') {
    const sid = process.env.TWILIO_SID, token = process.env.TWILIO_TOKEN, from = process.env.TWILIO_FROM;
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64') },
      body: new URLSearchParams({ To: phone, From: from, Body: text }),
    });
    if (!res.ok) throw new Error('SMS non envoyé : ' + res.status);
    return;
  }
  throw new Error('SMS_PROVIDER inconnu');
}
