require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Events,
  EmbedBuilder
} = require('discord.js');

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

client.once(Events.ClientReady, () => {
  console.log(`Bot conectado como ${client.user.tag}`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === 'tienda') {
      const embed = new EmbedBuilder()
        .setTitle('🛒 Tienda Automática')
        .setDescription(
          '**Producto:** Key Básica\n' +
          '**Precio:** US$5.00\n\n' +
          'Pulsa el botón para comprar.'
        );

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setLabel('Comprar ahora')
          .setStyle(ButtonStyle.Link)
          .setURL(`${process.env.PUBLIC_URL}/?product=producto_1&user=${interaction.user.id}`)
      );

      await interaction.reply({
        embeds: [embed],
        components: [row],
        ephemeral: true
      });
    }
  }
});

client.login(process.env.DISCORD_TOKEN);