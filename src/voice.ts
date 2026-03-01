import { Readable } from 'node:stream';
import {
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  StreamType,
  AudioPlayerStatus,
  VoiceConnectionStatus,
  entersState,
  type VoiceConnection,
  type AudioPlayer,
} from '@discordjs/voice';
import { createRequire } from 'node:module';
import { transformText } from './gemini.js';
import { synthesize } from './tts.js';
import { config } from './config.js';

const _require = createRequire(import.meta.url);
const ffmpegPath = _require('ffmpeg-static') as string | null;
if (ffmpegPath) {
  process.env['FFMPEG_PATH'] = ffmpegPath;
}
const { FFmpeg } = _require('prism-media') as { FFmpeg: new (opts: { args: string[] }) => import('stream').Duplex };

interface GuildAudio {
  connection: VoiceConnection;
  player: AudioPlayer;
  queue: string[];
  playing: boolean;
}

const guilds = new Map<string, GuildAudio>();

export function enqueue(guildId: string, channelId: string, text: string): void {
  let guildAudio = guilds.get(guildId);

  if (!guildAudio) {
    // Will be set up on first play; store text for now
    guilds.set(guildId, {
      connection: null as unknown as VoiceConnection,
      player: createAudioPlayer(),
      queue: [text],
      playing: false,
    });
    guildAudio = guilds.get(guildId)!;
    _setupPlayer(guildId, guildAudio.player);
  } else {
    guildAudio.queue.push(text);
  }

  // Store channelId so we can connect when we actually play
  (guildAudio as GuildAudio & { channelId?: string }).channelId = channelId;

  if (!guildAudio.playing) {
    void playNext(guildId);
  }
}

function _setupPlayer(guildId: string, player: AudioPlayer): void {
  player.on(AudioPlayerStatus.Idle, () => {
    const guildAudio = guilds.get(guildId);
    if (guildAudio) {
      guildAudio.playing = false;
    }
    void playNext(guildId);
  });

  player.on('error', (err) => {
    console.error(`[voice] AudioPlayer error in guild ${guildId}:`, err);
    const guildAudio = guilds.get(guildId);
    if (guildAudio) guildAudio.playing = false;
    void playNext(guildId);
  });
}

async function playNext(guildId: string): Promise<void> {
  const guildAudio = guilds.get(guildId);
  if (!guildAudio || guildAudio.playing) return;

  const text = guildAudio.queue.shift();
  if (!text) return;

  guildAudio.playing = true;

  try {
    const transformed = await transformText(text);
    const mp3Buffer = await synthesize(transformed);

    const ffmpeg = new FFmpeg({
      args: [
        '-filter:a', `atempo=${config.AUDIO_SPEED}`,
        '-f', 's16le', '-ar', '48000', '-ac', '2',
      ],
    });
    Readable.from(mp3Buffer).pipe(ffmpeg);
    const resource = createAudioResource(ffmpeg, { inputType: StreamType.Raw });

    // Ensure connection exists (may have been cleaned up)
    if (!guildAudio.connection || guildAudio.connection.state.status === VoiceConnectionStatus.Destroyed) {
      console.warn(`[voice] No active connection for guild ${guildId}, dropping audio.`);
      guildAudio.playing = false;
      return;
    }

    guildAudio.connection.subscribe(guildAudio.player);
    guildAudio.player.play(resource);
  } catch (err) {
    console.error(`[voice] playNext error in guild ${guildId}:`, err);
    guildAudio.playing = false;
    void playNext(guildId);
  }
}

export function connectToChannel(
  guildId: string,
  channelId: string,
  adapterCreator: Parameters<typeof joinVoiceChannel>[0]['adapterCreator'],
): void {
  const existing = guilds.get(guildId);

  if (existing?.connection && existing.connection.state.status !== VoiceConnectionStatus.Destroyed) {
    // Already connected; update channelId reference but don't move
    (existing as GuildAudio & { channelId?: string }).channelId = channelId;
    return;
  }

  const connection = joinVoiceChannel({
    channelId,
    guildId,
    adapterCreator,
    selfDeaf: true,
  });

  connection.on(VoiceConnectionStatus.Disconnected, async () => {
    try {
      await Promise.race([
        entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
        entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
      ]);
    } catch {
      connection.destroy();
      guilds.delete(guildId);
    }
  });

  if (!existing) {
    const player = createAudioPlayer();
    _setupPlayer(guildId, player);
    guilds.set(guildId, {
      connection,
      player,
      queue: [],
      playing: false,
    });
  } else {
    existing.connection = connection;
  }
}
