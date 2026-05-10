
import { chromium } from 'playwright-extra';
import stealth from 'puppeteer-extra-plugin-stealth';
import * as Cheerio from 'cheerio';
import TurndownService from 'turndown';
import axios from 'axios';
import { NERAgent } from './agents/NERAgent';
import { GraphService } from './service/GraphService';


// Inject the stealth plugin to spoof the Chromium fingerprint
chromium.use(stealth());

// --- 1. Scraper Service (Updated URL & Extraction) ---
class ScraperService {
    async fetchAnnouncements(): Promise<string> {
        const browser = await chromium.launch({
            headless: false,
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });
        const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
        const page = await context.newPage();

        try {
            console.log('   -> [Stealth] Bypassing NSE Akamai WAF...');
            await page.goto('https://www.nseindia.com/', { waitUntil: 'commit', timeout: 60000 });
            await page.waitForTimeout(5000);

            console.log('   -> Fetching Equities Announcements API...');

            // 🚨 FIX 1: Add "?index=equities" to the URL
            await page.goto('https://www.nseindia.com/api/corporate-announcements?index=equities', { waitUntil: 'domcontentloaded', timeout: 60000 });

            // 🚨 FIX 2: Extract the raw JSON text from the browser window directly
            const rawJsonText = await page.evaluate(() => document.body.innerText);
            return rawJsonText;

        } catch (error) {
            console.error("Scraping failed:", error);
            throw error;
        } finally {
            await browser.close();
        }
    }
}

// --- 2. Sanitizer Service (Updated for JSON) ---
class SanitizerService {
    cleanAndConvert(jsonString: string): string {
        try {
            // Parse the NSE JSON response
            const data = JSON.parse(jsonString);

            // Extract the 'desc' (details) and 'sm_name' (company symbol)
            // We map through the array to create a readable block of text for the LLM
            let markdown = '';

            // Just take the top 5 recent announcements for this test
            const announcements = data.slice(0, 5);

            for (const item of announcements) {
                markdown += `**Company:** ${item.sm_name}\n`;
                markdown += `**Subject:** ${item.sub}\n`;
                markdown += `**Details:** ${item.desc}\n`;
                markdown += `**Date:** ${item.an_dt}\n\n`;
            }
            return markdown.trim();

        } catch (e) {
            console.log("Failed to parse JSON. Raw output was:", jsonString.substring(0, 100));
            return "Error parsing data.";
        }
    }
}

class EmbeddingService {
    private ollamaUrl = 'http://localhost:11434/api/embeddings';
    async generateEmbedding(text: string): Promise<number[]> {
        try {
            const response = await axios.post(this.ollamaUrl, {
                model: 'nomic-embed-text',
                prompt: text
            });
            return response.data.embedding;
        } catch (error: any) {
            console.error(`Ollama connection failed. Is it running on port 11434?`);
            throw error;
        }
    }
}

async function runFoundation() {
    const scraper = new ScraperService();
    const sanitizer = new SanitizerService();
    const embedder = new EmbeddingService();

    try {
        console.log("🚀 Starting NSE Data Pipeline...");

        const rawData = await scraper.fetchAnnouncements();
        console.log(`✅ Scraped Data Length: ${rawData.length} characters`);

        console.log("🧹 Sanitizing Data...");
        const markdown = sanitizer.cleanAndConvert(rawData);

        // Take a small chunk to test the embedding engine
        const sampleText = markdown.substring(0, 500);
        console.log(`✅ Cleaned Sample: "${sampleText.substring(0, 50)}..."`);

        console.log("🧠 Generating Vector Embedding via Ollama...");
        const vector = await embedder.generateEmbedding(sampleText);

        console.log("✅ Foundation Successfully Executed.");
        console.log(`📊 Vector Dimensions Generated: ${vector.length} (Expected 768 for nomic-embed-text)`);
    } catch (error) {
        console.error("Pipeline Error:", error);
    }
}

// src/index.ts (Snippet for the loop)
async function runGraphPipeline() {
    const scraper = new ScraperService();
    const nerAgent = new NERAgent();
    const graphService = new GraphService();

    try {
        console.log("🚀 Starting GraphRAG Pipeline with Gamma 4...");

        const rawData = await scraper.fetchAnnouncements();
        const announcements = JSON.parse(rawData);

        // Process top 5 announcements
        for (const item of announcements.slice(0, 5)) {
            console.log(`\n🔍 Analyzing: ${item.sm_name}`);

            // Constructing a rich context for Gamma 4
            const context = `Company: ${item.sm_name}. Subject: ${item.sub}. Details: ${item.desc}`;

            // NER Extraction
            const extractedData = await nerAgent.extractEntities(context);
            console.log(`✨ Entities Found: ${extractedData.entities.length}`);

            // Neo4j Persistence
            await graphService.saveToGraph(extractedData);
            console.log(`🔗 Successfully linked in Neo4j.`);
        }

    } catch (error) {
        console.error("Pipeline Failure:", error);
    } finally {
        await graphService.close();
    }
}

// Execute the pipeline
// runFoundation();
runGraphPipeline();