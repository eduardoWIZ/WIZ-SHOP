require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { Client, GatewayIntentBits } = require('discord.js');

const app = express();
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

const bot = new Client({ intents: [GatewayIntentBits.Guilds] });
bot.login(process.env.DISCORD_TOKEN);

function readJSON(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

async function getPayPalAccessToken() {
  const auth = Buffer.from(
    `${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_SECRET}`
  ).toString('base64');

  const response = await axios.post(
    `${process.env.PAYPAL_BASE}/v1/oauth2/token`,
    'grant_type=client_credentials',
    {
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    }
  );

  return response.data.access_token;
}

app.post('/api/create-order', async (req, res) => {
  try {
    const { product, discordUserId } = req.body;
    const stock = readJSON('./stock.json');

    if (!stock[product]) {
      return res.status(400).json({ error: 'Producto no existe' });
    }

    const price = stock[product].price_usd;
    const accessToken = await getPayPalAccessToken();

    const order = await axios.post(
      `${process.env.PAYPAL_BASE}/v2/checkout/orders`,
      {
        intent: 'CAPTURE',
        purchase_units: [
          {
            amount: {
              currency_code: 'USD',
              value: price
            },
            custom_id: `${product}|${discordUserId}`
          }
        ]
      },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      }
    );

    res.json({ id: order.data.id });
  } catch (err) {
    console.error(err.response?.data || err.message);
    res.status(500).json({ error: 'No se pudo crear la orden' });
  }
});

app.post('/api/capture-order', async (req, res) => {
  try {
    const { orderID, product, discordUserId } = req.body;

    const accessToken = await getPayPalAccessToken();

    const capture = await axios.post(
      `${process.env.PAYPAL_BASE}/v2/checkout/orders/${orderID}/capture`,
      {},
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      }
    );

    const db = readJSON('./db.json');
    const stock = readJSON('./stock.json');

    if (!stock[product] || stock[product].stock.length === 0) {
      return res.status(400).json({ success: false, error: 'Sin stock' });
    }

    const deliveredKey = stock[product].stock.shift();
    writeJSON('./stock.json', stock);

    db.orders.push({
      orderID,
      discordUserId,
      product,
      deliveredKey,
      status: 'paid',
      paypal: capture.data,
      createdAt: new Date().toISOString()
    });
    writeJSON('./db.json', db);

    try {
      const user = await bot.users.fetch(discordUserId);
      await user.send(
        `✅ Gracias por tu compra.\n\n` +
        `Producto: ${stock[product].name}\n` +
        `Tu key: \`${deliveredKey}\``
      );
    } catch (e) {
      console.error('No se pudo enviar DM:', e.message);
    }

    res.json({ success: true });
  } catch (err) {
    console.error(err.response?.data || err.message);
    res.status(500).json({ success: false, error: 'No se pudo capturar la orden' });
  }
});

app.post('/paypal/webhook', async (req, res) => {
  console.log('Webhook recibido:', req.body.event_type);
  res.sendStatus(200);
});

app.listen(process.env.PORT, () => {
  console.log(`Servidor en puerto ${process.env.PORT}`);
});