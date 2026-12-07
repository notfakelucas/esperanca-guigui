const XPAG_BASE = 'https://api.xpag.global';

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'Method not allowed' });

  const clientId = process.env.XPAG_CLIENT_ID;
  const clientSecret = process.env.XPAG_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    console.error('[checkout] Missing XPAG credentials');
    return res.status(500).json({ success: false, message: 'Error de configuración del servidor.' });
  }

  const { amount, nif, anonymous } = req.body || {};

  if (!amount || isNaN(parseFloat(amount))) {
    return res.status(400).json({ success: false, message: 'Monto inválido.' });
  }

  const externalId = `guigui-mx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const origin = req.headers['origin'] ||
    (req.headers['referer'] ? new URL(req.headers['referer']).origin : 'https://ayudaguigui.online');

  const body = {
    amount: parseFloat(amount),
    currency: 'MXN',
    external_id: externalId,
    description: 'Donativo Guigui México',
    name: anonymous ? 'Anónimo' : (nif || 'Donador'),
    webhook_url: process.env.XPAG_WEBHOOK_URL || `${origin}/api/webhook`,
  };

  try {
    const xpagRes = await fetch(`${XPAG_BASE}/cashin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Client-Id': clientId,
        'X-Client-Secret': clientSecret,
      },
      body: JSON.stringify(body),
    });

    const data = await xpagRes.json();

    if (!xpagRes.ok || data.ok === false) {
      const msg = data.message || data.error_code || 'Error al procesar el pago.';
      console.error('[checkout] xpag error:', xpagRes.status, JSON.stringify(data));
      return res.status(200).json({ success: false, message: msg });
    }

    return res.status(200).json({
      success: true,
      clabe: data.clabe,
      reference: data.reference || data.request_number,
      bank_name: data.bank_name || 'STP (Sistema de Transferencia y Pagos)',
      beneficiary: data.beneficiary || 'XPag Pagamentos',
      amount: data.amount || parseFloat(amount),
      transactionId: data.transaction_id,
    });
  } catch (err) {
    console.error('[checkout] fetch error:', err);
    return res.status(500).json({ success: false, message: 'Error de comunicación con el procesador de pago.' });
  }
};
