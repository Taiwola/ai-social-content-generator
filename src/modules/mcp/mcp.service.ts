import { Injectable, OnModuleInit } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/server';
import { UsersService } from '../users/users.service';

@Injectable()
export class McpService implements OnModuleInit {
    private readonly server: McpServer;

    constructor(private readonly usersService: UsersService) {
        this.server = new McpServer({
            name: 'ai-content',
            version: '0.0.1',
        });
    }

    private registerTools(): void {
        // MCP tool registrations will go here.
    }

    onModuleInit() {
        this.registerTools();
    }
}