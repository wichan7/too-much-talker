import 'dotenv/config';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export const config = {
  DISCORD_TOKEN: requireEnv('DISCORD_TOKEN'),
  TTS_CHANNEL_ID: requireEnv('TTS_CHANNEL_ID'),
  GEMINI_API_KEY: requireEnv('GEMINI_API_KEY'),
  GEMINI_TTS_VOICE: process.env['GEMINI_TTS_VOICE'] ?? 'Kore',
  AUDIO_SPEED: parseFloat(process.env['AUDIO_SPEED'] ?? '1.3'),
};
