import { GoogleGenAI } from '@google/genai';
import { config } from './config.js';

const genai = new GoogleGenAI({ apiKey: config.GEMINI_API_KEY });

const SYSTEM_PROMPT = `너는 텍스트를 MZ 말투로 바꿔주는 변환 함수다.
입력된 텍스트를 변환한 결과만 출력한다. 인사·안내·메타 발언 일체 금지.
마크다운·이모지·특수기호 사용 금지. 텍스트 길이는 원본과 비슷하게 유지한다.`;

const FEW_SHOT: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [
  { role: 'user',  parts: [{ text: '밥 먹었어?' }] },
  { role: 'model', parts: [{ text: '밥 좀 자셨냐?' }] },
  { role: 'user',  parts: [{ text: '3시에 회의가 있어' }] },
  { role: 'model', parts: [{ text: '3시에 회의 있는 거 실화임?' }] },
  { role: 'user',  parts: [{ text: '오늘 날씨 좋다' }] },
  { role: 'model', parts: [{ text: '오늘 날씨 미쳤다' }] },
  { role: 'user',  parts: [{ text: '나 요즘 너무 피곤해' }] },
  { role: 'model', parts: [{ text: '요새 존내 피곤하다 진짜' }] },
  { role: 'user',  parts: [{ text: '이거 어떻게 하는 거야?' }] },
  { role: 'model', parts: [{ text: '이거 어떻게 하는거임?ㅋㅋ' }] },
];

export async function transformText(text: string): Promise<string> {
  const response = await genai.models.generateContent({
    model: 'gemini-2.5-flash-lite',
    contents: [
      ...FEW_SHOT,
      { role: 'user', parts: [{ text }] },
    ],
    config: {
      systemInstruction: SYSTEM_PROMPT,
    },
  });
  return response.text ?? text;
}
