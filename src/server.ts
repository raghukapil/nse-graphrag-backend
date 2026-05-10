import express, { Request, Response } from 'express';
import { AnalystAgent } from './agents/AnalystAgent.ts';

const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());

const analyst = new AnalystAgent();

/**
 * @route   POST /api/ask
 * @desc    Query the GraphRAG system using natural language
 */
app.post('/api/ask', async (req: Request, res: Response) => {
    const { question } = req.body;

    if (!question) {
        return res.status(400).json({ error: "Please provide a question in the request body." });
    }

    try {
        console.log(`📩 Received Question: ${question}`);

        // The AnalystAgent handles Cypher generation, Neo4j query, and Synthesis
        const answer = await analyst.ask(question);

        res.json({
            status: "success",
            question,
            answer,
            timestamp: new Date().toISOString()
        });
    } catch (error: any) {
        console.error("API Error:", error);
        res.status(500).json({
            status: "error",
            message: error.message || "An internal error occurred during graph analysis."
        });
    }
});

/**
 * @route   GET /health
 * @desc    Check if the API and connections are alive
 */
app.get('/health', (req, res) => {
    res.json({ status: "ok", message: "GraphRAG API is running" });
});

app.listen(PORT, () => {
    console.log(`🚀 GraphRAG Analyst Server running at http://localhost:${PORT}`);
    console.log(`👉 Test the endpoint at POST http://localhost:${PORT}/api/ask`);
});