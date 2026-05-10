import axios from 'axios';
import neo4j, { Driver } from 'neo4j-driver';

export class AnalystAgent {
    private driver: Driver;
    private ollamaUrl = 'http://localhost:11434/api/generate';

    constructor() {
        this.driver = neo4j.driver(
            'bolt://localhost:7687',
            neo4j.auth.basic('neo4j', 'password123')
        );
    }

    async ask(question: string) {
        // 1. Generate Cypher Query via Qwen
        const cypherQuery = await this.generateCypher(question);
        console.log(`🤖 Generated Cypher: ${cypherQuery}`);

        // 2. Execute on Neo4j
        const graphContext = await this.queryGraph(cypherQuery);

        // 3. Final Answer Synthesis
        return await this.synthesizeAnswer(question, graphContext);
    }

    private async generateCypher(question: string): Promise<string> {
        const prompt = `
            You are a Neo4j Expert. Convert the user's question into a Cypher query.
            Schema: Nodes are (Company), (Event), (Sector). 
            Relationships: (Company)-[:PARTICIPATED_IN]->(Event).

            Question: "${question}"
            Output ONLY the Cypher query. No explanation.
        `;

        const response = await axios.post(this.ollamaUrl, {
            model: 'qwen3.5:2b',
            prompt: prompt,
            stream: false
        });

        return response.data.response || response.data.thinking;
    }

    private async queryGraph(query: string) {
        const session = this.driver.session();
        try {
            const result = await session.run(query);
            return JSON.stringify(result.records.map(r => r.toObject()));
        } finally {
            await session.close();
        }
    }

    private async synthesizeAnswer(question: string, context: string) {
        const prompt = `
            You are a Senior Financial Analyst. Answer the question using the Graph data provided.
            
            Question: ${question}
            Graph Context: ${context}
            
            Synthesize a professional insight.
        `;

        const response = await axios.post(this.ollamaUrl, {
            model: 'qwen3.5:2b',
            prompt: prompt,
            stream: false
        });

        return response.data.response || response.data.thinking;
    }
}