import { GoogleGenAI, Modality } from '@google/genai';
import { config } from './config.js';

const genai = new GoogleGenAI({ apiKey: config.GEMINI_API_KEY });

function pcmToWav(pcm: Buffer, sampleRate = 24000, bitDepth = 16, channels = 1): Buffer {
  const dataSize = pcm.length;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);

  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);                                         // Subchunk1Size (PCM)
  header.writeUInt16LE(1, 20);                                          // AudioFormat = PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * channels * (bitDepth / 8), 28);    // ByteRate
  header.writeUInt16LE(channels * (bitDepth / 8), 32);                  // BlockAlign
  header.writeUInt16LE(bitDepth, 34);

  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcm]);
}

export async function synthesize(text: string): Promise<Buffer> {
  const response = await genai.models.generateContent({
    model: 'gemini-2.5-flash-preview-tts',
    contents: [{ parts: [{ text }], role: 'user' }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: config.GEMINI_TTS_VOICE },
        },
      },
    },
  });

  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const inlineData = parts.find((p) => p.inlineData?.data)?.inlineData;
  if (!inlineData?.data) {
    console.error('[tts] unexpected response:', JSON.stringify(response, null, 2));
    throw new Error('Gemini TTS returned no audio data');
  }

  const pcm = Buffer.from(inlineData.data, 'base64');
  return pcmToWav(pcm);
}
