// src/agents/NERAgent.ts
import axios from 'axios';

export interface GraphData {
    entities: { name: string; type: string }[];
    relationships: { source: string; type: string; target: string }[];
}

export class NERAgent {
    // Ensure you have run: ollama pull gamma4 (or whatever the exact name is in your list)
    private modelName = 'qwen3.5:2b';
    private ollamaUrl = 'http://localhost:11434/api/generate';

    // src/agents/NERAgent.ts

    // src/agents/NERAgent.ts

    async extractEntities(text: string): Promise<GraphData> {
        try {
            const response = await axios.post(this.ollamaUrl, {
                model: this.modelName,
                prompt: `Extract financial entities and relationships from this text as JSON: ${text}`,
                stream: false,
                format: 'json'
            });

            // 🚨 THE FIX: Check both response AND thinking fields
            const raw = (response.data.response || response.data.thinking || "").trim();

            if (!raw) {
                console.error("❌ Both response and thinking blocks are empty.");
                return { entities: [], relationships: [] };
            }

            // Standard regex to pull JSON out of potential markdown or thinking tags
            const jsonMatch = raw.match(/\{[\s\S]*\}/);
            const cleanJson = jsonMatch ? jsonMatch[0] : raw;

            const parsed = JSON.parse(cleanJson);

            // Map the model's internal schema to your GraphData schema if necessary
            // Looking at your logs, the model used: { name, company, subject, details }
            // We need to convert it to: { entities, relationships }
            return this.mapToGraphSchema(parsed);

        } catch (error) {
            console.error("Extraction Failed:", error);
            return { entities: [], relationships: [] };
        }
    }

    private mapToGraphSchema(data: any): GraphData {
        // If the model followed your schema, return it
        if (data.entities) return data;

        // Fallback: If the model used its own 'thinking' schema, transform it:
        return {
            entities: [
                { name: data.company?.company_name || "Unknown", type: "Company" },
                { name: data.details || "Event", type: "Event" }
            ],
            relationships: [
                {
                    source: data.company?.company_name || "Unknown",
                    type: "PARTICIPATED_IN",
                    target: data.details || "Event"
                }
            ]
        };
    }
}