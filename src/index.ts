import { Client, GatewayIntentBits } from 'discord.js';
import { config } from './config.js';
import { connectToChannel, enqueue } from './voice.js';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent,
  ],
});

client.once('clientReady', () => {
  console.log(`[bot] Logged in as ${client.user?.tag}`);
});

client.on('messageCreate', (message) => {
  if (message.author.bot) return;
  if (!message.inGuild()) return;
  if (!message.content.trim()) return;

  const voiceChannel = message.member?.voice.channel;
  if (!voiceChannel) return;

  const { guildId } = message;

  connectToChannel(guildId, voiceChannel.id, message.guild.voiceAdapterCreator);
  enqueue(guildId, voiceChannel.id, message.content);
});

client.login(config.DISCORD_TOKEN);
