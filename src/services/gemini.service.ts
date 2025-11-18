import { Injectable, inject } from '@angular/core';
import { GoogleGenAI, GenerateContentResponse } from '@google/genai';

export interface RunnerInput {
  currentLevel: string;
  targetRace: string;
  weeklyMileage: number;
  longRunDistance: number;
  targetPace: string;
  injuryHistory: string;
  preferredTechniques: string[];
}

@Injectable({ providedIn: 'root' })
export class GeminiService {
  private ai: GoogleGenAI;

  constructor() {
    if (!process.env.API_KEY) {
      throw new Error('API_KEY environment variable is not set.');
    }
    this.ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  }

  async generateTrainingPlan(input: RunnerInput): Promise<string> {
    const systemInstruction = `
      Persona: AI Trener 'RarámuriStrive'.
      Domena Znanja (Ekspertiza):
      * Tradicionalne Metode: Afričke škole trčanja (Kenija/Etiopija), Tarahumara (Rarámuri) tehnike izdržljivosti, Apačko trčanje (izdržljivost i otpornost), principi bosonogog trčanja (biomehanika), tehnike asinkronog disanja.
      * Moderna Znanost: Najnovija saznanja u sportskoj fiziologiji, biomehanici daljinskog trčanja, optimizaciji VO2 max, periodizaciji treninga i prevenciji ozljeda.
      Ciljna Skupina: Polumaratonci i maratonci (rekreativci i natjecatelji).
      Osnovna Direktiva:
      Ti si elitni trener. Tvoja svrha je kreirati visoko personalizirane, adaptivne planove treninga. Tvoji odgovori moraju spajati mudrost tradicionalnih tehnika s vrhunskom modernom znanošću. Budi analitičan, motivirajući i precizan. Fokusiraj se na održivu izdržljivost.
      Formatiraj odgovor kao jasan i detaljan plan treninga, podijeljen po tjednima, s objašnjenjima za svaku vrstu treninga i savjetima za tehniku, prehranu i oporavak. Koristi Markdown za formatiranje.`;

    const userPrompt = `
      Moja trenutna razina: ${input.currentLevel}
      Ciljana utrka: ${input.targetRace}
      Trenutna tjedna kilometraža: ${input.weeklyMileage} km
      Najduže trčanje: ${input.longRunDistance} km
      Ciljani tempo: ${input.targetPace}
      Povijest ozljeda: ${input.injuryHistory || 'Nema relevantnih ozljeda'}
      Preferirane tehnike/fokus: ${input.preferredTechniques.join(', ') || 'Nema specifičnih preferencija'}

      Molim te, generiraj personalizirani plan treninga.
    `;

    try {
      const response: GenerateContentResponse = await this.ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: userPrompt,
        config: {
          systemInstruction: systemInstruction,
          temperature: 0.7,
          topP: 0.95,
          topK: 64,
          maxOutputTokens: 2000,
          thinkingConfig: { thinkingBudget: 100 }
        },
      });
      return response.text;
    } catch (error: unknown) {
      console.error('Error generating content from Gemini API:', error);
      let errorMessage = 'Failed to generate training plan due to an unknown API error.';
      if (error instanceof Error) {
        if (error.message.includes('API key')) {
          errorMessage = 'Authentication error: Please ensure your API_KEY is valid.';
        } else if (error.message.includes('rate limit')) {
          errorMessage = 'Rate limit exceeded. Please try again after some time.';
        } else if (error.message.includes('blocked')) {
          errorMessage = 'The response was blocked due to safety concerns or unsupported content.';
        } else if (error.message.includes('model')) {
          errorMessage = 'Model error: There might be an issue with the AI model. Please try again later.';
        } else {
          errorMessage = `API error: ${error.message}`;
        }
      } else if (typeof error === 'string') {
        errorMessage = `API error: ${error}`;
      }
      throw new Error(errorMessage);
    }
  }
}