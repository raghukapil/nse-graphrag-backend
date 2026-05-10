import neo4j, { Driver } from 'neo4j-driver';
import { GraphData } from '../agents/NERAgent';

export class GraphService {
    private driver: Driver;

    constructor() {
        this.driver = neo4j.driver(
            'bolt://localhost:7687',
            neo4j.auth.basic('neo4j', 'password123')
        );
    }

    async saveToGraph(data: GraphData) {
        const session = this.driver.session();
        try {
            // 1. Create Nodes
            for (const entity of data.entities) {
                await session.run(
                    `MERGE (e:${entity.type} {name: $name})`,
                    { name: entity.name.toUpperCase() }
                );
            }

            // 2. Create Relationships
            for (const rel of data.relationships) {
                await session.run(
                    `MATCH (a), (b)
                     WHERE a.name = $source AND b.name = $target
                     MERGE (a)-[r:${rel.type}]->(b)`,
                    { source: rel.source.toUpperCase(), target: rel.target.toUpperCase() }
                );
            }
        } finally {
            await session.close();
        }
    }

    async close() {
        await this.driver.close();
    }
}